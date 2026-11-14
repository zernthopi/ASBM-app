export default function Bientot({ titre }: { titre: string }) {
  return (
    <div className="ecran">
      <header className="entete"><h1 className="dsp">{titre}</h1></header>
      <div className="contenu"><div className="carte">Cette partie arrive dans une prochaine version de l'appli.</div></div>
    </div>
  )
}
