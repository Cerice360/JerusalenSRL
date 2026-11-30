// Marcas: la de Jerusalén SRL (dueña del sistema) y el pie «Hecho por CERICE 360».

/** Signo propio de Jerusalén SRL: una plancha de piedra inclinada con sus vetas, en el verde de la casa. */
export function SignoJerusalen({ tamano = 36 }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="38" height="38" rx="10" fill="var(--verde, #0b4a22)" />
      <path d="M9 13.5 27.5 9 31 26.5 12.5 31z" fill="#fdfbf4" />
      <path d="M10.2 20.5c4.6-2.4 7.4 1.6 11.6-.9s5.4-6 9-6.1" fill="none" stroke="#0b4a22" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M15.5 30.2c.6-3 3.4-4.2 4.4-7.1" fill="none" stroke="#0b4a22" strokeOpacity=".4" strokeWidth="1" strokeLinecap="round" />
      <path d="M23 9.9c-.4 2.6 1.4 4.4 1 7" fill="none" stroke="#60971f" strokeOpacity=".9" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}

/** Nombre de la empresa con su signo. */
export function MarcaJerusalen({ sub = 'Mármol y granito · Santa Cruz', tamano = 36, className = '' }) {
  return (
    <div className={`marca-jerusalen ${className}`}>
      <SignoJerusalen tamano={tamano} />
      <div>
        <p className="marca-jerusalen-nombre">Jerusalén <span>SRL</span></p>
        {sub ? <p className="marca-jerusalen-sub">{sub}</p> : null}
      </div>
    </div>
  )
}

/** Isotipo mini de CERICE 360 (infinito-cerezas), tal cual el archivo de marca. */
export function IsotipoCerice({ ancho = 22 }) {
  return (
    <svg width={ancho} viewBox="-304.6 -337.6 609.3 503.2" role="img" aria-label="CERICE 360">
      <path d="M-25.099 -25.997A330.217 330.217 0 0 1 -15.256 -94.832A199.069 199.069 0 0 1 60.339 -206.820L93.955 -183.617A161.069 161.069 0 0 0 21.586 -85.522A292.217 292.217 0 0 0 14.074 14.577L-25.099 -25.997Z" fill="var(--acento, #0B4A22)" />
      <path d="M43.229 -92.287L43.317 -92.378A133.000 133.000 0 1 1 43.317 92.378L-90.799 -46.536A67.000 67.000 0 1 0 -90.799 46.536L-90.711 46.446A33.000 33.000 0 1 1 -43.229 92.287L-43.317 92.378A133.000 133.000 0 1 1 -43.317 -92.378L90.799 46.536A67.000 67.000 0 1 0 90.799 -46.536L90.711 -46.446A33.000 33.000 0 0 1 43.229 -92.287Z" fill="#E20B0D" />
      <path d="M62.000 -184.000A102.163 102.163 0 0 1 198.356 -298.416A119.013 119.013 0 0 1 62.000 -184.000Z" fill="#60971F" />
    </svg>
  )
}

/** Pie de todas las pantallas. */
export function PieCerice() {
  return (
    <footer className="pie-cerice">
      <IsotipoCerice />
      <span>Hecho por <strong>CERICE 360</strong> · Crece completo.</span>
    </footer>
  )
}
