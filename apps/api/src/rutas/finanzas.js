// Finanzas de todos los negocios del dueño, tipo de cambio y avisos en vivo.
//
//  GET  /api/tipo-cambio                      los dos dólares (valor, fecha, fuente, aviso)
//  POST /api/tipo-cambio                      cargar un valor a mano
//  POST /api/tipo-cambio/actualizar           consultar las fuentes ahora
//  GET  /api/tipo-cambio/historial?tipo=      últimos valores
//  GET  /api/negocios · POST · PUT /:id       negocios (Mármol, Ganadería…)
//  GET  /api/finanzas/movimientos?mes=&negocio=&anulados=1
//  POST /api/finanzas/movimientos             registrar ingreso o gasto
//  PUT  /api/finanzas/movimientos/:id         corregir
//  POST /api/finanzas/movimientos/:id/anular  anular con motivo (nunca se borra)
//  GET  /api/finanzas/resumen?mes=            panel del dueño
//  GET  /api/finanzas/eventos                 avisos en vivo (Server-Sent Events)
import { Router } from 'express'
import {
  FRECUENCIAS, aDolares, conPorcentaje, cuentaEnMes, equivalenteMensual, esRecurrente, finDeMes, montoDelMes, r2, sumarMeses, variacion,
  calcularPlanilla,
} from '@jerusalen/reportes'
import { exigir } from '../auth.js'
import { hoy } from '../config.js'
import { leerAjuste } from '../db.js'
import { ETIQUETAS_EGRESO } from '../consultas.js'
import { AJUSTES_POR_DEFECTO } from './base.js'
import { ErrorHttp, invalido, manejar, noEncontrado, registrar, validar } from '../util.js'
import { actualizarTC, ajustesTC, estadoTC, guardarAjustesTC, guardarTC, tcPara } from '../tipoCambio.js'

// ───────────── Avisos en vivo ─────────────
const oyentes = new Set()

export function emitirEvento(evento) {
  const linea = `event: ${evento.tipo}\ndata: ${JSON.stringify(evento)}\n\n`
  for (const res of oyentes) {
    try {
      res.write(linea)
    } catch {
      oyentes.delete(res)
    }
  }
}
export const cantidadOyentes = () => oyentes.size

/** 1234.5 → «1.234,5» (formato boliviano, sin decimales si son cero) */
export function numeroBo(n) {
  const v = Math.round(Number(n) * 100) / 100
  const [ent, dec] = Math.abs(v).toFixed(2).split('.')
  return (v < 0 ? '−' : '') + ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec === '00' ? '' : `,${dec}`)
}
const usd = (n) => `USD ${numeroBo(Math.round(n))}`
const montoTexto = (m) => `${numeroBo(m.monto)} ${m.moneda}`

/** «Nain registró un gasto de 2.000 USD en Ganadería» */
export function textoAviso(accion, m, quien) {
  const nombre = (quien ?? 'Alguien').split(' ')[0]
  const que = m.tipo === 'ingreso' ? 'un ingreso' : 'un gasto'
  const rep = esRecurrente(m.frecuencia) ? ` (${FRECUENCIAS[m.frecuencia].corto})` : ''
  if (accion === 'anulado') return `${nombre} anuló ${que} de ${montoTexto(m)} en ${m.negocio}: ${m.motivo_anulacion}`
  if (accion === 'editado') return `${nombre} corrigió ${que} de ${montoTexto(m)} en ${m.negocio}`
  return `${nombre} registró ${que} de ${montoTexto(m)}${rep} en ${m.negocio}`
}

// ───────────── Consultas ─────────────
const SELECT_MOV = `SELECT f.*, n.nombre AS negocio, uc.nombre AS creado_por_nombre, ue.nombre AS editado_por_nombre, ua.nombre AS anulado_por_nombre
  FROM fin_movimientos f JOIN negocios n ON n.id = f.negocio_id
  LEFT JOIN usuarios uc ON uc.id = f.creado_por LEFT JOIN usuarios ue ON ue.id = f.editado_por LEFT JOIN usuarios ua ON ua.id = f.anulado_por`

const conEquivalente = (m) => ({
  ...m,
  recurrente: esRecurrente(m.frecuencia),
  equivalente_mensual_usd: equivalenteMensual(m.monto_usd, m.frecuencia),
})

