/**
 * Lit asbm.config.yaml, le vérifie, puis génère :
 *  - src/config.generated.json  (lu par l'appli au build)
 *  - supabase/seed/config.sql   (recopie dans la base : rôles, droits, délégations, paramètres)
 * Usage : npm run config   (échoue avec un message en français si le fichier est faux)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { ConfigSchema, type Config } from './schema.ts'

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export function chargerConfig(chemin = resolve(racine, 'asbm.config.yaml')): Config {
  const brut = parse(readFileSync(chemin, 'utf8'))
  const res = ConfigSchema.safeParse(brut)
  if (!res.success) {
    const lignes = res.error.issues.map((i) => `  • ${i.path.join(' › ') || '(racine)'} : ${i.message}`)
    throw new Error(`asbm.config.yaml contient des erreurs :\n${lignes.join('\n')}`)
  }
  return res.data
}

/** Remplace « tous » par la liste de tous les rôles. */
export function developper(liste: string[], roles: string[]): string[] {
  return liste.includes('tous') ? [...roles] : [...new Set(liste)]
}

export const enCentimes = (euros: number | null) => (euros === null ? null : Math.round(euros * 100))

/** Configuration normalisée : rôles développés, montants en centimes. */
export function normaliser(c: Config) {
  const roles = Object.keys(c.roles)
  const droits = Object.fromEntries(Object.entries(c.droits).map(([d, l]) => [d, developper(l, roles)]))
  return {
    ...c,
    droits,
    notifications: {
      ...c.notifications,
      par_defaut: Object.fromEntries(
        Object.entries(c.notifications.par_defaut).map(([k, l]) => [k, developper(l, roles)]),
      ),
    },
    salon: {
      ...c.salon,
      canaux: c.salon.canaux.map((canal) => ({
        ...canal,
        lire: developper(canal.lire ?? ['tous'], roles),
        ecrire: developper(canal.ecrire, roles),
      })),
    },
    tarifs: {
      licences: c.tarifs.licences.map((l) => ({ id: l.id, libelle: l.libelle, prix_centimes: enCentimes(l.prix) })),
      adhesion_salle_centimes: enCentimes(c.tarifs.adhesion_salle),
      versements_partiels_max: c.tarifs.versements_partiels_max,
    },
    buvette: {
      ...c.buvette,
      produits_depart: c.buvette.produits_depart.map((p) => ({ nom: p.nom, prix_vente_centimes: enCentimes(p.prix_vente) })),
    },
  }
}
export type ConfigNormalisee = ReturnType<typeof normaliser>

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`

export function genererSql(n: ConfigNormalisee): string {
  const roles = Object.entries(n.roles)
  const droits = Object.keys(n.droits)
  const json = JSON.stringify(n)
  if (json.includes('$cfg$')) throw new Error('valeur interdite dans la config : $cfg$')
  const sections = Object.keys(n).filter((k) => !['roles', 'droits', 'delegations'].includes(k))
  const out: string[] = [
    '-- Généré par scripts/config/build.ts à partir de asbm.config.yaml : ne pas modifier à la main.',
    'begin;',
    `insert into public.roles (id, libelle, unique_, ordre) values`,
    roles.map(([id, r], i) => `  (${lit(id)}, ${lit(r.libelle)}, ${r.unique ? 'true' : 'false'}, ${i})`).join(',\n') +
      `\non conflict (id) do update set libelle = excluded.libelle, unique_ = excluded.unique_, ordre = excluded.ordre;`,
    `insert into public.droits (id) values ${droits.map((d) => `(${lit(d)})`).join(', ')} on conflict do nothing;`,
    'delete from public.role_droits;',
    'delete from public.delegation_droits;',
    `delete from public.droits where id not in (${droits.map(lit).join(', ')});`,
    `insert into public.role_droits (role, droit) values`,
    Object.entries(n.droits)
      .flatMap(([d, rs]) => rs.map((r) => `  (${lit(r)}, ${lit(d)})`))
      .join(',\n') + ';',
  ]
  const delegs = Object.entries(n.delegations)
  if (delegs.length) {
    out.push(
      `insert into public.delegations (id, libelle) values ${delegs.map(([id, d]) => `(${lit(id)}, ${lit(d.libelle)})`).join(', ')}` +
        ` on conflict (id) do update set libelle = excluded.libelle;`,
      `insert into public.delegation_droits (delegation, droit) values ` +
        delegs.flatMap(([id, d]) => d.droits.map((dr) => `(${lit(id)}, ${lit(dr)})`)).join(', ') + ';',
    )
  }
  out.push(
    `delete from public.delegations where id not in (${delegs.length ? delegs.map(([id]) => lit(id)).join(', ') : "''"});`,
    `-- un rôle retiré du fichier mais encore attribué fait échouer la synchro (clé étrangère) : c'est voulu`,
    `delete from public.roles where id not in (${roles.map(([id]) => lit(id)).join(', ')});`,
    `insert into public.parametres (cle, valeur)`,
    `select key, value from jsonb_each($cfg$${json}$cfg$::jsonb) where key in (${sections.map(lit).join(', ')})`,
    `on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now();`,
    `delete from public.parametres where cle not in (${sections.map(lit).join(', ')});`,
    `-- produits de départ de la buvette (ajoutés une seule fois, ensuite gérés dans l'appli)`,
    `insert into public.produits (nom, prix_vente_centimes)`,
    `select p ->> 'nom', (p ->> 'prix_vente_centimes')::bigint from jsonb_array_elements(public.param('buvette') -> 'produits_depart') p`,
    `on conflict (nom) do nothing;`,
    'commit;',
    '',
  )
  return out.join('\n')
}

function main() {
  const n = normaliser(chargerConfig())
  const ecrire = (rel: string, contenu: string) => {
    const p = resolve(racine, rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, contenu)
  }
  ecrire('src/config.generated.json', JSON.stringify(n, null, 2) + '\n')
  ecrire('supabase/seed/config.sql', genererSql(n))
  console.log(`Config OK : ${Object.keys(n.roles).length} rôles, ${Object.keys(n.droits).length} droits.`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main()
  } catch (e) {
    console.error((e as Error).message)
    process.exit(1)
  }
}
