// Desglose de un negocio: de qué sale cada monto que ganó o gastó en el mes.
// Cada ítem con su monto, el % del total y si es de una sola vez o se repite (con su equivalente por mes).
import { useEffect, useRef } from 'react'
import { formatearMes, formatearMoneda, formatearNumero, sumarMes } from '@ui/formatos.js'
import { FRECUENCIA_TEXTO, itemsDesglose, plata, textoEquivalente } from './calculos.js'
import { I, Icono } from './iconos.jsx'

export function Desglose({ negocio, tipo, mes, mesMax, alCambiarMes, alCambiarTipo, alCerrar }) {
  const caja = useRef(null)
  useEffect(() => {
    const previo = document.activeElement
    caja.current?.querySelector('button')?.focus()
    const tecla = (e) => e.key === 'Escape' && alCerrar()
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = ''
      previo?.focus?.()
    }
  }, [alCerrar])
  const items = itemsDesglose(negocio, tipo)
  const total = tipo === 'gastos' ? negocio.gastos.total : negocio.ingresos.total
  const nombreMes = formatearMes(mes).replace(/^./, (c) => c.toUpperCase())
  return (
    <div className="hoja-fondo" onMouseDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <section className="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" ref={caja}>
        <div className="hoja-cabecera">
          <div>
            <p className="hoja-sub">{negocio.nombre}</p>
            <h2 id="hoja-titulo">{tipo === 'gastos' ? 'En qué gastó' : 'De dónde ganó'}</h2>
          </div>
          <button type="button" className="boton-d boton-icono-d" onClick={alCerrar} aria-label="Cerrar"><Icono d={I.cerrar} grande /></button>
        </div>
        <div className="hoja-controles">
          <div className="selector-tipo" role="tablist" aria-label="Ganado o gastado">
            <button type="button" role="tab" aria-selected={tipo === 'ingresos'} onClick={() => alCambiarTipo('ingresos')}>Lo que ganó</button>
            <button type="button" role="tab" aria-selected={tipo === 'gastos'} onClick={() => alCambiarTipo('gastos')}>Lo que gastó</button>
          </div>
          <div className="selector-mes chico" role="group" aria-label="Elegir mes">
            <button type="button" className="flecha" onClick={() => alCambiarMes(sumarMes(mes, -1))} aria-label="Mes anterior"><Icono d={I.izq} /></button>
            <p className="mes">{nombreMes}</p>
            <button type="button" className="flecha" onClick={() => alCambiarMes(sumarMes(mes, 1))} disabled={mes >= mesMax} aria-label="Mes siguiente"><Icono d={I.der} /></button>
          </div>
        </div>
        <p className="hoja-total">Total: <strong>{plata(total)}</strong></p>
        {items.length === 0 ? <p className="detalle">No hay nada en este mes.</p> : (
          <ol className="desglose">
            {items.map((x, i) => {
              const eq = textoEquivalente(x)
              return (
                <li key={`${x.concepto}-${i}`} className="desglose-item">
                  <div className="desglose-fila">
                    <p className="desglose-concepto">{x.concepto}</p>
                    <p className="desglose-monto">{plata(x.monto)}</p>
                  </div>
                  <div className="desglose-barra" aria-hidden="true"><span className={tipo === 'gastos' ? 'gasta' : 'gana'} style={{ width: `${Math.max(1.5, x.pct)}%` }} /></div>
                  <p className="desglose-datos">
                    <span className="desglose-pct">{formatearNumero(x.pct, x.pct < 10 ? 1 : 0)} % del total</span>
                    <span className={`etiqueta-frec ${x.frecuencia === 'unico' ? 'unica' : 'repite'}`}>{x.origen === 'estimado' ? 'Estimado' : FRECUENCIA_TEXTO[x.frecuencia]}</span>
                    {x.moneda === 'Bs' ? <span className="suave">Cargado en {formatearMoneda(x.montoOriginal, 'Bs', { entero: true })}</span> : null}
                    {x.detalle ? <span className="suave">{x.detalle}</span> : null}
                  </p>
                  {eq ? <p className="desglose-eq">Esto equivale a {eq.split(' = ')[1]} ({eq.split(' = ')[0]}).</p> : null}
                  {x.frecuencia === 'mensual' && x.origen === 'manual' ? <p className="desglose-eq">Se repite todos los meses.</p> : null}
                  {x.nota ? <p className="desglose-nota">{x.nota}</p> : null}
                </li>
              )
            })}
          </ol>
        )}
        <p className="detalle-chico">{negocio.origen === 'erp' ? 'Las ventas y compras salen solas del sistema del taller; lo demás lo carga Nain.' : 'Lo carga Nain desde el sistema.'}</p>
      </section>
    </div>
  )
}