export function leerMovimiento(db, id) {
  const m = db.prepare(`${SELECT_MOV} WHERE f.id = ?`).get(id)
  return m ? conEquivalente(m) : null
}

const REGLAS_MOV = {
  negocio_id: { tipo: 'entero', requerido: true, nombre: 'negocio' },
  tipo: { tipo: 'texto', requerido: true, opciones: ['ingreso', 'gasto'] },
  concepto: { tipo: 'texto', requerido: true, largo: 120 },
  monto: { tipo: 'numero', requerido: true, min: 0.01, max: 1e9 },
  moneda: { tipo: 'texto', requerido: true, opciones: ['USD', 'Bs'] },
  frecuencia: { tipo: 'texto', opciones: Object.keys(FRECUENCIAS), defecto: 'unico' },
  fecha: { tipo: 'fecha', requerido: true },
  fecha_fin: { tipo: 'fecha' },
  nota: { tipo: 'texto', largo: 500, defecto: '' },
}

function comprobarMov(db, d) {
  const n = db.prepare('SELECT * FROM negocios WHERE id = ?').get(d.negocio_id)
  if (!n || !n.activo) throw invalido('El negocio no existe o está desactivado.')
  if (d.fecha_fin && d.fecha_fin < d.fecha) throw invalido('La fecha «hasta» no puede ser anterior a la fecha de inicio.')
  if (d.frecuencia === 'unico') d.fecha_fin = null
}

