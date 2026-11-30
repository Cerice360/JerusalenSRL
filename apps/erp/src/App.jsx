// Armazón del ERP de Jerusalén SRL: sesión, menú según permisos, tema claro/noche, moneda (USD/Bs),
// dólar del día, botón «Registrar ingreso / gasto» y avisos.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import MarmolFondo from '@ui/MarmolFondo.jsx'
import { MarcaJerusalen, PieCerice } from '@ui/marca.jsx'
import { configurarMoneda, formatearFecha, formatearNumero } from '@ui/formatos.js'
import { api, configurarApi } from './api.js'
import { Cargando, Contexto, Icono, useRuta } from './componentes.jsx'
import { RegistrarMovimiento } from './movimientos.jsx'
import Ingresar from './paginas/Ingresar.jsx'

// Cada módulo se carga solo cuando se abre (el primer ingreso es más liviano)
const Inicio = lazy(() => import('./paginas/Inicio.jsx'))
const Proformas = lazy(() => import('./paginas/Proformas.jsx'))
const Ventas = lazy(() => import('./paginas/Ventas.jsx'))
const Clientes = lazy(() => import('./paginas/Clientes.jsx'))
const Proyectos = lazy(() => import('./paginas/Proyectos.jsx'))
const Planchas = lazy(() => import('./paginas/Planchas.jsx'))
const Inventario = lazy(() => import('./paginas/Inventario.jsx'))
const Finanzas = lazy(() => import('./paginas/Finanzas.jsx'))
const Contabilidad = lazy(() => import('./paginas/Contabilidad.jsx'))
const RRHH = lazy(() => import('./paginas/RRHH.jsx'))
const Reportes = lazy(() => import('./paginas/Reportes.jsx'))
const Ajustes = lazy(() => import('./paginas/Ajustes.jsx'))

const MODULOS = [
  { ruta: 'inicio', nombre: 'Hoy en el taller', icono: 'inicio', permiso: 'panel', Pagina: Inicio, seccion: '' },
  { ruta: 'proformas', nombre: 'Proformas', icono: 'proformas', permiso: 'proformas', Pagina: Proformas, seccion: 'Atención al cliente' },
  { ruta: 'ventas', nombre: 'Ventas y cobros', icono: 'ventas', permiso: 'ventas', Pagina: Ventas, seccion: 'Atención al cliente' },
  { ruta: 'clientes', nombre: 'Clientes', icono: 'clientes', permiso: 'clientes', Pagina: Clientes, seccion: 'Atención al cliente' },
  { ruta: 'proyectos', nombre: 'Costos por trabajo', icono: 'proyectos', permiso: 'proyectos', Pagina: Proyectos, seccion: 'Piedra y taller' },
  { ruta: 'planchas', nombre: 'Planchas y cortes', icono: 'planchas', permiso: 'planchas', Pagina: Planchas, seccion: 'Piedra y taller' },
  { ruta: 'inventario', nombre: 'Stock y compras', icono: 'inventario', permiso: 'inventario', Pagina: Inventario, seccion: 'Piedra y taller' },
  { ruta: 'finanzas', nombre: 'Finanzas del dueño', icono: 'dinero', permiso: 'finanzas', Pagina: Finanzas, seccion: 'Plata y gente' },
  { ruta: 'contabilidad', nombre: 'Contabilidad', icono: 'contabilidad', permiso: 'contabilidad', Pagina: Contabilidad, seccion: 'Plata y gente' },
  { ruta: 'rrhh', nombre: 'Personal y planilla', icono: 'rrhh', permiso: 'rrhh', Pagina: RRHH, seccion: 'Plata y gente' },
  { ruta: 'reportes', nombre: 'Reportes y gráficas', icono: 'reportes', permiso: 'reportes', Pagina: Reportes, seccion: 'Plata y gente' },
  { ruta: 'ajustes', nombre: 'Usuarios y ajustes', icono: 'ajustes', permiso: 'ajustes', Pagina: Ajustes, seccion: 'Plata y gente' },
]

const leer = (clave, defecto) => {
  try {
    return localStorage.getItem(clave) || defecto
  } catch {
    return defecto
  }
}
const guardar = (clave, valor) => {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}

