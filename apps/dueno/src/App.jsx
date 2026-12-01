// Panel de Don Emiliano: sus finanzas de todos los negocios en una sola pantalla.
// Letra grande, pocos botones, sin palabras técnicas. Solo lectura.
// Lo que Nain carga en el ERP aparece al instante (avisos en vivo por SSE; si se cortan, consulta cada 15 s).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dona } from '@ui/dona.jsx'
import { MarcaJerusalen, PieCerice } from '@ui/marca.jsx'
import { configurarMoneda, formatearFecha, formatearMes, formatearNumero, MESES, sumarMes, textoEnVista, textoTCResumen } from '@ui/formatos.js'
import { BotonMoneda, useMoneda } from '@ui/BotonMoneda.jsx'
import MarmolFondo from '@ui/MarmolFondo.jsx'
import { api } from './api.js'
import { resumenDemo } from './datosDemo.js'
import { Desglose } from './Desglose.jsx'
import { DetalleMarmol } from './DetalleMarmol.jsx'
import { plata, textoVariacion, textoVoz } from './calculos.js'
import { I, Icono } from './iconos.jsx'

const hayVoz = typeof window !== 'undefined' && 'speechSynthesis' in window

function hablar(texto, alTerminar) {
  if (!hayVoz) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(texto)
  u.lang = 'es-BO'
  const voces = window.speechSynthesis.getVoices()
  u.voice = voces.find((v) => v.lang === 'es-BO') ?? voces.find((v) => v.lang?.startsWith('es-') && /419|US|MX|AR/.test(v.lang)) ?? voces.find((v) => v.lang?.startsWith('es')) ?? null
  u.rate = 0.9
  u.onend = alTerminar
  u.onerror = alTerminar
  window.speechSynthesis.speak(u)
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const fechaLarga = (f) => {
  const [a, m, d] = f.split('-').map(Number)
  return `${DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${d} de ${MESES[m - 1]}`
}

// ───────────────────────── Ingreso con PIN ─────────────────────────

function Ingreso({ alEntrar, alDemo, alSinPin, error, ocupado }) {
  const [pin, setPin] = useState('')
  const enviar = useCallback(() => pin.length >= 4 && alEntrar(pin), [pin, alEntrar])
  const tocar = (d) => setPin((p) => (p.length < 6 ? p + d : p))
  useEffect(() => {
    const tecla = (e) => {
      if (/^\d$/.test(e.key)) tocar(e.key)
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1))
      else if (e.key === 'Enter') enviar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [enviar])
  useEffect(() => {
    if (error) setPin('')
  }, [error])

  return (
    <main className="ingreso">
      <MarcaJerusalen sub="Mis negocios" tamano={44} />
      <h1>Ponga su número secreto</h1>
      <div className="puntos" aria-label={`${pin.length} números escritos`} role="status">
        {Array.from({ length: Math.max(4, pin.length) }, (_, i) => <span key={i} className={i < pin.length ? 'lleno' : ''} />)}
      </div>
      {error ? <p className="error-pin" role="alert">{error}</p> : null}
      <div className="teclado" role="group" aria-label="Teclado numérico">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" onClick={() => tocar(d)}>{d}</button>
        ))}
        <button type="button" className="tecla-borrar" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Borrar el último número">
          <Icono d={I.borrar} grande />
        </button>
        <button type="button" onClick={() => tocar('0')}>0</button>
        <button type="button" className="tecla-entrar" onClick={enviar} disabled={pin.length < 4 || ocupado}>
          {ocupado ? '…' : 'Entrar'}
        </button>
      </div>
      {alSinPin ? (
        <button type="button" className="boton-sin-pin" onClick={alSinPin} disabled={ocupado}>Entrar como dueño sin número (demo)</button>
      ) : null}
      <button type="button" className="enlace-demo" onClick={alDemo}>Mirar con números de ejemplo</button>
      <PieCerice />
    </main>
  )
}

// ───────────────────────── Piezas del panel ─────────────────────────

