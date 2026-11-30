// Ambientación de piedra: una veta muy tenue arriba de la página (SVG estático, sin animación).
// Las vetas se dibujan con el color del texto a baja opacidad, así funcionan en modo claro y noche.
export default function MarmolFondo() {
  return (
    <svg className="fondo-marmol" viewBox="0 0 1440 340" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="fondo-desvanece" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity=".09" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#fondo-desvanece)" strokeLinecap="round" style={{ color: 'var(--texto)' }}>
        <path d="M-20 88c140-34 230 30 380 6s250-92 420-62 260 70 420 40 190-40 260-30" strokeWidth="1.4" />
        <path d="M-20 150c90-12 180 26 300 14s210-60 340-44 230 58 380 46 260-38 460-20" strokeWidth=".8" />
        <path d="M210 0c-30 70 30 120 10 190s-60 110-40 150" strokeWidth=".7" />
        <path d="M980 0c40 60-10 110 20 170s80 90 60 170" strokeWidth=".6" />
        <path d="M600 40c60 40 140 30 200 70s70 80 150 100" strokeWidth=".6" />
      </g>
    </svg>
  )
}
