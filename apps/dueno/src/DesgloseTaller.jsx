// Desglose del taller de mármol: de dónde sale cada gasto (categoría e ítem) y cada venta
// (producto, servicio, sucursal, vendedor y cliente). Monto, % del total, de mayor a menor;
// al tocar una fila se ven sus movimientos. Los montos llegan en Bs y se muestran en la moneda del botón.
import { useState } from 'react'
import { dinero, formatearMes, formatearNumero } from '@ui/formatos.js'

const plata = (bs) => `${bs < 0 ? '− ' : ''}${dinero(Math.abs(bs), { entero: true })}`
const pct = (n) => `${formatearNumero(n, n < 10 ? 1 : 0)} %`
const fechaCorta = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' })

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

const VISTAS = [
  ['productos', 'Producto'],
  ['servicios', 'Servicio'],
  ['sucursales', 'Sucursal'],
  ['vendedores', 'Vendedor'],
  ['clientes', 'Cliente'],
]

export function DesgloseTaller({ datos }) {
  const [lado, setLado] = useState('gastos')
  const [vista, setVista] = useState('productos')
  const d = datos?.desglose
  if (!d) return null
  const vistas = VISTAS.filter(([k]) => d.ingresos[k]?.length)
  const vistaOk = vistas.some(([k]) => k === vista) ? vista : vistas[0]?.[0]
  const totalGastos = d.gastos.reduce((s, g) => s + g.monto, 0)
  const totalVentas = (d.ingresos.sucursales?.length ? d.ingresos.sucursales : d.ingresos.vendedores ?? []).reduce((s, g) => s + g.monto, 0)
  return (
    <details className="desglose-taller tarjeta-d">
      <summary>Ver el desglose de {formatearMes(datos.mes)}</summary>
      <p className="detalle">Qué genera cada gasto y cada venta del taller. Toque una fila para ver sus movimientos. Para otro mes, cámbielo arriba.</p>
      <div className="desg-pestanas" role="tablist" aria-label="Qué ver">
        <button type="button" role="tab" aria-selected={lado === 'gastos'} onClick={() => setLado('gastos')}>Gastos <span className="num">{plata(totalGastos)}</span></button>
        <button type="button" role="tab" aria-selected={lado === 'ingresos'} onClick={() => setLado('ingresos')}>Ventas <span className="num">{plata(totalVentas)}</span></button>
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
