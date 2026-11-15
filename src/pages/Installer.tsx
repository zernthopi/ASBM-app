import { estInstallee, estIOS, estNavigateurIntegre, useInstallation } from '../lib/installation.ts'

/** Guide d'installation (indispensable sur iPhone pour recevoir les notifications). */
export default function Installer() {
  const ios = estIOS()
  const { possible, installer } = useInstallation()
  return (
    <div className="ecran">
      <header className="entete">
        <h1 className="dsp">Installer l'appli</h1>
        <p>Une icône sur ton écran d'accueil, et les notifications du club.</p>
      </header>
      <div className="contenu">
        {estInstallee() && <div className="carte">L'appli est déjà installée sur ce téléphone.</div>}
        {possible && !estInstallee() && (
          <button className="bouton" onClick={() => void installer()}>Installer l'appli</button>
        )}
        {estNavigateurIntegre() && (
          <p className="alerte" style={{ margin: 0 }}>
            Tu as ouvert le lien depuis une autre appli (Facebook, Messenger, Gmail…) : elle ne permet pas l'installation.
            Ouvre le menu ⋮ puis « Ouvrir dans Chrome » (ou « Ouvrir dans Safari » sur iPhone).
          </p>
        )}
        <section className="carte">
          <h2 className="dsp">Android</h2>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Ouvre ce lien dans <strong>Chrome</strong> (pas en navigation privée).</li>
            <li>Menu <strong>⋮</strong> puis <strong>« Ajouter à l'écran d'accueil »</strong>, puis <strong>« Installer »</strong>.</li>
            <li>Ouvre l'appli depuis la nouvelle icône.</li>
          </ol>
          <p className="discret">Rien ne se passe ? Recharge la page une fois, attends quelques secondes, puis réessaie : Chrome doit d'abord charger l'appli complète.</p>
        </section>
        <section className="carte">
          <h2 className="dsp">iPhone</h2>
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
            <li>Ouvre ce lien dans <strong>Safari</strong>.</li>
            <li>Touche <strong>Partager</strong> (carré avec une flèche).</li>
            <li>Choisis <strong>« Sur l'écran d'accueil »</strong>, puis <strong>Ajouter</strong>.</li>
            <li>Ouvre l'appli depuis la nouvelle icône et reconnecte-toi.</li>
          </ol>
          <p className="discret">Sans cette étape, l'iPhone n'affiche pas les notifications du club.</p>
        </section>
        {ios && !estInstallee() && (
          <p className="alerte">Tu es sur iPhone : la connexion se fait de nouveau dans l'appli installée (c'est normal).</p>
        )}
      </div>
    </div>
  )
}
