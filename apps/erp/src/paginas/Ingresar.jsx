// Pantalla de ingreso: correo y contraseña, y (solo en la demo) botones para entrar sin clave.
import { useEffect, useState } from 'react'
import { MarcaJerusalen, PieCerice } from '@ui/marca.jsx'
import { api } from '../api.js'
import { Campo } from '../componentes.jsx'

const USUARIOS_DEMO = [
  ['nain@jerusalen.demo', 'Administración'],
  ['carla@jerusalen.demo', 'Ventas'],
  ['marcelo@jerusalen.demo', 'Taller'],
  ['patricia@jerusalen.demo', 'Contabilidad'],
  ['fernanda@jerusalen.demo', 'Personal'],
]

export default function Ingresar({ alIngresar }) {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [rolesDemo, setRolesDemo] = useState([])
  useEffect(() => {
    // Solo existe si el servidor tiene DEMO_SIN_LOGIN=1; si no, 404 y no se muestra nada.
    api.get('/demo/roles').then((r) => setRolesDemo(r?.roles ?? [])).catch(() => setRolesDemo([]))
  }, [])
  const entrarDemo = async (rol) => {
    setOcupado(true)
    setError('')
    try {
      const r = await api.post('/demo/entrar', { rol })
      // El dueño tiene su propio panel
      if (rol === 'dueno') {
        location.href = '/dueno/'
        return
      }
      location.hash = '#/'
      alIngresar(r.usuario)
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }
  const enviar = async (e) => {
    e.preventDefault()
    setOcupado(true)
    setError('')
    try {
      const r = await api.post('/auth/ingresar', { email: email.trim(), clave })
      alIngresar(r.usuario)
    } catch (err) {
      setError(err.message)
    } finally {
      setOcupado(false)
    }
  }
  return (
    <main className="ingreso-erp">
      <div className={`tarjeta ingreso-caja ${rolesDemo.length ? '' : 'sin-demo'}`} style={rolesDemo.length ? undefined : { gridTemplateColumns: '1fr', width: 'min(440px, 100%)' }}>
        <form className="ingreso-form" onSubmit={enviar}>
          <MarcaJerusalen />
          <div>
            <h1>Entrar al sistema</h1>
            <p className="suave">Ventas, taller, stock y cuentas en un solo lugar.</p>
          </div>
          <Campo etiqueta="Correo" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Campo etiqueta="Contraseña" type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required />
          {error ? <p className="aviso aviso-error" role="alert">{error}</p> : null}
          <button type="submit" className="boton boton-primario" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
          <p className="suave" style={{ fontSize: 13, margin: 0 }}>Don Emiliano entra con su PIN en <a href="/dueno/">su panel</a>.</p>
        </form>
        {rolesDemo.length ? (
          <section className="ingreso-demo" aria-label="Probar la demo sin clave">
            <h2>Probar la demo sin clave</h2>
            <p className="suave" style={{ fontSize: 13, margin: 0 }}>Elige con quién entrar. Los datos son de ejemplo y se pueden reiniciar.</p>
            <div className="rejilla-demo">
              {rolesDemo.map((x) => (
                <button key={x.rol} type="button" className={`boton-demo ${x.rol === 'dueno' || x.rol === 'administrador' ? 'destacado' : ''}`} disabled={ocupado} onClick={() => entrarDemo(x.rol)}>
                  Entrar como {x.etiqueta}
                  {x.detalle ? <small>{x.detalle}</small> : null}
                </button>
              ))}
            </div>
            <details className="usuarios-demo">
              <summary>Correos de la demo</summary>
              <p>La clave de la demo la entrega CERICE 360.</p>
              <ul>
                {USUARIOS_DEMO.map(([c, r]) => (
                  <li key={c}><button type="button" onClick={() => setEmail(c)}>{c}</button> — {r}</li>
                ))}
              </ul>
            </details>
          </section>
        ) : null}
      </div>
      <PieCerice />
    </main>
  )
}
