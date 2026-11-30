// Usuarios, roles y ajustes de la empresa (datos del PDF, planilla, proformas) y cambio de contraseña.
import { useState } from 'react'
import { formatearFecha, formatearTC } from '@ui/formatos.js'
import { api } from '../api.js'
import { Cabecera, Campo, Cargando, ErrorCarga, Estado, Icono, Modal, Pestanas, SelectorSucursal, Tabla, useAccion, useApp, useDatos, usePuede } from '../componentes.jsx'

const ROLES = { dueno: 'Dueño (solo panel)', administrador: 'Administrador', vendedor: 'Vendedor', cortador: 'Cortador / Arquitecto', contador: 'Contador', rrhh: 'Recursos humanos' }

export default function Ajustes() {
  const puede = usePuede()
  const admin = puede('usuarios', 'escribir')
  const tc = puede('tipoCambio', 'escribir')
  const [pestana, setPestana] = useState(admin ? 'usuarios' : tc ? 'dolar' : 'cuenta')
  const opciones = [...(admin ? [['usuarios', 'Usuarios'], ['empresa', 'Empresa y PDF']] : []), ...(tc ? [['dolar', 'Dólar']] : []), ...(admin ? [['planilla', 'Planilla'], ['bitacora', 'Bitácora']] : []), ['cuenta', 'Mi cuenta']]
  return (
    <>
      <Cabecera titulo="Usuarios y ajustes" />
      <Pestanas valor={pestana} alCambiar={setPestana} opciones={opciones} />
      {pestana === 'usuarios' ? <Usuarios /> : null}
      {pestana === 'empresa' ? <Empresa /> : null}
      {pestana === 'dolar' ? <Dolar /> : null}
      {pestana === 'planilla' ? <AjustePlanilla /> : null}
      {pestana === 'bitacora' ? <Bitacora /> : null}
      {pestana === 'cuenta' ? <MiCuenta /> : null}
    </>
  )
}

function Usuarios() {
  const { datos, error, cargando, recargar } = useDatos('/usuarios')
  const [editar, setEditar] = useState(null)
  const [ejecutar, ocupado] = useAccion()
  const set = (k) => (e) => setEditar({ ...editar, [k]: e.target.value })
  const guardar = async (e) => {
    e.preventDefault()
    const cuerpo = { nombre: editar.nombre, email: editar.email, rol: editar.rol, sucursal_id: editar.sucursal_id || undefined, telefono: editar.telefono, activo: editar.activo ? 1 : 0 }
    if (editar.clave) cuerpo.clave = editar.clave
    if (editar.pin) cuerpo.pin = editar.pin
    const r = await ejecutar(() => (editar.id ? api.put(`/usuarios/${editar.id}`, cuerpo) : api.post('/usuarios', cuerpo)), 'Usuario guardado.')
    if (r) { setEditar(null); recargar() }
  }
  return (
    <>
      <div className="filtros"><button type="button" className="boton boton-primario" onClick={() => setEditar({ nombre: '', email: '', rol: 'vendedor', sucursal_id: 1, telefono: '', activo: 1, clave: '', pin: '' })}><Icono nombre="mas" /> Nuevo usuario</button></div>
      <ErrorCarga error={error} reintentar={recargar} />
      {cargando && !datos ? <Cargando /> : (
        <Tabla etiqueta="Usuarios" filas={datos ?? []} alElegir={(u) => setEditar({ ...u, clave: '', pin: '' })} columnas={[
          { titulo: 'Nombre', valor: (u) => <><strong>{u.nombre}</strong>{u.activo ? null : <> <Estado valor="inactivo" /></>}</> },
          { titulo: 'Correo', valor: (u) => u.email },
          { titulo: 'Rol', valor: (u) => ROLES[u.rol] },
          { titulo: 'Sucursal', valor: (u) => u.sucursal?.split(' — ')[0] ?? '—' },
          { titulo: 'PIN', valor: (u) => (u.tiene_pin ? 'Sí' : '—') },
        ]} />
      )}
      {editar ? (
        <Modal titulo={editar.id ? `Editar ${editar.nombre}` : 'Nuevo usuario'} alCerrar={() => setEditar(null)}>
          <form className="formulario" onSubmit={guardar}>
            <Campo etiqueta="Nombre" className="ancho-completo" value={editar.nombre} onChange={set('nombre')} required />
            <Campo etiqueta="Correo" type="email" value={editar.email} onChange={set('email')} required />
            <Campo etiqueta="Teléfono" value={editar.telefono} onChange={set('telefono')} />
            <Campo etiqueta="Rol" como="select" value={editar.rol} onChange={set('rol')}>
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Campo>
            <SelectorSucursal valor={editar.sucursal_id} alCambiar={(v) => setEditar({ ...editar, sucursal_id: v })} todas={false} />
            {editar.rol !== 'dueno' ? <Campo etiqueta={editar.id ? 'Nueva contraseña' : 'Contraseña'} type="password" autoComplete="new-password" minLength={8} value={editar.clave} onChange={set('clave')} required={!editar.id} ayuda={editar.id ? 'Vacío = no cambiar' : 'Mínimo 8 caracteres'} /> : null}
            {['dueno', 'administrador'].includes(editar.rol) ? <Campo etiqueta={editar.id ? 'Nuevo PIN del panel del dueño' : 'PIN del panel del dueño'} inputMode="numeric" pattern="\d{4,6}" maxLength={6} value={editar.pin} onChange={set('pin')} required={!editar.id && editar.rol === 'dueno'} ayuda="4 a 6 números" /> : null}
            {editar.id ? <label className="fila ancho-completo"><input type="checkbox" checked={Boolean(editar.activo)} onChange={(e) => setEditar({ ...editar, activo: e.target.checked })} /> Activo</label> : null}
            <div className="modal-pie ancho-completo">
              <button type="button" className="boton" onClick={() => setEditar(null)}>Cancelar</button>
              <button type="submit" className="boton boton-primario" disabled={ocupado}>Guardar</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  )
}

function FormAjuste({ clave, campos, titulo, nota }) {
  const { ajustes, recargarAjustes } = useApp()
  const [v, setV] = useState(() => ({ ...ajustes?.[clave] }))
  const [ejecutar, ocupado] = useAccion()
  if (!ajustes) return <Cargando />
  return (
    <form className="tarjeta formulario" onSubmit={async (e) => {
      e.preventDefault()
      if (await ejecutar(() => api.put(`/ajustes/${clave}`, v), 'Ajustes guardados.')) recargarAjustes()
    }}>
      <h2 className="ancho-completo">{titulo}</h2>
      {nota ? <p className="suave ancho-completo">{nota}</p> : null}
      {campos.map(([k, etiqueta, extra = {}]) => (
        <Campo key={k} etiqueta={etiqueta} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: extra.type === 'number' ? e.target.value : e.target.value })} {...extra} />
      ))}
      <div className="ancho-completo"><button type="submit" className="boton boton-primario" disabled={ocupado}>Guardar</button></div>
    </form>
  )
}

