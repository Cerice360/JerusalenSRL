// Finanzas del dueño: ingresos y gastos de todos sus negocios (Mármol, Ganadería…).
// Nain registra, corrige o anula con motivo (nunca se borra). Todo queda en la bitácora.
import { useState } from 'react'
import { FRECUENCIAS } from '@reportes/finanzas.js'
import { dinero, dineroDesdeUsd, formatearFecha, formatearMes, formatearMoneda, formatearTC, formatearUSD, sumarMes, textoTCResumen } from '@ui/formatos.js'

/** Monto en USD de un movimiento, en la moneda elegida: pasa a Bs con el tipo de cambio guardado en el movimiento. */
const enVista = (usd, m) => (Number(m.tc) > 1 ? dinero(usd * m.tc, { tc: m.tc, tcTipo: m.tc_tipo }) : dineroDesdeUsd(usd, { entero: false }))
import { api, consulta } from '../api.js'
import { Cabecera, Campo, Cargando, Confirmar, ErrorCarga, Icono, Modal, Tabla, useAccion, useApp, useDatos, usePuede } from '../componentes.jsx'
import { RegistrarMovimiento } from '../movimientos.jsx'

export default function Finanzas() {
  const { tipoCambio } = useApp()
  const puede = usePuede()
  const escribir = puede('finanzas', 'escribir')
  const [mes, setMes] = useState(() => (tipoCambio?.hoy ?? new Date().toISOString()).slice(0, 7))
  const [negocio, setNegocio] = useState('')
  const [anulados, setAnulados] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const [corregir, setCorregir] = useState(null)
  const [anular, setAnular] = useState(null)
  const [historial, setHistorial] = useState(null)
  const [verNegocios, setVerNegocios] = useState(false)
  const negocios = useDatos('/negocios')
  const lista = useDatos(`/finanzas/movimientos${consulta({ mes, negocio, anulados: anulados ? 1 : '' })}`)
  const [motivo, setMotivo] = useState('')
  const [ejecutar, ocupado] = useAccion()

  const totales = (lista.datos ?? []).filter((m) => m.estado === 'vigente').reduce((t, m) => {
    const v = m.recurrente ? m.equivalente_mensual_usd : m.monto_usd
    t[m.tipo] += v
    return t
  }, { ingreso: 0, gasto: 0 })

  const columnas = [
    { titulo: 'Fecha', valor: (m) => formatearFecha(m.fecha) },
    { titulo: 'Negocio', valor: (m) => m.negocio },
    {
      titulo: 'Concepto',
      valor: (m) => (
        <span className={m.estado === 'anulado' ? 'tachado' : ''}>
          <span className={`insignia ${m.tipo === 'ingreso' ? 'insignia-ok' : 'insignia-alerta'}`}>{m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'}</span>{' '}
          {m.concepto}
          {m.estado === 'anulado' ? <small className="suave"> · Anulado: {m.motivo_anulacion}</small> : null}
        </span>
      ),
    },
    { titulo: 'Cada cuánto', valor: (m) => FRECUENCIAS[m.frecuencia]?.nombre ?? m.frecuencia },
    { titulo: 'Monto', clase: 'num', valor: (m) => formatearMoneda(m.monto, m.moneda) },
    { titulo: 'Equivale', clase: 'num', valor: (m) => (m.recurrente ? <span title={`${formatearUSD(m.monto_usd)} ${FRECUENCIAS[m.frecuencia].corto}`}>{enVista(m.equivalente_mensual_usd, m)} <small className="suave">/ mes</small></span> : enVista(m.monto_usd, m)) },
    { titulo: 'Cargó', valor: (m) => <small>{m.creado_por_nombre ?? '—'}{m.editado_por_nombre ? ` · corrigió ${m.editado_por_nombre}` : ''}</small> },
    {
      titulo: '',
      valor: (m) => (
        <span className="fila" style={{ flexWrap: 'nowrap' }}>
          <button type="button" className="boton boton-chico" onClick={(e) => { e.stopPropagation(); setHistorial(m) }}>Historial</button>
          {escribir && m.estado === 'vigente' ? <>
            <button type="button" className="boton boton-chico" onClick={(e) => { e.stopPropagation(); setCorregir(m) }}>Corregir</button>
            <button type="button" className="boton boton-chico boton-peligro" onClick={(e) => { e.stopPropagation(); setMotivo(''); setAnular(m) }}>Anular</button>
          </> : null}
        </span>
      ),
    },
  ]

  return (
    <div>
      <Cabecera titulo="Finanzas del dueño" subtitulo="Ingresos y gastos de todos los negocios de Don Emiliano. Lo que se carga aquí lo ve él al instante en su panel."
        acciones={<>
          {escribir ? <button type="button" className="boton" onClick={() => setVerNegocios(true)}>Negocios</button> : null}
          {escribir ? <button type="button" className="boton boton-primario" onClick={() => setNuevo(true)}><Icono nombre="mas" /> Registrar ingreso / gasto</button> : null}
        </>} />

      <div className="filtros">
        <div className="campo">
          <span>Mes</span>
          <div className="selector-mes">
            <button type="button" className="boton boton-icono" onClick={() => setMes(sumarMes(mes, -1))} aria-label="Mes anterior"><Icono nombre="atras" /></button>
            <strong>{formatearMes(mes).replace(/^./, (c) => c.toUpperCase())}</strong>
            <button type="button" className="boton boton-icono" onClick={() => setMes(sumarMes(mes, 1))} aria-label="Mes siguiente" style={{ transform: 'scaleX(-1)' }}><Icono nombre="atras" /></button>
          </div>
        </div>
        <Campo etiqueta="Negocio" como="select" value={negocio} onChange={(e) => setNegocio(e.target.value)}>
          <option value="">Todos</option>
          {(negocios.datos ?? []).map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
        </Campo>
        <label className="fila" style={{ fontSize: 14, minHeight: 44 }}>
          <input type="checkbox" checked={anulados} onChange={(e) => setAnulados(e.target.checked)} /> Ver también los anulados
        </label>
      </div>

      <div className="rejilla" style={{ '--min': '200px', marginBottom: 14 }}>
        <div className="tarjeta kpi"><div className="kpi-etiqueta">Ingresos cargados a mano (por mes)</div><div className="kpi-valor">{dineroDesdeUsd(totales.ingreso, { entero: false })}</div></div>
        <div className="tarjeta kpi"><div className="kpi-etiqueta">Gastos cargados a mano (por mes)</div><div className="kpi-valor">{dineroDesdeUsd(totales.gasto, { entero: false })}</div>{textoTCResumen() ? <div className="kpi-detalle">{textoTCResumen()}</div> : null}</div>
        <div className="tarjeta kpi"><div className="kpi-etiqueta">Dólar para gastos · ingresos</div><div className="kpi-valor" style={{ fontSize: 20 }}>{formatearTC(tipoCambio?.tipos?.[tipoCambio?.usoCostos]?.valor)}</div>
          <div className="kpi-detalle">Costos: {tipoCambio?.usoCostos === 'oficial' ? 'oficial BCB' : 'paralelo'} · Precios: {tipoCambio?.usoPrecios === 'oficial' ? 'oficial BCB' : 'paralelo'}</div></div>
      </div>
      <p className="suave" style={{ fontSize: 13 }}>Las ventas y egresos del mármol entran solos desde el ERP; aquí se cargan los demás (ganadería, préstamos, alquileres…). Lo que se repite se muestra como su equivalente por mes.</p>

      <ErrorCarga error={lista.error} reintentar={lista.recargar} />
      {lista.cargando && !lista.datos ? <Cargando /> : <div className="tabla-finanzas"><Tabla columnas={columnas} filas={lista.datos ?? []} vacio="No hay movimientos en este mes." etiqueta="Movimientos del mes" /></div>}

      {nuevo ? <RegistrarMovimiento alCerrar={() => setNuevo(false)} alGuardar={lista.recargar} /> : null}
      {corregir ? <RegistrarMovimiento movimiento={corregir} alCerrar={() => setCorregir(null)} alGuardar={lista.recargar} /> : null}
      {anular ? (
        <Confirmar titulo="Anular movimiento" textoBoton="Anular" peligro
          texto={`«${anular.concepto}» (${formatearMoneda(anular.monto, anular.moneda)}) deja de contar en el panel. No se borra: queda en el historial con el motivo.`}
          alCerrar={() => setAnular(null)}
          alConfirmar={async () => {
            if (motivo.trim().length < 3) return false
            const r = await ejecutar(() => api.post(`/finanzas/movimientos/${anular.id}/anular`, { motivo }), 'Movimiento anulado.')
            if (r) { setAnular(null); lista.recargar() }
            return Boolean(r)
          }}>
          <Campo etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} required maxLength={300} placeholder="Ej.: se cargó dos veces" disabled={ocupado} />
        </Confirmar>
      ) : null}
      {historial ? <Historial movimiento={historial} alCerrar={() => setHistorial(null)} /> : null}
      {verNegocios ? <Negocios alCerrar={() => { setVerNegocios(false); negocios.recargar() }} /> : null}
    </div>
  )
}

function Historial({ movimiento, alCerrar }) {
  const h = useDatos(`/finanzas/movimientos/${movimiento.id}/historial`)
  return (
    <Modal titulo="Historial del movimiento" alCerrar={alCerrar}>
      <p><strong>{movimiento.concepto}</strong> · {movimiento.negocio}</p>
      <p className="suave" style={{ fontSize: 13 }}>Tipo de cambio guardado: {formatearTC(movimiento.tc)} ({movimiento.tc_tipo === 'oficial' ? 'oficial BCB' : 'paralelo'}).</p>
      {h.cargando ? <Cargando /> : (
        <ul className="lista-simple">
          {(h.datos ?? []).map((x, i) => (
            <li key={i}><span><strong>{x.accion}</strong> · {x.usuario ?? '—'}<br /><small className="suave">{x.detalle}</small></span><small className="suave">{x.fecha.replace('T', ' ').slice(0, 16)} UTC</small></li>
          ))}
          {!(h.datos ?? []).length ? <li className="suave">Cargado con los datos de ejemplo.</li> : null}
        </ul>
      )}
    </Modal>
  )
}

function Negocios({ alCerrar }) {
  const l = useDatos('/negocios')
  const [nombre, setNombre] = useState('')
  const [ejecutar, ocupado] = useAccion()
  return (
    <Modal titulo="Negocios de Don Emiliano" alCerrar={alCerrar}>
      <ul className="lista-simple">
        {(l.datos ?? []).map((n) => (
          <li key={n.id}>
            <span>{n.nombre} {n.origen === 'erp' ? <small className="suave">· se alimenta solo del ERP</small> : null} {!n.activo ? <span className="insignia">Oculto</span> : null}</span>
            {n.origen !== 'erp' ? (
              <button type="button" className="boton boton-chico" disabled={ocupado} onClick={async () => { if (await ejecutar(() => api.put(`/negocios/${n.id}`, { activo: n.activo ? 0 : 1 }))) l.recargar() }}>{n.activo ? 'Ocultar' : 'Mostrar'}</button>
            ) : null}
          </li>
        ))}
      </ul>
      <form className="fila" style={{ marginTop: 14, alignItems: 'flex-end' }} onSubmit={async (e) => {
        e.preventDefault()
        if (await ejecutar(() => api.post('/negocios', { nombre }), 'Negocio agregado.')) { setNombre(''); l.recargar() }
      }}>
        <Campo etiqueta="Agregar negocio" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Alquileres" required maxLength={60} className="espacio" />
        <button type="submit" className="boton boton-primario" disabled={ocupado}>Agregar</button>
      </form>
    </Modal>
  )
}