/** Cajita del dólar del día: paralelo y oficial BCB, con fecha, fuente y aviso si está viejo. */
function DolarHoy({ tc, moneda, setMoneda }) {
  if (!tc) return null
  return (
    <section className="dolar-hoy" aria-label="Dólar de hoy">
      <div className="fila-entre">
        <p className="dolar-titulo">Dólar hoy</p>
        <div className="interruptor-moneda" role="group" aria-label="Ver montos en">
          {['USD', 'Bs'].map((m) => (
            <button key={m} type="button" aria-pressed={moneda === m} onClick={() => setMoneda(m)}>{m}</button>
          ))}
        </div>
      </div>
      {['paralelo', 'oficial'].map((t) => {
        const x = tc.tipos?.[t]
        if (!x) return null
        return (
          <div key={t} className="dolar-fila" title={`${x.nombre}: ${x.fuente ?? 'sin fuente'}${x.fecha ? `, ${formatearFecha(x.fecha)}` : ''}`}>
            <span>{x.corto}{tc.usoCostos === t || tc.usoPrecios === t ? <small> · en uso</small> : null}</span>
            <strong>{x.valor ? `${formatearNumero(x.valor, 2)} Bs` : '—'}</strong>
            {x.aviso ? <small className="dolar-aviso"><Icono nombre="alerta" /> {x.aviso}</small> : <small className="suave">{formatearFecha(x.fecha)} · {x.fuente}</small>}
          </div>
        )
      })}
    </section>
  )
}