function Resultado({ f }) {
  const t = f.totales
  const v = textoVariacion(t.variacionNetaPct, f.mes, { mismosDias: f.mesEnCurso })
  const positivo = t.neta >= 0
  return (
    <section className={`resultado ${positivo ? 'positivo' : 'negativo'}`} aria-label="Lo que le queda este mes">
      <p className="resultado-titulo">{positivo ? 'Este mes le quedan' : 'Este mes está perdiendo'}</p>
      <p className="resultado-monto">{plata(Math.abs(t.neta))}</p>
      {textoTCResumen() ? <p className="nota-tc">{textoTCResumen()}</p> : null}
      {v ? (
        <p className={`resultado-variacion ${v.sube === true ? 'sube' : v.sube === false ? 'baja' : ''}`}>
          {v.sube != null ? <Icono d={v.sube ? I.sube : I.baja} /> : null} {v.texto}
          <small> (antes: {plata(t.anterior.neta)})</small>
        </p>
      ) : null}
      <div className="resultado-partes">
        <p><span>Entró</span><strong className="gana">{plata(t.ingresos)}</strong></p>
        <p className="menos" aria-hidden="true">−</p>
        <p><span>Salió</span><strong className="gasta">{plata(t.gastos)}</strong></p>
      </div>
    </section>
  )
}