/** Crea un movimiento: guarda el tipo de cambio del día y el monto en dólares. */
export function crearMovimiento(db, datos, usuarioId) {
  const d = validar(datos, REGLAS_MOV)
  comprobarMov(db, d)
  const { tipo: tcTipo, valor: tc } = tcPara(db, d.tipo === 'gasto' ? 'costos' : 'precios', d.fecha)
  if (d.moneda === 'Bs' && !tc) throw invalido('No hay tipo de cambio cargado. Cárgalo en Ajustes antes de registrar en bolivianos.')
  const info = db.prepare(`INSERT INTO fin_movimientos (negocio_id, tipo, concepto, monto, moneda, tc, tc_tipo, monto_usd, frecuencia, fecha, fecha_fin, nota, creado_por)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(d.negocio_id, d.tipo, d.concepto, r2(d.monto), d.moneda, tc ?? 1, tcTipo, aDolares(d.monto, d.moneda, tc), d.frecuencia, d.fecha, d.fecha_fin ?? null, d.nota, usuarioId ?? null)
  return leerMovimiento(db, info.lastInsertRowid)
}

// ───────────── Resumen del panel del dueño ─────────────

// Gastos del ERP que en la práctica se repiten todos los meses
/** 'AAAA-MM' + día → fecha, sin pasarse del fin de mes */
const cortarDia = (mes, dia) => {
  const f = `${mes}-${String(dia).padStart(2, '0')}`
  return f < finDeMes(mes) ? f : finDeMes(mes)
}
const CATEGORIAS_MENSUALES = new Set(['alquiler', 'servicios', 'planilla'])

/** Ingresos y gastos (en USD) del negocio que alimenta este ERP: ventas y egresos de Jerusalén. */
function itemsDelErp(db, mes, corte = null) {
  const desde = `${mes}-01`
  const hasta = corte ? cortarDia(mes, corte) : finDeMes(mes)
  const finMes = finDeMes(mes)
  const tcHoy = tcPara(db, 'precios').valor || 1
  const ingresos = db.prepare(`
    SELECT COALESCE(m.nombre, CASE i.tipo WHEN 'servicio' THEN 'Servicios (corte, colocación, transporte)' ELSE i.descripcion END) AS concepto,
           SUM(i.total * (1 - v.descuento_pct / 100.0) / COALESCE(v.tc, ?)) AS monto,
           SUM(i.total * (1 - v.descuento_pct / 100.0)) AS monto_bs, COUNT(DISTINCT v.id) AS n
    FROM venta_items i JOIN ventas v ON v.id = i.venta_id LEFT JOIN materiales m ON m.id = i.material_id AND i.tipo <> 'servicio'
    WHERE v.estado = 'vigente' AND v.fecha BETWEEN ? AND ?
    GROUP BY 1`).all(tcHoy, desde, hasta)
  // Los productos chicos se juntan en una sola línea para que el desglose se lea fácil
  const orden = [...ingresos].sort((a, b) => b.monto - a.monto)
  const grandes = orden.slice(0, 7)
  const resto = orden.slice(7)
  const itemsIng = grandes.map((x) => ({ concepto: `Ventas de ${x.concepto}`, monto: x.monto, montoBs: r2(x.monto_bs), detalle: `${x.n} venta${x.n === 1 ? '' : 's'}`, frecuencia: 'unico', origen: 'sistema' }))
  if (resto.length) {
    itemsIng.push({
      concepto: `Otros ${resto.length} productos`, monto: resto.reduce((s, x) => s + x.monto, 0), montoBs: r2(resto.reduce((s, x) => s + x.monto_bs, 0)),
      detalle: resto.slice(0, 4).map((x) => x.concepto).join(', ') + (resto.length > 4 ? '…' : ''), frecuencia: 'unico', origen: 'sistema',
    })
  }

  const egresos = db.prepare(`SELECT categoria, SUM(monto / COALESCE(tc, ?)) AS monto, SUM(monto) AS monto_bs, COUNT(*) AS n
    FROM egresos WHERE fecha BETWEEN ? AND ? AND (fecha <= ? OR categoria IN ('alquiler','servicios','planilla','impuestos')) GROUP BY categoria`)
    .all(tcPara(db, 'costos').valor || 1, desde, finMes, hasta)
  const itemsGas = egresos.map((e) => ({
    concepto: ETIQUETAS_EGRESO[e.categoria] ?? e.categoria, monto: e.monto, montoBs: r2(e.monto_bs),
    detalle: `${e.n} pago${e.n === 1 ? '' : 's'}`, frecuencia: CATEGORIAS_MENSUALES.has(e.categoria) ? 'mensual' : 'unico', origen: 'sistema',
  }))
  // Mes en curso sin planilla cerrada: se estiman los sueldos para no mostrar una ganancia inflada
  const fecha = hoy()
  if (mes === fecha.slice(0, 7) && !db.prepare('SELECT cerrada FROM planillas WHERE periodo = ?').get(mes)?.cerrada) {
    const p = calcularPlanilla(db.prepare('SELECT * FROM trabajadores').all(), mes, leerAjuste(db, 'planilla', AJUSTES_POR_DEFECTO.planilla))
    const bs = p.totales.total_ganado
    const tcC = tcPara(db, 'costos').valor || 1
    if (bs > 0) itemsGas.push({ concepto: 'Sueldos del mes (estimado, aún sin pagar)', monto: bs / tcC, montoBs: r2(bs), detalle: `${p.totales.trabajadores} trabajadores`, frecuencia: 'mensual', origen: 'estimado' })
  }
  return { ingresos: itemsIng, gastos: itemsGas }
}

/** Ingresos y gastos (en USD) cargados a mano para un negocio en un mes. */
function itemsManuales(movs, negocioId, mes, corte = null) {
  const salida = { ingresos: [], gastos: [] }
  for (const m of movs) {
    if (m.negocio_id !== negocioId || !cuentaEnMes(m, mes)) continue
    if (corte && !esRecurrente(m.frecuencia) && m.fecha > cortarDia(mes, corte)) continue
    const monto = montoDelMes(m, mes)
    const item = {
      id: m.id, concepto: m.concepto, monto, frecuencia: m.frecuencia, origen: 'manual',
      montoOriginal: m.monto, moneda: m.moneda, montoOriginalUsd: m.monto_usd, tc: m.tc,
      equivalenteMensual: equivalenteMensual(m.monto_usd, m.frecuencia), fecha: m.fecha, nota: m.nota, cargadoPor: m.creado_por_nombre,
    }
    salida[m.tipo === 'ingreso' ? 'ingresos' : 'gastos'].push(item)
  }
  return salida
}

function resumenMes(db, mes, negocios, movs, corte = null) {
  return negocios.map((n) => {
    const man = itemsManuales(movs, n.id, mes, corte)
    const erp = n.origen === 'erp' ? itemsDelErp(db, mes, corte) : { ingresos: [], gastos: [] }
    const ingresos = conPorcentaje([...erp.ingresos, ...man.ingresos])
    const gastos = conPorcentaje([...erp.gastos, ...man.gastos])
    const ti = r2(ingresos.reduce((s, x) => s + x.monto, 0))
    const tg = r2(gastos.reduce((s, x) => s + x.monto, 0))
    return { id: n.id, nombre: n.nombre, origen: n.origen, color: n.color, ingresos: { total: ti, items: ingresos }, gastos: { total: tg, items: gastos }, neta: r2(ti - tg) }
  })
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombreMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1]
const pctTexto = (p) => `${Math.round(Math.abs(p))} %`

/** Frases cortas de qué va mejor y qué va peor. */
export function frasesMejorPeor({ negocios, anteriores, productos, sucursales, mes, corte = null }) {
  const queMes = `${corte ? 'los mismos días de ' : ''}${nombreMes(sumarMeses(mes, -1))}`
  const bien = []
  const mal = []
  const ant = new Map(anteriores.map((x) => [x.id, x]))
  const conMovimiento = negocios.filter((n) => n.ingresos.total > 0 || n.gastos.total > 0)
  if (conMovimiento.length >= 2) {
    const orden = [...conMovimiento].sort((a, b) => b.neta - a.neta)
    const top = orden[0]
    const ult = orden[orden.length - 1]
    bien.push(`${top.nombre} es lo que más le deja este mes: ${usd(top.neta)}.`)
    if (ult.neta < 0) mal.push(`${ult.nombre} está dejando pérdida: ${usd(Math.abs(ult.neta))}.`)
    else mal.push(`${ult.nombre} es lo que menos le deja: ${usd(ult.neta)}.`)
  }
  for (const n of conMovimiento) {
    const a = ant.get(n.id)
    if (!a) continue
    const v = variacion(n.neta, a.neta)
    if (v == null || Math.abs(v) < 5) continue
    if (v > 0) bien.push(`${n.nombre} dejó ${pctTexto(v)} más que en ${queMes}.`)
    else mal.push(`${n.nombre} dejó ${pctTexto(v)} menos que en ${queMes}.`)
    // El gasto que más creció en ese negocio
    const gAnt = new Map(a.gastos.items.map((x) => [x.concepto, x.monto]))
    const subio = n.gastos.items
      .map((x) => ({ ...x, antes: gAnt.get(x.concepto) ?? 0 }))
      .filter((x) => x.antes > 0 && x.monto - x.antes > 50)
      .sort((x, y) => y.monto - y.antes - (x.monto - x.antes))[0]
    if (subio && v < 0) mal.push(`En ${n.nombre} subió «${subio.concepto}»: de ${usd(subio.antes)} a ${usd(subio.monto)}.`)
  }
  if (productos.length >= 2) {
    bien.push(`El producto que más se vendió es ${productos[0].nombre} (${usd(productos[0].monto)}).`)
    mal.push(`El que menos se vendió es ${productos[productos.length - 1].nombre} (${usd(productos[productos.length - 1].monto)}).`)
  }
  if (sucursales.length >= 2) {
    bien.push(`La sucursal que más vendió es ${sucursales[0].nombre}.`)
    mal.push(`La que menos vendió es ${sucursales[sucursales.length - 1].nombre}.`)
  }
  return { bien: bien.slice(0, 4), mal: mal.slice(0, 4) }
}

/** JSON del panel de finanzas del dueño para un mes. */
export function resumenFinanzas(db, mesPedido) {
  const fecha = hoy()
  const mes = /^\d{4}-\d{2}$/.test(String(mesPedido ?? '')) ? mesPedido : fecha.slice(0, 7)
  const mesAnt = sumarMeses(mes, -1)
  const negocios = db.prepare('SELECT * FROM negocios WHERE activo = 1 ORDER BY orden, id').all()
  const movs = db.prepare(`${SELECT_MOV} WHERE f.estado = 'vigente' AND f.fecha <= ?`).all(finDeMes(mes))
  const actual = resumenMes(db, mes, negocios, movs)
  // Si el mes no terminó, se compara con los mismos días del mes anterior (lo que se repite cada mes cuenta entero)
  const enCurso = mes === fecha.slice(0, 7)
  const corte = enCurso ? Number(fecha.slice(8, 10)) : null
  const anterior = resumenMes(db, mesAnt, negocios, movs, corte)
  const total = (lista, k) => r2(lista.reduce((s, n) => s + (k === 'neta' ? n.neta : n[k].total), 0))
  const ing = total(actual, 'ingresos')
  const gas = total(actual, 'gastos')
  const netaAnt = total(anterior, 'neta')

  // Productos y sucursales del mármol (para «qué va mejor y qué va peor»)
  const tcHoy = tcPara(db, 'precios').valor || 1
  const productos = db.prepare(`SELECT m.nombre, SUM(i.total * (1 - v.descuento_pct / 100.0) / COALESCE(v.tc, ?)) AS monto
    FROM venta_items i JOIN ventas v ON v.id = i.venta_id JOIN materiales m ON m.id = i.material_id
    WHERE v.estado = 'vigente' AND v.fecha BETWEEN ? AND ? AND m.categoria = 'plancha' GROUP BY m.id ORDER BY monto DESC`).all(tcHoy, `${mes}-01`, finDeMes(mes))
  const sucursales = db.prepare(`SELECT s.nombre, SUM(v.total / COALESCE(v.tc, ?)) AS monto FROM ventas v JOIN sucursales s ON s.id = v.sucursal_id
    WHERE v.estado = 'vigente' AND v.fecha BETWEEN ? AND ? GROUP BY s.id ORDER BY monto DESC`).all(tcHoy, `${mes}-01`, finDeMes(mes))
    .filter((s) => s.monto > 0).map((s) => ({ nombre: s.nombre.split(' — ')[0], monto: r2(s.monto) }))

  const ultimos = db.prepare(`${SELECT_MOV} ORDER BY f.id DESC LIMIT 8`).all().map(conEquivalente)

  return {
    mes,
    hoy: fecha,
    mesEnCurso: mes === fecha.slice(0, 7),
    moneda: 'USD',
    tipoCambio: estadoTC(db),
    totales: {
      ingresos: ing,
      gastos: gas,
      neta: r2(ing - gas),
      anterior: { mes: mesAnt, hastaDia: corte, ingresos: total(anterior, 'ingresos'), gastos: total(anterior, 'gastos'), neta: netaAnt },
      variacionNetaPct: variacion(r2(ing - gas), netaAnt),
    },
    negocios: actual,
    reparto: {
      gana: actual.map((n) => ({ id: n.id, nombre: n.nombre, monto: n.ingresos.total })).filter((x) => x.monto > 0),
      gasta: actual.map((n) => ({ id: n.id, nombre: n.nombre, monto: n.gastos.total })).filter((x) => x.monto > 0),
    },
    mejorPeor: frasesMejorPeor({ negocios: actual, anteriores: anterior, productos: productos.map((p) => ({ nombre: p.nombre, monto: r2(p.monto) })), sucursales, mes, corte }),
    ultimos,
    actualizado: new Date().toISOString(),
  }
}

// ───────────── Rutas ─────────────
export function rutasFinanzas(db) {
  const r = Router()

  // Tipo de cambio: lo ven todos los que entran; lo cambia administración o contabilidad
  r.get('/tipo-cambio', exigir(null), manejar((_req, res) => res.json({ ...estadoTC(db), ajustes: ajustesTC(db) })))
  r.get('/tipo-cambio/historial', exigir(null), manejar((req, res) => {
    const tipo = req.query.tipo === 'oficial' ? 'oficial' : 'paralelo'
    res.json(db.prepare('SELECT t.*, u.nombre AS usuario FROM tipos_cambio t LEFT JOIN usuarios u ON u.id = t.usuario_id WHERE t.tipo = ? ORDER BY t.fecha DESC, t.id DESC LIMIT 60').all(tipo))
  }))
  r.post('/tipo-cambio', exigir('tipoCambio', 'escribir'), manejar((req, res) => {
    const d = validar(req.body, {
      tipo: { tipo: 'texto', requerido: true, opciones: ['paralelo', 'oficial'] },
      valor: { tipo: 'numero', requerido: true, min: 1, max: 100 },
      fecha: { tipo: 'fecha', defecto: hoy() },
    })
    if (d.fecha > hoy()) throw invalido('La fecha no puede ser futura.')
    const fila = guardarTC(db, { ...d, fecha: d.fecha ?? hoy(), manual: true, fuente: 'Carga manual', usuarioId: req.usuario.id })
    registrar(db, req.usuario.id, 'tipo de cambio manual', `${d.tipo}: ${d.valor} Bs por USD (${fila.fecha})`)
    res.status(201).json(estadoTC(db))
  }))
  r.post('/tipo-cambio/actualizar', exigir('tipoCambio', 'escribir'), manejar(async (req, res) => {
    const resultado = await actualizarTC(db, { forzar: true })
    res.json({ resultado, ...estadoTC(db) })
  }))
  r.put('/tipo-cambio/ajustes', exigir('tipoCambio', 'escribir'), manejar((req, res) => {
    let a
    try {
      a = guardarAjustesTC(db, req.body)
    } catch (e) {
      throw invalido(e.message)
    }
    registrar(db, req.usuario.id, 'ajustes de tipo de cambio', `costos: ${a.costos}, precios: ${a.precios}`)
    res.json({ ...estadoTC(db), ajustes: a })
  }))

  // Negocios
  r.get('/negocios', exigir('finanzas'), manejar((_req, res) => res.json(db.prepare('SELECT * FROM negocios ORDER BY activo DESC, orden, id').all())))
  r.post('/negocios', exigir('finanzas', 'escribir'), manejar((req, res) => {
    const d = validar(req.body, { nombre: { tipo: 'texto', requerido: true, largo: 60 } })
    const orden = db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 o FROM negocios').get().o
    const info = db.prepare("INSERT INTO negocios (nombre, origen, orden) VALUES (?, 'manual', ?)").run(d.nombre, orden)
    registrar(db, req.usuario.id, 'negocio creado', d.nombre)
    res.status(201).json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(info.lastInsertRowid))
  }))
  r.put('/negocios/:id', exigir('finanzas', 'escribir'), manejar((req, res) => {
    const n = db.prepare('SELECT * FROM negocios WHERE id = ?').get(req.params.id)
    if (!n) throw noEncontrado('Negocio')
    const d = { ...n, ...validar(req.body, { nombre: { tipo: 'texto', largo: 60 }, activo: { tipo: 'bool' } }, { parcial: true }) }
    db.prepare('UPDATE negocios SET nombre = ?, activo = ? WHERE id = ?').run(d.nombre, d.activo, n.id)
    registrar(db, req.usuario.id, 'negocio editado', d.nombre)
    res.json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(n.id))
  }))

  // Movimientos
  r.get('/finanzas/movimientos', exigir('finanzas'), manejar((req, res) => {
    const cond = []
    const args = []
    if (/^\d{4}-\d{2}$/.test(String(req.query.mes ?? ''))) {
      // Los únicos de ese mes y los que se repiten y siguen vigentes en ese mes
      cond.push("((f.frecuencia = 'unico' AND substr(f.fecha, 1, 7) = ?) OR (f.frecuencia <> 'unico' AND f.fecha <= ? AND (f.fecha_fin IS NULL OR f.fecha_fin >= ?)))")
      args.push(req.query.mes, finDeMes(req.query.mes), `${req.query.mes}-01`)
    }
    if (req.query.negocio) { cond.push('f.negocio_id = ?'); args.push(Number(req.query.negocio)) }
    if (req.query.anulados !== '1') cond.push("f.estado = 'vigente'")
    res.json(db.prepare(`${SELECT_MOV} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY f.fecha DESC, f.id DESC LIMIT 500`).all(...args).map(conEquivalente))
  }))

  r.post('/finanzas/movimientos', exigir('finanzas', 'escribir'), manejar((req, res) => {
    const m = crearMovimiento(db, req.body, req.usuario.id)
    registrar(db, req.usuario.id, `${m.tipo} registrado`, `#${m.id} ${m.negocio}: ${m.concepto}, ${m.monto} ${m.moneda} (${m.frecuencia})`)
    emitirEvento({ tipo: 'movimiento', accion: 'creado', texto: textoAviso('creado', m, req.usuario.nombre), movimiento: m })
    res.status(201).json(m)
  }))

  r.put('/finanzas/movimientos/:id', exigir('finanzas', 'escribir'), manejar((req, res) => {
    const actual = leerMovimiento(db, req.params.id)
    if (!actual) throw noEncontrado('Movimiento')
    if (actual.estado === 'anulado') throw invalido('El movimiento está anulado; no se puede corregir.')
    const d = { ...actual, ...validar(req.body, REGLAS_MOV, { parcial: true }) }
    comprobarMov(db, d)
    // Se mantiene el tipo de cambio original salvo que cambie la moneda o la fecha
    let { tc, tc_tipo: tcTipo } = actual
    if (d.moneda !== actual.moneda || d.fecha !== actual.fecha) ({ tipo: tcTipo, valor: tc } = tcPara(db, d.tipo === 'gasto' ? 'costos' : 'precios', d.fecha))
    if (d.moneda === 'Bs' && !tc) throw invalido('No hay tipo de cambio cargado.')
    db.prepare(`UPDATE fin_movimientos SET negocio_id=?, tipo=?, concepto=?, monto=?, moneda=?, tc=?, tc_tipo=?, monto_usd=?, frecuencia=?, fecha=?, fecha_fin=?, nota=?,
      editado_por=?, editado_en=datetime('now') WHERE id=?`)
      .run(d.negocio_id, d.tipo, d.concepto, r2(d.monto), d.moneda, tc ?? 1, tcTipo, aDolares(d.monto, d.moneda, tc), d.frecuencia, d.fecha, d.fecha_fin ?? null, d.nota, req.usuario.id, actual.id)
    const m = leerMovimiento(db, actual.id)
    registrar(db, req.usuario.id, 'movimiento corregido', `#${m.id}: antes ${actual.concepto} ${actual.monto} ${actual.moneda} (${actual.frecuencia}); ahora ${m.concepto} ${m.monto} ${m.moneda} (${m.frecuencia})`)
    emitirEvento({ tipo: 'movimiento', accion: 'editado', texto: textoAviso('editado', m, req.usuario.nombre), movimiento: m })
    res.json(m)
  }))

  r.post('/finanzas/movimientos/:id/anular', exigir('finanzas', 'escribir'), manejar((req, res) => {
    const actual = leerMovimiento(db, req.params.id)
    if (!actual) throw noEncontrado('Movimiento')
    if (actual.estado === 'anulado') throw invalido('El movimiento ya estaba anulado.')
    const { motivo } = validar(req.body, { motivo: { tipo: 'texto', requerido: true, largo: 300 } })
    if (motivo.length < 3) throw invalido('Escribe el motivo de la anulación.')
    db.prepare("UPDATE fin_movimientos SET estado='anulado', motivo_anulacion=?, anulado_por=?, anulado_en=datetime('now') WHERE id=?").run(motivo, req.usuario.id, actual.id)
    const m = leerMovimiento(db, actual.id)
    registrar(db, req.usuario.id, 'movimiento anulado', `#${m.id} ${m.negocio}: ${m.concepto}. Motivo: ${motivo}`)
    emitirEvento({ tipo: 'movimiento', accion: 'anulado', texto: textoAviso('anulado', m, req.usuario.nombre), movimiento: m })
    res.json(m)
  }))

  // Bitácora de un movimiento (quién y cuándo)
  r.get('/finanzas/movimientos/:id/historial', exigir('finanzas'), manejar((req, res) => {
    if (!leerMovimiento(db, req.params.id)) throw noEncontrado('Movimiento')
    const id = Number(req.params.id)
    res.json(db.prepare(`SELECT b.fecha, b.accion, b.detalle, u.nombre AS usuario FROM bitacora b LEFT JOIN usuarios u ON u.id = b.usuario_id
      WHERE b.detalle LIKE ? OR b.detalle LIKE ? ORDER BY b.id`).all(`#${id} %`, `#${id}:%`))
  }))

  // Panel del dueño
  r.get('/finanzas/resumen', exigir('finanzas'), manejar((req, res) => res.json(resumenFinanzas(db, req.query.mes))))

  // Avisos en vivo: el panel del dueño se entera al instante de lo que carga Nain
  r.get('/finanzas/eventos', exigir('finanzas'), (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // que nginx no lo retenga
    })
    res.write(`retry: 5000\nevent: hola\ndata: {"tipo":"hola"}\n\n`)
    oyentes.add(res)
    const latido = setInterval(() => res.write(': latido\n\n'), 25000)
    latido.unref?.()
    req.on('close', () => {
      clearInterval(latido)
      oyentes.delete(res)
    })
  })

  r.use('/finanzas', (_req, _res, next) => next(new ErrorHttp(404, 'Ruta de finanzas no encontrada.')))
  return r
}