export default function App() {
  const [usuario, setUsuario] = useState(undefined) // undefined = verificando
  const [sucursales, setSucursales] = useState([])
  const [ajustes, setAjustes] = useState(null)
  const [tipoCambio, setTipoCambio] = useState(null)
  const [avisos, setAvisos] = useState([])
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [registrar, setRegistrar] = useState(false)
  const [version, setVersion] = useState(0) // fuerza recarga de la página actual tras registrar
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema || 'claro')
  const [moneda, setMonedaEstado] = useState(() => leer('jerusalen-moneda', 'USD'))
  const ruta = useRuta()

  const notificar = useCallback((texto, nivel = 'info') => {
    const id = Math.random()
    setAvisos((a) => [...a.slice(-3), { id, texto, nivel }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), nivel === 'error' ? 7000 : 4500)
  }, [])

  const cargarTC = useCallback(() => api.get('/tipo-cambio').then((r) => {
    configurarMoneda({ tc: r.tipos?.[r.usoPrecios]?.valor ?? null })
    setTipoCambio(r)
    return r
  }).catch(() => null), [])

  useEffect(() => {
    configurarApi({ noAutorizado: () => setUsuario(null) })
    api.get('/auth/yo').then((r) => setUsuario(r.tipoSesion === 'pin' ? null : r.usuario)).catch(() => setUsuario(null))
  }, [])

  useEffect(() => {
    if (!usuario) return
    api.get('/sucursales').then(setSucursales).catch(() => {})
    api.get('/ajustes').then(setAjustes).catch(() => {})
    cargarTC()
  }, [usuario, cargarTC])

  useEffect(() => {
    document.documentElement.dataset.tema = tema
    guardar('jerusalen-tema', tema)
  }, [tema])

  const setMoneda = (m) => {
    configurarMoneda({ moneda: m })
    guardar('jerusalen-moneda', m)
    setMonedaEstado(m)
  }
  configurarMoneda({ moneda })

  useEffect(() => setMenuAbierto(false), [ruta])

  const visibles = useMemo(() => MODULOS.filter((m) => usuario?.permisos?.[m.permiso]), [usuario])
  const puedeRegistrar = usuario?.permisos?.finanzas === 'escribir'
  const salir = async () => {
    await api.post('/auth/salir').catch(() => {})
    setUsuario(null)
    location.hash = ''
  }

  const contexto = useMemo(
    () => ({
      usuario, sucursales, ajustes, notificar, tema, setTema, tipoCambio, moneda, setMoneda, recargarTC: cargarTC,
      recargarSucursales: () => api.get('/sucursales').then(setSucursales), recargarAjustes: () => api.get('/ajustes').then(setAjustes),
    }),
    [usuario, sucursales, ajustes, notificar, tema, tipoCambio, moneda, cargarTC],
  )

  if (usuario === undefined) return <div className="pantalla-centro"><Cargando /></div>

  const avisosNodo = (
    <div className="notificaciones" aria-live="polite">
      {avisos.map((a) => <div key={a.id} className={`aviso aviso-${a.nivel}`} role={a.nivel === 'error' ? 'alert' : 'status'}>{a.texto}</div>)}
    </div>
  )

  if (!usuario) {
    return (
      <Contexto.Provider value={contexto}>
        <MarmolFondo />
        <Ingresar alIngresar={(u) => setUsuario(u)} />
        {avisosNodo}
      </Contexto.Provider>
    )
  }

  const actual = visibles.find((m) => m.ruta === ruta.partes[0]) ?? visibles[0]
  const Pagina = actual?.Pagina
  let seccionPrevia = null
  const botonRegistrar = puedeRegistrar ? (
    <button type="button" className="boton boton-registrar" onClick={() => setRegistrar(true)}>
      <Icono nombre="mas" /> Registrar ingreso / gasto
    </button>
  ) : null

  return (
    <Contexto.Provider value={contexto}>
      <MarmolFondo />
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <div className="armazon">
        <aside className={`lateral ${menuAbierto ? 'abierto' : ''}`} aria-label="Menú principal">
          <MarcaJerusalen className="lateral-marca" />
          {botonRegistrar}
          <nav>
            {visibles.map((m) => {
              const titulo = m.seccion && m.seccion !== seccionPrevia ? <p className="nav-seccion">{m.seccion}</p> : null
              seccionPrevia = m.seccion
              return (
                <div key={m.ruta}>
                  {titulo}
                  <a href={`#/${m.ruta}`} className={actual?.ruta === m.ruta ? 'activo' : ''} aria-current={actual?.ruta === m.ruta ? 'page' : undefined}>
                    <Icono nombre={m.icono} /> {m.nombre}
                  </a>
                </div>
              )
            })}
          </nav>
          <DolarHoy tc={tipoCambio} moneda={moneda} setMoneda={setMoneda} />
          <div className="lateral-pie">
            <div>
              <p className="usuario-nombre">{usuario.nombre}</p>
              <p className="usuario-rol">{usuario.rolNombre}{usuario.sucursal ? ` · ${usuario.sucursal.split(' — ')[0]}` : ''}</p>
            </div>
            <div className="fila" style={{ gap: 6 }}>
              <button type="button" className="boton boton-icono boton-chico" onClick={() => setTema(tema === 'noche' ? 'claro' : 'noche')} aria-label={tema === 'noche' ? 'Cambiar a modo claro' : 'Cambiar a modo noche'} title={tema === 'noche' ? 'Modo claro' : 'Modo noche'}>
                <Icono nombre={tema === 'noche' ? 'sol' : 'luna'} />
              </button>
              <button type="button" className="boton boton-icono boton-chico" onClick={salir} aria-label="Salir" title="Salir">
                <Icono nombre="salir" />
              </button>
            </div>
          </div>
        </aside>
        {menuAbierto ? <div className="velo" onClick={() => setMenuAbierto(false)} aria-hidden="true" /> : null}
        <div className="principal">
          <header className="barra-superior">
            <button type="button" className="boton boton-icono" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" aria-expanded={menuAbierto}>
              <Icono nombre="menu" />
            </button>
            <MarcaJerusalen sub="" tamano={30} />
            <div className="fila" style={{ gap: 6 }}>
              <div className="interruptor-moneda" role="group" aria-label="Ver montos en">
                {['USD', 'Bs'].map((m) => <button key={m} type="button" aria-pressed={moneda === m} onClick={() => setMoneda(m)}>{m}</button>)}
              </div>
              <button type="button" className="boton boton-icono" onClick={() => setTema(tema === 'noche' ? 'claro' : 'noche')} aria-label="Cambiar tema">
                <Icono nombre={tema === 'noche' ? 'sol' : 'luna'} />
              </button>
            </div>
          </header>
          <main id="contenido" className="contenido" tabIndex={-1}>
            <Suspense fallback={<Cargando />}>
              {Pagina ? <Pagina key={`${actual.ruta}-${moneda}-${version}`} ruta={ruta} /> : <p>No tienes módulos asignados. Habla con el administrador.</p>}
            </Suspense>
          </main>
          <PieCerice />
        </div>
      </div>
      {puedeRegistrar ? (
        <button type="button" className="boton-flotante" onClick={() => setRegistrar(true)} aria-label="Registrar ingreso o gasto">
          <Icono nombre="mas" /> <span>Ingreso / gasto</span>
        </button>
      ) : null}
      {registrar ? <RegistrarMovimiento alCerrar={() => setRegistrar(false)} alGuardar={() => setVersion((v) => v + 1)} /> : null}
      {avisosNodo}
    </Contexto.Provider>
  )
}
