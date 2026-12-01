// «El taller por dentro»: producción, merma, compras y vendedores de Jerusalén SRL (se abre con un botón).
import { useEffect, useState } from 'react'
import { dinero, formatearNumero, formatearUnidad } from '@ui/formatos.js'
import { DesgloseTaller } from './DesgloseTaller.jsx'
import { api } from './api.js'

const nivelMerma = (pct) => (pct >= 12 ? { texto: 'Alta', clase: 'peligro' } : pct >= 8 ? { texto: 'Un poco alta', clase: 'alerta' } : { texto: 'Normal', clase: 'ok' })

export function DetalleMarmol({ mes }) {
  const [abierto, setAbierto] = useState(false)
  const [d, setD] = useState(null)
  useEffect(() => {
    if (!abierto) return
    let vivo = true
    api.resumen(mes).then((r) => vivo && setD(r)).catch(() => vivo && setD(null))
    return () => {
      vivo = false
    }
  }, [abierto, mes])
  // Montos en Bs del taller, en la moneda elegida con el botón (dólar del día).
  const usd = (bs) => dinero(bs, { entero: true })
  return (
    <section className="detalle-marmol" aria-label="El taller por dentro">
      <button type="button" className="boton-grande boton-abrir" onClick={() => setAbierto((x) => !x)} aria-expanded={abierto}>
        <span>El taller de mármol por dentro</span>
        <small>{abierto ? 'Cerrar' : 'Producción, merma, compras y vendedores'}</small>
      </button>
      {abierto ? (!d ? <p className="cargando-texto">Trayendo los números…</p> : (
        <div className="taller-rejilla">
          <div className="tarjeta-d">
            <h3>Lo que más se vendió</h3>
            <ul className="lista-d">
              {d.produccion.slice(0, 5).map((p) => <li key={p.producto}><span>{p.producto}</span><strong>{formatearNumero(p.cantidad, 0)} m²</strong></li>)}
              {!d.produccion.length ? <li>Todavía nada este mes.</li> : null}
            </ul>
          </div>
          <div className="tarjeta-d">
            <h3>Piedra que se perdió al cortar</h3>
            <p className="monto-medio">{formatearNumero(d.mermas.m2, 1)} m²</p>
            <p className="detalle">El {formatearNumero(d.mermas.porcentaje, 0)} % de lo cortado en {d.mermas.planchasCortadas} planchas.</p>
            <p className={`estado-merma ${nivelMerma(d.mermas.porcentaje).clase}`}>{nivelMerma(d.mermas.porcentaje).texto}</p>
          </div>
          <div className="tarjeta-d">
            <h3>Qué hay que comprar</h3>
            <ul className="lista-d">
              {d.compras.slice(0, 5).map((c) => (
                <li key={`${c.material}-${c.sucursal}`}>
                  <span>{c.urgencia === 'urgente' ? <b className="etiqueta-urgente">Ya</b> : null} {formatearNumero(c.comprar, 0)} {formatearUnidad(c.unidad)} de {c.material}</span>
                  <strong>≈ {usd(c.costoEstimado)}</strong>
                </li>
              ))}
              {!d.compras.length ? <li>No hace falta comprar nada.</li> : null}
            </ul>
          </div>
          <div className="tarjeta-d">
            <h3>Cómo venden</h3>
            <ul className="lista-d">
              {d.vendedores.map((v) => (
                <li key={v.nombre}><span>{v.nombre}<br /><small>De cada 10 proformas cierra {Math.round(v.conversionPct / 10)}</small></span><strong>{usd(v.vendido)}</strong></li>
              ))}
            </ul>
          </div>
          <DesgloseTaller datos={d} />
        </div>
      )) : null}
    </section>
  )
}
