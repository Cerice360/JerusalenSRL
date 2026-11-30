// Íconos SVG del panel (trazo propio, sin librerías).
export function Icono({ d, grande }) {
  return (
    <svg className={grande ? 'ico ico-grande' : 'ico'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export const I = {
  altavoz: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  parar: 'M7 7h10v10H7z',
  izq: 'M15 5l-7 7 7 7',
  der: 'M9 5l7 7-7 7',
  sol: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  luna: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z',
  sube: 'M12 19V5M5 12l7-7 7 7',
  baja: 'M12 5v14M5 12l7 7 7-7',
  alerta: 'M12 3 2 20h20L12 3zM12 10v4M12 17h.01',
  ok: 'M5 12l5 5 9-10',
  borrar: 'M21 5H8l-6 7 6 7h13zM12 9l6 6M18 9l-6 6',
  campana: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  cerrar: 'M6 6l12 12M18 6 6 18',
}
