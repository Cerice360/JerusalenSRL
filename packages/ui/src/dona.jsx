// Gráfico de dona (torta con hueco) grande y simple, pensado para el celular:
// cada porción y cada fila de la leyenda se pueden tocar para ver el detalle.
import { useId } from 'react'

const COLORES = ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)']

function arco(cx, cy, rExt, rInt, ini, fin) {
  // Ángulos en radianes desde arriba (12 en punto), sentido horario
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)]
  const grande = fin - ini > Math.PI ? 1 : 0
  const [x1, y1] = p(rExt, ini)
  const [x2, y2] = p(rExt, fin)
  const [x3, y3] = p(rInt, fin)
  const [x4, y4] = p(rInt, ini)
  return `M${x1} ${y1}A${rExt} ${rExt} 0 ${grande} 1 ${x2} ${y2}L${x3} ${y3}A${rInt} ${rInt} 0 ${grande} 0 ${x4} ${y4}Z`
}

/**
 * datos: [{ id, nombre, monto }] · formato(n) → texto
 * centro: { valor, etiqueta } · seleccionado: id · alElegir(id)
 */
export function Dona({ datos, formato = String, titulo, centro, seleccionado, alElegir, colores = COLORES, vacio = 'Sin movimientos en este mes.' }) {
  const id = useId()
  const total = datos.reduce((s, d) => s + Math.max(0, d.monto), 0)
  const tam = 220
  const c = tam / 2
  let angulo = 0
  const porciones = datos.map((d, i) => {
    const fr = total > 0 ? Math.max(0, d.monto) / total : 0
    const ini = angulo
    const fin = angulo + fr * Math.PI * 2
    angulo = fin
    return { ...d, ini, fin, fr, color: colores[i % colores.length] }
  })
  return (
    <figure className="dona" aria-labelledby={`${id}-t`}>
      {titulo ? <figcaption id={`${id}-t`} className="dona-titulo">{titulo}</figcaption> : null}
      {total <= 0 ? <p className="g-vacio">{vacio}</p> : (
        <div className="dona-cuerpo">
          <svg viewBox={`0 0 ${tam} ${tam}`} className="dona-svg" role="img" aria-label={`${titulo ?? ''}: ${porciones.map((p) => `${p.nombre} ${Math.round(p.fr * 100)} %`).join(', ')}`}>
            {porciones.length === 1 ? (
              <g onClick={() => alElegir?.(porciones[0].id)} style={{ cursor: alElegir ? 'pointer' : 'default' }}>
                <circle cx={c} cy={c} r={(c - 4 + c * 0.66) / 2} fill="none" stroke={porciones[0].color} strokeWidth={c - 4 - c * 0.66} />
              </g>
            ) : porciones.map((p) => (
              <path key={p.id} d={arco(c, c, c - 4, c * 0.66, p.ini + 0.012, Math.max(p.ini + 0.013, p.fin - 0.012))} fill={p.color}
                className={seleccionado != null && seleccionado !== p.id ? 'g-atenuado' : ''}
                onClick={() => alElegir?.(p.id)} style={{ cursor: alElegir ? 'pointer' : 'default' }} />
            ))}
            {centro ? (
              <g className="dona-centro">
                <text x={c} y={c - 4} textAnchor="middle" className="dona-centro-valor">{centro.valor}</text>
                <text x={c} y={c + 18} textAnchor="middle" className="dona-centro-etiqueta">{centro.etiqueta}</text>
              </g>
            ) : null}
          </svg>
          <ul className="dona-leyenda">
            {porciones.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => alElegir?.(p.id)} aria-pressed={seleccionado === p.id} disabled={!alElegir}>
                  <span className="dona-muestra" style={{ background: p.color }} aria-hidden="true" />
                  <span className="dona-nombre">{p.nombre}</span>
                  <span className="dona-monto">{formato(p.monto)}</span>
                  <span className="dona-pct">{Math.round(p.fr * 100)} %</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  )
}