function Empresa() {
  return (
    <div className="pila">
      <FormAjuste clave="empresa" titulo="Datos de la empresa" nota="Aparecen en el encabezado del PDF de las proformas." campos={[
        ['nombre', 'Nombre'], ['lema', 'Lema'], ['nit', 'NIT'], ['telefono', 'Teléfono'], ['whatsapp', 'WhatsApp'], ['email', 'Correo'], ['direccion', 'Dirección', { className: 'ancho-completo' }],
      ]} />
      <FormAjuste clave="proformas" titulo="Proformas" campos={[
        ['validez_dias', 'Validez por defecto (días)', { type: 'number', min: 1 }], ['condiciones', 'Condiciones (al pie del PDF)', { como: 'textarea', className: 'ancho-completo' }],
      ]} />
    </div>
  )
}

function AjustePlanilla() {
  return (
    <FormAjuste clave="planilla" titulo="Parámetros de la planilla"
      nota="Cambian por decreto: revísalos con el contador cada año. El bono de antigüedad se calcula sobre 3 salarios mínimos según la escala de años trabajados."
      campos={[['salario_minimo', 'Salario mínimo nacional (Bs)', { type: 'number', min: 1, step: 1 }], ['aporte_laboral_pct', 'Aporte laboral a la Gestora / AFP (%)', { type: 'number', min: 0, step: 0.01 }]]} />
  )
}

function Bitacora() {
  const { datos, error, cargando } = useDatos('/bitacora')
  if (error) return <ErrorCarga error={error} />
  if (cargando && !datos) return <Cargando />
  return (
    <Tabla etiqueta="Bitácora" filas={datos} columnas={[
      { titulo: 'Fecha', valor: (b) => `${formatearFecha(b.fecha.slice(0, 10))} ${b.fecha.slice(11, 16)} UTC` },
      { titulo: 'Usuario', valor: (b) => b.nombre ?? '—' },
      { titulo: 'Acción', valor: (b) => b.accion },
      { titulo: 'Detalle', valor: (b) => <small>{b.detalle}</small> },
    ]} />
  )
}

