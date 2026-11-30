// Lo mejor y lo peor del mes, y el desglose de dónde sale cada gasto y cada ganancia.
import { useState } from 'react'
import { formatearMes, formatearNumero } from '@ui/formatos.js'
import { formatoGrande } from './calculos.js'

const plata = (n) => `${n < 0 ? '− ' : ''}${formatoGrande(Math.abs(n))}`
const pct = (n) => `${formatearNumero(n, n < 10 ? 1 : 0)} %`
const fechaCorta = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' })
const nombreMes = (m) => formatearMes(m).replace(/^./, (c) => c.toUpperCase())

/** Tarjeta «Lo mejor y lo peor»: producto, sucursal, vendedor y mes. */
export function MejorPeor({ datos }) {
  const mp = datos.mejorPeor
  if (!mp) return null
  const filas = [
    ['Producto', mp.producto, (x) => x.nombre],
    ['Sucursal', mp.sucursal, (x) => x.nombre.split(' — ')[0]],
    ['Vendedor', mp.vendedor, (x) => x.nombre],
    ['Mes (ganancia)', mp.mes, (x) => nombreMes(x.nombre)],
  ].filter(([, v]) => v)
  return (
    <>
      <ul className="mejor-peor">
        {filas.map(([titulo, v, nombre]) => (
          <li key={titulo}>
            <p className="mp-titulo">{titulo}</p>
            <p className="mp-mejor"><span className="mp-etiqueta">Lo mejor</span> <strong>{nombre(v.mejor)}</strong> <span className="num">{plata(v.mejor.monto)}</span></p>
            <p className="mp-peor"><span className="mp-etiqueta">Lo peor</span> <strong>{nombre(v.peor)}</strong> <span className="num">{plata(v.peor.monto)}</span></p>
          </li>
        ))}
      </ul>
      {datos.meses?.length > 1 ? (
        <>
          <p className="detalle mp-sub">Ganancia de los últimos meses</p>
          <ul className="meses-barras" aria-label="Ganancia por mes">
            {(() => {
              const max = Math.max(1, ...datos.meses.map((m) => Math.abs(m.ganancia)))
              return datos.meses.map((m) => (
                <li key={m.mes} className={m.ganancia < 0 ? 'neg' : ''}>
                  <span className="mb-mes">{nombreMes(m.mes).split(' ')[0].slice(0, 3)}</span>
                  <span className="mb-pista" aria-hidden="true"><span style={{ width: `${(Math.abs(m.ganancia) / max) * 100}%` }} /></span>
                  <span className="num mb-valor">{plata(m.ganancia)}</span>
                </li>
              ))
            })()}
          </ul>
        </>
      ) : null}
    </>
  )
}

/** Lista de grupos (de mayor a menor) que se abren al tocarlos para ver sus ítems o movimientos. */
function Grupos({ lista, subItems = false, vacio }) {
  const [abierto, setAbierto] = useState(null)
  if (!lista?.length) return <p className="detalle">{vacio}</p>
  return (
    <ul className="desg-lista">
      {lista.map((g) => {
        const ab = abierto === g.nombre
        return (
          <li key={g.nombre} className={ab ? 'abierto' : ''}>
            <button type="button" className="desg-fila" aria-expanded={ab} onClick={() => setAbierto(ab ? null : g.nombre)}>
              <span className="desg-nombre">{g.nombre}</span>
              <span className="num desg-monto">{plata(g.monto)}</span>
              <span className="desg-pista" aria-hidden="true"><span style={{ width: `${Math.min(100, g.pct)}%` }} /></span>
              <span className="desg-pct">{pct(g.pct)}{g.margen != null ? ` · deja ${plata(g.margen)}` : ''}</span>
            </button>
            {ab ? (
              <div className="desg-detalle">
                {subItems && g.items?.length > 1 ? (
                  <>
                    <p className="desg-sub">Qué lo forma</p>
                    <ul className="desg-items">
                      {g.items.map((i) => <li key={i.nombre}><span>{i.nombre}</span><span className="num">{plata(i.monto)} <small>{pct(i.pct)}</small></span></li>)}
                    </ul>
                  </>
                ) : null}
                <p className="desg-sub">Movimientos{g.n > g.movimientos.length ? ` (los ${g.movimientos.length} más grandes de ${g.n})` : ''}</p>
                <ul className="desg-movs">
                  {g.movimientos.map((m, k) => (
                    <li key={k}>
                      <span className="dm-fecha">{fechaCorta(m.fecha)}</span>
                      <span className="dm-texto">{m.detalle}{m.quien ? <small> · {m.quien}</small> : null}{m.sucursal ? <small> · {m.sucursal.split(' — ')[0]}</small> : null}</span>
                      <span className="num dm-monto">{plata(m.monto)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

const VISTAS_GANANCIA = [
  ['productos', 'Producto'],
  ['servicios', 'Servicio'],
  ['sucursales', 'Sucursal'],
  ['vendedores', 'Vendedor'],
  ['clientes', 'Cliente'],
]

/** Desglose abrible: gastos por categoría e ítem; ganancias por producto, servicio, sucursal, vendedor y cliente. */
export function Desglose({ datos }) {
  const [lado, setLado] = useState('gastos')
  const [vista, setVista] = useState('productos')
  const d = datos.desglose
  if (!d) return null
  const vistas = VISTAS_GANANCIA.filter(([k]) => d.ingresos[k]?.length)
  const vistaOk = vistas.some(([k]) => k === vista) ? vista : vistas[0]?.[0]
  return (
    <details className="desglose">
      <summary>Ver el desglose de {formatearMes(datos.mes)}: qué genera cada gasto y cada ganancia</summary>
      <p className="detalle">Para otro mes, cámbielo arriba. Toque una fila para ver sus movimientos.</p>
      <div className="desg-pestanas" role="tablist" aria-label="Qué ver">
        <button type="button" role="tab" aria-selected={lado === 'gastos'} onClick={() => setLado('gastos')}>Gastos <span className="num">{plata(datos.gastos.total)}</span></button>
        <button type="button" role="tab" aria-selected={lado === 'ingresos'} onClick={() => setLado('ingresos')}>Ventas <span className="num">{plata(datos.ingresos.total)}</span></button>
      </div>
      {lado === 'gastos' ? (
        <Grupos key="g" lista={d.gastos} subItems vacio="No hay gastos registrados este mes." />
      ) : (
        <>
          <div className="desg-vistas" role="radiogroup" aria-label="Ver ventas por">
            {vistas.map(([k, t]) => (
              <button key={k} type="button" role="radio" aria-checked={vistaOk === k} onClick={() => setVista(k)}>{t}</button>
            ))}
          </div>
          {vistaOk === 'clientes' ? <p className="detalle-chico">Los 15 clientes que más compraron.</p> : null}
          <Grupos key={vistaOk} lista={d.ingresos[vistaOk]} vacio="No hay ventas este mes." />
        </>
      )}
    </details>
  )
}
