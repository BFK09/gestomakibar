// Signature de l'éditeur, en bas des écrans d'accueil, de connexion et de réglages.
// Le logo est dessiné ici en SVG : net sur tous les écrans, et disponible hors ligne.
export function LogoBfk({ taille = 44 }: { taille?: number }) {
  return (
    <svg className="logo-bfk" width={taille} height={taille} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="bfk-fond" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e2d4a" />
          <stop offset="1" stopColor="#0b1426" />
        </linearGradient>
        <linearGradient id="bfk-orange" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb547" />
          <stop offset="1" stopColor="#f08a12" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="12" fill="url(#bfk-fond)" />
      <rect x="11" y="11" width="11" height="11" rx="3" fill="#fff" />
      <rect x="26" y="11" width="11" height="11" rx="3" fill="#fff" />
      <rect x="11" y="26" width="11" height="11" rx="3" fill="#fff" />
      <rect x="26" y="26" width="11" height="11" rx="3" fill="url(#bfk-orange)" />
    </svg>
  )
}

export default function SignatureBfk({ sombre = false }: { sombre?: boolean }) {
  return (
    <footer className={`signature-bfk sans-impression${sombre ? ' sombre' : ''}`}>
      <p className="signature-titre">Conçu et développé par</p>
      <div className="signature-marque">
        <LogoBfk />
        <div>
          <strong>BFK<span>-</span>TECH</strong>
          <small>Logiciels de gestion &amp; sites web</small>
        </div>
      </div>
      <p className="signature-droits">© {new Date().getFullYear()} BFK-TECH · Tous droits réservés</p>
    </footer>
  )
}