function MiCuenta() {
  const { usuario } = useApp()
  const [c, setC] = useState({ actual: '', nueva: '', repetir: '' })
  const [ejecutar, ocupado] = useAccion()
  const { notificar } = useApp()
  return (
    <form className="tarjeta formulario" style={{ maxWidth: 560 }} onSubmit={async (e) => {
      e.preventDefault()
      if (c.nueva !== c.repetir) return notificar('Las contraseñas nuevas no coinciden.', 'error')
      if (await ejecutar(() => api.post('/auth/clave', { actual: c.actual, nueva: c.nueva }), 'Contraseña cambiada. Se cerraron tus otras sesiones.')) setC({ actual: '', nueva: '', repetir: '' })
    }}>
      <h2 className="ancho-completo">Cambiar mi contraseña</h2>
      <p className="suave ancho-completo">{usuario.nombre} · {usuario.email}</p>
      <Campo etiqueta="Contraseña actual" type="password" autoComplete="current-password" className="ancho-completo" value={c.actual} onChange={(e) => setC({ ...c, actual: e.target.value })} required />
      <Campo etiqueta="Nueva contraseña" type="password" autoComplete="new-password" minLength={8} value={c.nueva} onChange={(e) => setC({ ...c, nueva: e.target.value })} required />
      <Campo etiqueta="Repetir" type="password" autoComplete="new-password" minLength={8} value={c.repetir} onChange={(e) => setC({ ...c, repetir: e.target.value })} required />
      <div className="ancho-completo"><button type="submit" className="boton boton-primario" disabled={ocupado}>Cambiar contraseña</button></div>
    </form>
  )
}

