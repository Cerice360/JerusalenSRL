// Formulario «Registrar ingreso / gasto» (lo usa Nain desde cualquier pantalla del ERP).
// Lo que se guarda aparece al instante en el panel de Don Emiliano.
import { useEffect, useState } from 'react'
import { FRECUENCIAS, equivalenteMensual } from '@reportes/finanzas.js'
import { formatearMoneda, formatearTC, formatearUSD } from '@ui/formatos.js'
import { api } from './api.js'
import { Campo, Modal, useAccion, useApp } from './componentes.jsx'

const hoyLocal = () => new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)

export const FRECUENCIAS_OPCIONES = Object.entries(FRECUENCIAS).map(([valor, f]) => ({ valor, nombre: f.nombre }))

/** Modal para registrar o corregir un movimiento. `movimiento` = corregir uno existente. */
export function RegistrarMovimiento({ alCerrar, alGuardar, movimiento = null }) {
  const { tipoCambio } = useApp()
  const [negocios, setNegocios] = useState([])
  const [ejecutar, ocupado] = useAccion()
  const [d, setD] = useState(() => movimiento
    ? { ...movimiento, monto: String(movimiento.monto), fecha_fin: movimiento.fecha_fin ?? '' }
    : { negocio_id: '', tipo: 'gasto', concepto: '', monto: '', moneda: 'USD', frecuencia: 'unico', fecha: tipoCambio?.hoy ?? hoyLocal(), fecha_fin: '', nota: '' })
  const cambiar = (c) => setD((x) => ({ ...x, ...c }))

  useEffect(() => {
    api.get('/negocios').then((l) => {
      const activos = l.filter((n) => n.activo)
      setNegocios(activos)
      if (!movimiento && activos.length) setD((x) => (x.negocio_id ? x : { ...x, negocio_id: activos[0].id }))
    }).catch(() => {})
  }, [movimiento])

  const uso = d.tipo === 'gasto' ? tipoCambio?.usoCostos : tipoCambio?.usoPrecios
  const tc = tipoCambio?.tipos?.[uso ?? 'paralelo']?.valor
  const monto = Number(String(d.monto).replace(',', '.')) || 0
  const usd = d.moneda === 'USD' ? monto : tc ? monto / tc : null
  const mensual = usd != null ? equivalenteMensual(usd, d.frecuencia) : null

  const guardar = async (e) => {
    e.preventDefault()
    const cuerpo = { ...d, negocio_id: Number(d.negocio_id), monto, fecha_fin: d.frecuencia === 'unico' ? null : d.fecha_fin || null }
    const r = await ejecutar(
      () => (movimiento ? api.put(`/finanzas/movimientos/${movimiento.id}`, cuerpo) : api.post('/finanzas/movimientos', cuerpo)),
      movimiento ? 'Movimiento corregido.' : `${d.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'} registrado. Don Emiliano ya lo ve en su panel.`,
    )
    if (r) {
      alGuardar?.(r)
      alCerrar()
    }
  }

  return (
    <Modal titulo={movimiento ? 'Corregir movimiento' : 'Registrar ingreso / gasto'} alCerrar={alCerrar} ancho={560}
      pie={<>
        <button type="button" className="boton" onClick={alCerrar}>Cancelar</button>
        <button type="submit" form="form-movimiento" className="boton boton-primario" disabled={ocupado}>{ocupado ? 'Guardando…' : movimiento ? 'Guardar corrección' : 'Guardar'}</button>
      </>}>
      <form id="form-movimiento" className="pila" onSubmit={guardar}>
        <div className="selector-tipo" role="radiogroup" aria-label="Tipo de movimiento">
          {[['ingreso', 'Entra plata', 'Ingreso'], ['gasto', 'Sale plata', 'Gasto']].map(([v, sub, nom]) => (
            <label key={v} className={`opcion-tipo opcion-${v} ${d.tipo === v ? 'elegida' : ''}`}>
              <input type="radio" name="tipo" value={v} checked={d.tipo === v} onChange={() => cambiar({ tipo: v })} />
              <strong>{nom}</strong><small>{sub}</small>
            </label>
          ))}
        </div>
        <Campo etiqueta="Negocio" como="select" value={d.negocio_id} onChange={(e) => cambiar({ negocio_id: e.target.value })} required>
          {negocios.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
        </Campo>
        <Campo etiqueta="Concepto" value={d.concepto} onChange={(e) => cambiar({ concepto: e.target.value })} maxLength={120} required
          placeholder={d.tipo === 'gasto' ? 'Ej.: cuota de las vaquillas' : 'Ej.: venta de dos vacas'} />
        <div className="formulario" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <Campo etiqueta="Monto" type="number" inputMode="decimal" min="0.01" step="0.01" value={d.monto} onChange={(e) => cambiar({ monto: e.target.value })} required />
          <Campo etiqueta="Moneda" como="select" value={d.moneda} onChange={(e) => cambiar({ moneda: e.target.value })}>
            <option value="USD">USD</option>
            <option value="Bs">Bs</option>
          </Campo>
        </div>
        <div className="formulario">
          <Campo etiqueta="¿Cada cuánto?" como="select" value={d.frecuencia} onChange={(e) => cambiar({ frecuencia: e.target.value })}>
            {FRECUENCIAS_OPCIONES.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </Campo>
          <Campo etiqueta={d.frecuencia === 'unico' ? 'Fecha' : 'Desde'} type="date" value={d.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} required />
          {d.frecuencia !== 'unico' ? (
            <Campo etiqueta="Hasta (opcional)" type="date" value={d.fecha_fin ?? ''} min={d.fecha} onChange={(e) => cambiar({ fecha_fin: e.target.value })} ayuda="Vacío: sigue hasta que se anule." />
          ) : null}
        </div>
        <Campo etiqueta="Nota (opcional)" como="textarea" value={d.nota} onChange={(e) => cambiar({ nota: e.target.value })} maxLength={500} />
        {monto > 0 ? (
          <div className="aviso aviso-info" aria-live="polite">
            {d.moneda === 'Bs'
              ? (tc ? <>{formatearMoneda(monto, 'Bs')} son <strong>{formatearUSD(usd)}</strong> con el dólar {uso === 'oficial' ? 'oficial' : 'paralelo'} de hoy ({formatearTC(tc)}). Ese tipo de cambio queda guardado.</> : 'No hay tipo de cambio cargado: cárgalo en Ajustes.')
              : <>Se guarda en dólares: <strong>{formatearUSD(monto)}</strong>.</>}
            {mensual != null && d.frecuencia !== 'mensual' ? <> Equivale a <strong>{formatearUSD(mensual)} por mes</strong>.</> : null}
          </div>
        ) : null}
      </form>
    </Modal>
  )
}
