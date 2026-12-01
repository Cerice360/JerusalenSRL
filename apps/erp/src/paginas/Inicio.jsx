// Hoy en el taller: cómo va el mes, la plata del dueño, lo que vence, lo último vendido y qué reponer.
import { Columnas } from '@ui/graficos.jsx'
import { dinero, dineroCorto, formatearFecha, formatearMes, formatearPorcentaje, formatearUnidad, MESES, dineroDesdeUsd, textoTCResumen } from '@ui/formatos.js'
import { Cargando, ErrorCarga, Estado, useApp, useDatos, usePuede } from '../componentes.jsx'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
function fechaLarga(f) {
  const [a, m, d] = f.split('-').map(Number)
  const dia = DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d} de ${MESES[m - 1]}`
}

function Celda({ etiqueta, valor, pie, href }) {
  const c = (
    <>
      <span className="celda-valor">{valor}</span>
      <span className="celda-etiqueta">{etiqueta}</span>
      {pie ? <span className="celda-pie">{pie}</span> : null}
    </>
  )
  return href ? <a className="celda" href={href}>{c}</a> : <div className="celda">{c}</div>
}

/** Resumen corto de la plata de todos los negocios (lo que ve Don Emiliano). */
function PlataDelDueno() {
  const { datos: f } = useDatos('/finanzas/resumen')
  if (!f) return <section className="tarjeta"><Cargando /></section>
  const t = f.totales
  return (
    <section className="tarjeta plata-dueno">
      <div className="tarjeta-cabecera"><h2>Plata de Don Emiliano · {MESES[Number(f.mes.slice(5)) - 1]}</h2><a href="#/finanzas">Movimientos</a></div>
      <div className="plata-fila">
        <div><small>Entra</small><strong className="gana">{dineroDesdeUsd(t.ingresos)}</strong></div>
        <div><small>Sale</small><strong className="gasta">{dineroDesdeUsd(t.gastos)}</strong></div>
        <div><small>Le queda</small><strong>{dineroDesdeUsd(t.neta)}</strong></div>
      </div>
      {textoTCResumen() ? <p className="suave nota-tc">{textoTCResumen()}</p> : null}
      <ul className="lista-simple">
        {f.negocios.map((n) => (
          <li key={n.id}><span>{n.nombre}</span><span className="num">{dineroDesdeUsd(n.neta)}</span></li>
        ))}
      </ul>
      {f.ultimos?.length ? (
        <>
          <p className="suave" style={{ fontSize: 12.5, margin: '10px 0 4px' }}>Último cargado</p>
          <p style={{ fontSize: 14, margin: 0 }}>
            <span className={`insignia ${f.ultimos[0].tipo === 'ingreso' ? 'insignia-ok' : 'insignia-alerta'}`}>{f.ultimos[0].tipo === 'ingreso' ? 'Ingreso' : 'Gasto'}</span>{' '}
            {f.ultimos[0].concepto} · {f.ultimos[0].negocio}
          </p>
        </>
      ) : null}
    </section>
  )
}

export default function Inicio() {
  const { usuario } = useApp()
  const puede = usePuede()
  const { datos: d, error, cargando, recargar } = useDatos('/panel')
  if (cargando && !d) return <Cargando />
  if (error) return <ErrorCarga error={error} reintentar={recargar} />
  const k = d.kpis
  const variacion = k.variacionPct == null ? '' : `${k.variacionPct >= 0 ? 'Sube' : 'Baja'} ${formatearPorcentaje(Math.abs(k.variacionPct), 0)} frente a los mismos días del mes pasado`
  return (
    <>
      <header className="inicio-cabecera">
        <div>
          <p className="suave inicio-fecha">{fechaLarga(d.fecha)}</p>
          <h1>Resumen del taller</h1>
          <p className="suave">Hola, {usuario.nombre.split(' ')[0]}. Así va {formatearMes(d.fecha.slice(0, 7)).split(' de ')[0]} hasta hoy.</p>
        </div>
        {puede('proformas', 'escribir') ? <a className="boton" href="#/proformas/nueva">Nueva proforma</a> : null}
      </header>

      <section className="tarjeta franja-resumen" aria-label="Indicadores del mes">
        <Celda etiqueta="Vendido este mes" valor={dinero(k.ventasMes, { entero: true })} pie={`${k.ventasMesN} ventas · ${variacion}`} href={puede('ventas') ? '#/ventas' : undefined} />
        <Celda etiqueta="Margen" valor={dinero(k.margenMes, { entero: true })} pie={k.ventasMes ? `${formatearPorcentaje((k.margenMes / k.ventasMes) * 100, 0)} de lo vendido` : ''} />
        <Celda etiqueta="Cobrado" valor={dinero(k.cobradoMes, { entero: true })} pie={`Falta cobrar ${dinero(k.porCobrar, { entero: true })}`} href={puede('contabilidad') ? '#/contabilidad' : undefined} />
        <Celda etiqueta="Proformas esperando respuesta" valor={k.proformasAbiertas} pie={`Por ${dinero(k.proformasAbiertasMonto, { entero: true })}`} href={puede('proformas') ? '#/proformas?estado=enviada' : undefined} />
      </section>
      <div className="avisos-taller">
        <a className={`chip-taller ${k.comprasUrgentes ? 'chip-alerta' : ''}`} href={puede('inventario') ? '#/inventario?pestana=compras' : undefined}>
          <strong>{k.comprasUrgentes}</strong> {k.comprasUrgentes === 1 ? 'material para reponer ya' : 'materiales para reponer ya'}
        </a>
        <a className="chip-taller" href={puede('planchas') ? '#/planchas' : undefined}><strong>{k.planchasEnCorte}</strong> planchas en la mesa de corte</a>
      </div>

      <div className="inicio-medio seccion">
        <section className="tarjeta">
          <h2>Lo vendido mes a mes</h2>
          <Columnas titulo="Ventas por mes" datos={d.porMes.map((m) => ({ etiqueta: formatearMes(m.mes, { corto: true }), detalle: formatearMes(m.mes), valor: m.total }))} formato={(v) => dinero(v, { entero: true })} formatoEje={dineroCorto} resaltar={d.porMes.length - 1} />
        </section>
        {puede('finanzas') ? <PlataDelDueno /> : null}
      </div>

      <div className="rejilla seccion" style={{ '--min': '320px' }}>
        <section className="tarjeta">
          <div className="tarjeta-cabecera"><h2>Proformas que vencen pronto</h2>{puede('proformas') ? <a href="#/proformas">Todas</a> : null}</div>
          <ul className="lista-simple">
            {d.porVencer.length === 0 ? <li className="suave">No hay proformas abiertas.</li> : d.porVencer.map((p) => (
              <li key={p.id}>
                <a href={`#/proformas/${p.id}`}>{p.cliente}<br /><small className="suave">{p.codigo} · {p.vendedor} · hasta el {formatearFecha(p.vence)}</small></a>
                <span className="num">{dinero(p.total, { entero: true, tc: p.tc, tcTipo: p.tc_tipo })}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="tarjeta">
          <div className="tarjeta-cabecera"><h2>Lo último vendido</h2>{puede('ventas') ? <a href="#/ventas">Todas</a> : null}</div>
          <ul className="lista-simple">
            {d.ultimas.map((v) => (
              <li key={v.id}>
                <a href={`#/ventas/${v.id}`}>{v.cliente}<br /><small className="suave">{v.codigo} · {formatearFecha(v.fecha)} · {v.vendedor}</small></a>
                <span className="num">{dinero(v.total, { entero: true, tc: v.tc, tcTipo: v.tc_tipo })}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="tarjeta">
          <div className="tarjeta-cabecera"><h2>Reponer stock</h2>{puede('inventario') ? <a href="#/inventario?pestana=compras">Lista de compras</a> : null}</div>
          <ul className="lista-simple">
            {d.compras.length === 0 ? <li className="suave">Nada urgente.</li> : d.compras.map((c) => (
              <li key={c.material_id}>
                <span>{c.nombre}<br /><small className="suave"><Estado valor={c.urgencia} /> {c.sucursal}</small></span>
                <span className="num">{c.sugerido} {formatearUnidad(c.unidad)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