/** Dólar paralelo y oficial (BCB): valores, carga manual, fuentes automáticas y cuál se usa. */
function Dolar() {
  const { tipoCambio, recargarTC, usuario, notificar } = useApp()
  const [ejecutar, ocupado] = useAccion()
  const [manual, setManual] = useState({ tipo: 'paralelo', valor: '' })
  const [a, setA] = useState(null)
  const hist = useDatos(`/tipo-cambio/historial?tipo=${manual.tipo}`)
  const datos = useDatos('/tipo-cambio')
  const aj = a ?? datos.datos?.ajustes
  if (!tipoCambio || !aj) return <Cargando />
  const guardarAjustes = async (e) => {
    e.preventDefault()
    if (await ejecutar(() => api.put('/tipo-cambio/ajustes', aj), 'Ajustes del dólar guardados.')) { recargarTC(); datos.recargar() }
  }
  return (
    <div className="pila">
      <div className="rejilla" style={{ '--min': '260px' }}>
        {['paralelo', 'oficial'].map((t) => {
          const x = tipoCambio.tipos[t]
          return (
            <section key={t} className="tarjeta kpi">
              <div className="kpi-etiqueta">{x.nombre}</div>
              <div className="kpi-valor">{formatearTC(x.valor)}</div>
              <div className="kpi-detalle">
                {x.fecha ? `Del ${formatearFecha(x.fecha)} · ${x.fuente}` : 'Sin valor'} · {x.automatico ? 'se actualiza solo cada hora' : 'sin fuente automática'}
                {x.aviso ? <p className="campo-error" style={{ margin: '6px 0 0' }}>{x.aviso}</p> : null}
              </div>
            </section>
          )
        })}
      </div>

      <form className="tarjeta formulario" onSubmit={async (e) => {
        e.preventDefault()
        if (await ejecutar(() => api.post('/tipo-cambio', { tipo: manual.tipo, valor: Number(String(manual.valor).replace(',', '.')) }), 'Valor guardado. Los documentos nuevos usan este tipo de cambio.')) { setManual({ ...manual, valor: '' }); recargarTC(); hist.recargar() }
      }}>
        <h2 className="ancho-completo">Cargar el valor a mano</h2>
        <p className="suave ancho-completo">Úsalo si la fuente automática no está conectada o falla. Lo ya registrado no cambia: cada proforma, venta, compra y movimiento guarda el tipo de cambio de su día.</p>
        <Campo etiqueta="Dólar" como="select" value={manual.tipo} onChange={(e) => setManual({ ...manual, tipo: e.target.value })}>
          <option value="paralelo">Paralelo (mercado)</option>
          <option value="oficial">Oficial del Banco Central de Bolivia</option>
        </Campo>
        <Campo etiqueta="Bolivianos por 1 USD" type="number" min="1" max="100" step="0.01" value={manual.valor} onChange={(e) => setManual({ ...manual, valor: e.target.value })} required />
        <div className="ancho-completo fila">
          <button type="submit" className="boton boton-primario" disabled={ocupado}>Guardar valor</button>
          <button type="button" className="boton" disabled={ocupado} onClick={async () => {
            const r = await ejecutar(() => api.post('/tipo-cambio/actualizar'))
            if (!r) return
            recargarTC()
            hist.recargar()
            const res = Object.values(r.resultado)
            if (res.every((x) => x.omitido)) notificar('Todavía no hay fuentes automáticas. Carga el valor a mano o agrega la dirección abajo.', 'info')
            else if (res.some((x) => !x.ok && !x.omitido)) notificar('Alguna fuente no respondió: se sigue usando el último valor guardado.', 'error')
            else notificar('Dólar actualizado.', 'ok')
          }}>Consultar las fuentes ahora</button>
        </div>
      </form>

      <form className="tarjeta formulario" onSubmit={guardarAjustes}>
        <h2 className="ancho-completo">Qué dólar usar</h2>
        <Campo etiqueta="Para costos de compra y gastos" como="select" value={aj.costos} onChange={(e) => setA({ ...aj, costos: e.target.value })}>
          <option value="paralelo">Paralelo</option><option value="oficial">Oficial (BCB)</option>
        </Campo>
        <Campo etiqueta="Para precios, proformas, ventas e ingresos" como="select" value={aj.precios} onChange={(e) => setA({ ...aj, precios: e.target.value })}>
          <option value="paralelo">Paralelo</option><option value="oficial">Oficial (BCB)</option>
        </Campo>
        <h2 className="ancho-completo" style={{ marginTop: 10 }}>Fuentes automáticas</h2>
        <p className="suave ancho-completo">Dirección de una página o servicio que devuelva el valor (JSON o texto). Si está vacía se usa la variable del servidor (TC_PARALELO_URL o TC_BCB_URL). El campo es opcional: sirve cuando el JSON tiene otra forma, por ejemplo <code>data.venta</code>.</p>
        <Campo etiqueta="Fuente del dólar paralelo" type="url" placeholder="https://…" value={aj.paraleloUrl} onChange={(e) => setA({ ...aj, paraleloUrl: e.target.value })} />
        <Campo etiqueta="Campo (opcional)" value={aj.paraleloCampo} onChange={(e) => setA({ ...aj, paraleloCampo: e.target.value })} />
        <Campo etiqueta="Fuente del dólar oficial (BCB)" type="url" placeholder="https://…" value={aj.bcbUrl} onChange={(e) => setA({ ...aj, bcbUrl: e.target.value })} />
        <Campo etiqueta="Campo (opcional)" value={aj.bcbCampo} onChange={(e) => setA({ ...aj, bcbCampo: e.target.value })} />
        <div className="ancho-completo"><button type="submit" className="boton boton-primario" disabled={ocupado}>Guardar</button></div>
      </form>

      <section className="tarjeta">
        <h2>Últimos valores del dólar {manual.tipo === 'oficial' ? 'oficial' : 'paralelo'}</h2>
        {hist.cargando && !hist.datos ? <Cargando /> : (
          <Tabla etiqueta="Historial del tipo de cambio" filas={(hist.datos ?? []).slice(0, 15)} columnas={[
            { titulo: 'Fecha', valor: (h) => formatearFecha(h.fecha) },
            { titulo: 'Valor', clase: 'num', valor: (h) => formatearTC(h.valor) },
            { titulo: 'Fuente', valor: (h) => (h.manual ? `A mano${h.usuario ? ` (${h.usuario})` : ''}` : h.fuente) },
          ]} />
        )}
      </section>

      {usuario.rol === 'administrador' ? <ReiniciarDemo /> : null}
    </div>
  )
}

/** Solo existe cuando el servidor corre en modo demo (DEMO_SIN_LOGIN=1). */
function ReiniciarDemo() {
  const demo = useDatos('/demo/roles')
  const [ejecutar, ocupado] = useAccion()
  if (!demo.datos?.activo) return null
  return (
    <section className="tarjeta">
      <h2>Demo</h2>
      <p className="suave">Borra todo lo cargado y vuelve a poner los datos de ejemplo (mármol y ganadería). Se cierra la sesión.</p>
      <button type="button" className="boton boton-peligro" disabled={ocupado} onClick={async () => {
        if (!confirm('¿Reiniciar la demo? Se pierde todo lo cargado.')) return
        if (await ejecutar(() => api.post('/demo/reiniciar'))) location.href = '/'
      }}>Reiniciar la demo</button>
    </section>
  )
}