function Negocios({ f, alAbrir }) {
  return (
    <section aria-label="Cada negocio" className="negocios">
      <h2 className="titulo-seccion">Cada negocio</h2>
      <ul>
        {f.negocios.map((n) => (
          <li key={n.id} className="negocio">
            <div className="negocio-cabecera">
              <h3>{n.nombre}</h3>
              <p className={`negocio-neta ${n.neta >= 0 ? 'gana' : 'gasta'}`}>{n.neta >= 0 ? 'Deja' : 'Pierde'} <strong>{plata(Math.abs(n.neta))}</strong></p>
            </div>
            <div className="negocio-botones">
              <button type="button" className="boton-grande boton-gana" onClick={() => alAbrir(n.id, 'ingresos')}>
                <span>Lo que ganó</span><strong>{plata(n.ingresos.total)}</strong>
              </button>
              <button type="button" className="boton-grande boton-gasta" onClick={() => alAbrir(n.id, 'gastos')}>
                <span>Lo que gastó</span><strong>{plata(n.gastos.total)}</strong>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function MejorPeor({ mp }) {
  if (!mp || (!mp.bien.length && !mp.mal.length)) return null
  return (
    <section className="mejor-peor" aria-label="Qué va mejor y qué va peor">
      <div className="mp-col mp-bien">
        <h2 className="titulo-seccion"><Icono d={I.sube} /> Lo que va bien</h2>
        <ul>{mp.bien.map((t) => <li key={t}>{textoEnVista(t)}</li>)}</ul>
      </div>
      <div className="mp-col mp-mal">
        <h2 className="titulo-seccion"><Icono d={I.alerta} /> Para mirar</h2>
        <ul>{mp.mal.map((t) => <li key={t}>{textoEnVista(t)}</li>)}</ul>
      </div>
    </section>
  )
}

function DolarDelDia({ tc }) {
  if (!tc?.tipos) return null
  const p = tc.tipos.paralelo
  const o = tc.tipos.oficial
  const aviso = p?.aviso || o?.aviso
  return (
    <section className="dolar-dia" aria-label="Dólar de hoy">
      <p><span>Dólar paralelo</span> <strong>{p?.valor ? `${formatearNumero(p.valor, 2)} Bs` : '—'}</strong></p>
      <p><span>Dólar oficial (Banco Central)</span> <strong>{o?.valor ? `${formatearNumero(o.valor, 2)} Bs` : '—'}</strong></p>
      <p className="dolar-dia-nota">{p?.fecha ? `Del ${formatearFecha(p.fecha)} · ${p.fuente}` : ''}{aviso ? ` · ${aviso}` : ''}</p>
    </section>
  )
}

// ───────────────────────── Panel ─────────────────────────

export default function App() {
  const hoyMes = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 7)
  const [fase, setFase] = useState('cargando') // cargando | pin | panel
  const [demo, setDemo] = useState(() => new URLSearchParams(location.search).has('demo'))
  const [usuario, setUsuario] = useState(null)
  const [moneda, setMoneda] = useMoneda(usuario?.id ?? (demo ? 'demo' : null))
  const [mes, setMes] = useState(null)
  const [mesMax, setMesMax] = useState(hoyMes)
  const [datos, setDatos] = useState(null)
  const tcDatos = datos?.tipoCambio
  if (tcDatos?.tipos) configurarMoneda({ tcs: { oficial: tcDatos.tipos.oficial?.valor, paralelo: tcDatos.tipos.paralelo?.valor }, base: tcDatos.usoPrecios })
  const [error, setError] = useState('')
  const [errorPin, setErrorPin] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [hablando, setHablando] = useState(false)
  const [abierto, setAbierto] = useState(null) // { negocio, tipo }
  const [avisos, setAvisos] = useState([])
  const [enVivo, setEnVivo] = useState(false)
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema || (matchMedia('(prefers-color-scheme: dark)').matches ? 'noche' : 'claro'))
  const peticion = useRef(0)
  const mesRef = useRef(null)
  mesRef.current = mes

  useEffect(() => {
    document.documentElement.dataset.tema = tema
    try {
      localStorage.setItem('jerusalen-tema', tema)
    } catch {
      /* sin almacenamiento */
    }
  }, [tema])

  // ¿Ya hay sesión?
  useEffect(() => {
    if (demo) {
      setFase('panel')
      return
    }
    api.yo()
      .then((r) => {
        if (r.tipoSesion === 'pin' || ['dueno', 'administrador'].includes(r.usuario.rol)) {
          setUsuario(r.usuario)
          setFase('panel')
        } else setFase('pin')
      })
      .catch(() => setFase('pin'))
  }, [demo])

  const cargar = useCallback((m) => {
    const n = ++peticion.current
    setError('')
    if (demo) {
      setDatos(resumenDemo(m ?? hoyMes))
      return
    }
    api.finanzas(m)
      .then((d) => {
        if (n !== peticion.current) return
        setDatos(d)
        setMesMax(d.hoy.slice(0, 7))
        if (!mesRef.current) setMes(d.mes)
      })
      .catch((e) => {
        if (n !== peticion.current) return
        if (e.estado === 401 || e.estado === 403) setFase('pin')
        else setError('No se pudieron traer los números. Revise la conexión a internet.')
      })
  }, [demo, hoyMes])

  useEffect(() => {
    if (fase === 'panel') cargar(mes)
  }, [fase, mes, cargar])

  // Avisos en vivo: lo que Nain carga aparece al instante
  useEffect(() => {
    if (fase !== 'panel' || demo) return
    let fuente = null
    let sondeo = null
    const llego = (texto) => {
      const id = Math.random()
      setAvisos((a) => [{ id, texto }, ...a].slice(0, 3))
      setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 12000)
      cargar(mesRef.current)
    }
    const sondear = () => {
      if (sondeo) return
      // Plan B: si los avisos en vivo no funcionan (proxy, red), se pregunta cada 15 segundos
      let ultimoId = null
      sondeo = setInterval(async () => {
        try {
          const d = await api.finanzas(mesRef.current)
          const top = d.ultimos?.[0]
          if (ultimoId != null && top && `${top.id}-${top.estado}-${top.editado_en}` !== ultimoId) llego(`Hay un movimiento nuevo: ${top.concepto} (${top.negocio})`)
          ultimoId = top ? `${top.id}-${top.estado}-${top.editado_en}` : ''
          setDatos((x) => (x && x.mes === d.mes ? d : x))
        } catch { /* sin conexión: se reintenta */ }
      }, 15000)
    }
    if (typeof EventSource !== 'undefined') {
      fuente = new EventSource('/api/finanzas/eventos', { withCredentials: true })
      fuente.addEventListener('hola', () => setEnVivo(true))
      fuente.addEventListener('movimiento', (e) => {
        try {
          llego(JSON.parse(e.data).texto)
        } catch { /* mensaje raro */ }
      })
      let errores = 0
      fuente.onerror = () => {
        setEnVivo(false)
        if (++errores >= 3) {
          fuente.close()
          sondear()
        }
      }
    } else sondear()
    return () => {
      fuente?.close()
      if (sondeo) clearInterval(sondeo)
    }
  }, [fase, demo, cargar])

  useEffect(() => () => hayVoz && window.speechSynthesis.cancel(), [])

  const entrar = async (pin) => {
    setOcupado(true)
    setErrorPin('')
    try {
      const r = await api.pin(pin)
      setUsuario(r.usuario)
      setFase('panel')
    } catch (e) {
      setErrorPin(e.estado === 401 ? 'Ese número no es. Pruebe otra vez.' : e.estado === 429 ? e.message : 'No hay conexión con el sistema. Puede mirar los números de ejemplo.')
    } finally {
      setOcupado(false)
    }
  }

  const [sinPin, setSinPin] = useState(false)
  useEffect(() => {
    api.demoActivo().then((r) => setSinPin(!!r?.activo)).catch(() => setSinPin(false))
  }, [])
  const entrarSinPin = async () => {
    setOcupado(true)
    setErrorPin('')
    try {
      const r = await api.demoEntrar()
      setDemo(false)
      setUsuario(r.usuario)
      setFase('panel')
    } catch (e) {
      setErrorPin(e.message)
    } finally {
      setOcupado(false)
    }
  }

  const salir = async () => {
    if (hayVoz) window.speechSynthesis.cancel()
    if (!demo) await api.salir().catch(() => {})
    setDemo(false)
    setDatos(null)
    setMes(null)
    setFase('pin')
  }

  const escuchar = () => {
    if (hablando) {
      window.speechSynthesis.cancel()
      setHablando(false)
      return
    }
    setHablando(true)
    hablar(textoVoz(datos), () => setHablando(false))
  }

  if (fase === 'cargando') return <main className="cargando" aria-busy="true"><MarcaJerusalen sub="" tamano={48} /></main>
  if (fase === 'pin') return <><MarmolFondo /><Ingreso alEntrar={entrar} alDemo={() => { setDemo(true); setFase('panel') }} alSinPin={sinPin ? entrarSinPin : null} error={errorPin} ocupado={ocupado} /></>

  const mesVisto = datos?.mes ?? mes ?? hoyMes
  const negocioAbierto = abierto && datos ? datos.negocios.find((n) => n.id === abierto.negocio) : null
  const nombre = usuario?.rol === 'dueno' ? usuario.nombre.replace(/ Acero$/, '') : usuario?.nombre?.split(' ')[0]

  return (
    <>
      <MarmolFondo />
      <header className="cabecera">
        <MarcaJerusalen sub="Mis negocios" tamano={40} />
        <div className="cabecera-botones">
          {datos ? <BotonMoneda modo={moneda} alCambiar={setMoneda} variante="simple" /> : null}
          {hayVoz && datos ? (
            <button type="button" className="boton-d" onClick={escuchar} aria-pressed={hablando}>
              <Icono d={hablando ? I.parar : I.altavoz} grande /> <span className="solo-ancho">{hablando ? 'Parar' : 'Escuchar'}</span>
            </button>
          ) : null}
          <button type="button" className="boton-d boton-icono-d" onClick={() => setTema(tema === 'noche' ? 'claro' : 'noche')} aria-label={tema === 'noche' ? 'Poner pantalla clara' : 'Poner pantalla oscura'}>
            <Icono d={tema === 'noche' ? I.sol : I.luna} grande />
          </button>
          <button type="button" className="boton-d" onClick={salir}>Salir</button>
        </div>
      </header>

      <div className="avisos-vivo" aria-live="assertive">
        {avisos.map((a) => (
          <div key={a.id} className="aviso-vivo" role="status">
            <Icono d={I.campana} grande />
            <p>{a.texto}</p>
            <button type="button" onClick={() => setAvisos((l) => l.filter((x) => x.id !== a.id))} aria-label="Cerrar aviso"><Icono d={I.cerrar} /></button>
          </div>
        ))}
      </div>

      <main className="panel">
        {demo ? <p className="aviso-demo" role="note">Está mirando <strong>números de ejemplo</strong>, no los reales.</p> : null}

        <div className="saludo-fila">
          <div>
            <p className="saludo">Hola{nombre ? `, ${nombre}` : ''}</p>
            {datos ? <p className="fecha-hoy">Hoy es {fechaLarga(datos.hoy)}{enVivo ? <span className="en-vivo"> · al día</span> : null}</p> : null}
          </div>
          <div className="selector-mes" role="group" aria-label="Elegir mes">
            <button type="button" className="flecha" onClick={() => setMes(sumarMes(mesVisto, -1))} aria-label={`Ver ${formatearMes(sumarMes(mesVisto, -1))}`}>
              <Icono d={I.izq} grande />
            </button>
            <p className="mes" aria-live="polite">{formatearMes(mesVisto).replace(/^./, (c) => c.toUpperCase())}</p>
            <button type="button" className="flecha" onClick={() => setMes(sumarMes(mesVisto, 1))} disabled={mesVisto >= mesMax} aria-label={`Ver ${formatearMes(sumarMes(mesVisto, 1))}`}>
              <Icono d={I.der} grande />
            </button>
          </div>
        </div>

        {error ? <p className="error-carga" role="alert">{error}</p> : null}
        {!datos && !error ? <p className="cargando-texto" aria-busy="true">Trayendo los números…</p> : null}

        {datos ? (
          <>
            <Resultado f={datos} />

            <div className="donas">
              <section className="tarjeta-d">
                <Dona titulo="Cuánto ganó, por negocio" datos={datos.reparto.gana} formato={plata}
                  centro={{ valor: plata(datos.totales.ingresos), etiqueta: 'entró' }}
                  colores={['var(--gana)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)']}
                  alElegir={(id) => setAbierto({ negocio: id, tipo: 'ingresos' })} vacio="Este mes no entró plata todavía." />
              </section>
              <section className="tarjeta-d">
                <Dona titulo="Cuánto gastó, por negocio" datos={datos.reparto.gasta} formato={plata}
                  centro={{ valor: plata(datos.totales.gastos), etiqueta: 'salió' }}
                  colores={['var(--gasta)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)']}
                  alElegir={(id) => setAbierto({ negocio: id, tipo: 'gastos' })} vacio="Este mes no hay gastos." />
              </section>
            </div>
            <p className="ayuda-tocar">Toque un negocio para ver de dónde sale cada monto.</p>

            <Negocios f={datos} alAbrir={(negocio, tipo) => setAbierto({ negocio, tipo })} />
            <MejorPeor mp={datos.mejorPeor} />
            {!demo ? <DetalleMarmol mes={datos.mes} /> : null}
            <DolarDelDia tc={datos.tipoCambio} />
            <p className="actualizado">Números en dólares. Lo que se repite se cuenta como su parte de cada mes. Actualizado: {new Date(datos.actualizado).toLocaleString('es-BO', { dateStyle: 'long', timeStyle: 'short' })}.</p>
          </>
        ) : null}
      </main>
      <PieCerice />

      {negocioAbierto ? (
        <Desglose negocio={negocioAbierto} tipo={abierto.tipo} mes={datos.mes} mesMax={mesMax} alCambiarMes={setMes} alCambiarTipo={(tipo) => setAbierto((a) => ({ ...a, tipo }))} alCerrar={() => setAbierto(null)} />
      ) : null}
    </>
  )
}

