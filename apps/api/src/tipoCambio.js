// Tipo de cambio del dólar: paralelo (mercado) y oficial del Banco Central de Bolivia (BCB).
//
// - Las fuentes son URLs configurables (variables TC_PARALELO_URL y TC_BCB_URL, o en Ajustes).
// - Se consulta como máximo una vez por hora (caché). Si la fuente falla, se usa el último valor
//   guardado y se avisa. También se puede cargar el valor a mano.
// - Cada valor queda en la tabla tipos_cambio con su fecha y su fuente (el histórico no se pisa).
//
// Para conectar una página nueva, normalmente basta con poner la URL. Si la respuesta es un JSON
// con otra forma, se indica el campo (TC_PARALELO_CAMPO, p. ej. «data.venta»). Si es otra cosa,
// se cambia solo la función extraerValor de este archivo.
import { guardarAjuste, leerAjuste } from './db.js'
import { hoy } from './config.js'
import { completarSinTC } from './migraciones.js'

export const TIPOS_TC = {
  paralelo: { nombre: 'Dólar paralelo', corto: 'Paralelo', env: 'TC_PARALELO', ajuste: 'paralelo' },
  oficial: { nombre: 'Dólar oficial (BCB)', corto: 'BCB', env: 'TC_BCB', ajuste: 'bcb' },
}

export const AJUSTES_TC = {
  costos: 'paralelo', // qué dólar se usa para costos de compra
  precios: 'paralelo', // qué dólar se usa para precios de venta y proformas
  paraleloUrl: '',
  paraleloCampo: '',
  bcbUrl: '',
  bcbCampo: '',
}

const MINUTOS_CACHE = Number(process.env.TC_ACTUALIZAR_MIN || 60)
const CLAVES_PROBABLES = ['venta', 'sell', 'valor', 'value', 'precio', 'price', 'rate', 'promedio', 'average', 'compra', 'buy']
const enRango = (n) => Number.isFinite(n) && n >= 1 && n <= 100

const aNumero = (v) => {
  if (typeof v === 'number') return v
  if (typeof v !== 'string') return NaN
  const t = v.trim().replace(/\s/g, '')
  // «9,85» o «1.234,56» (formato boliviano) o «9.85»
  if (/^\d{1,3}(\.\d{3})*,\d+$/.test(t) || /^\d+,\d+$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  return Number(t)
}

function buscarEnObjeto(obj, profundidad = 0) {
  if (obj == null || profundidad > 5) return NaN
  if (Array.isArray(obj)) {
    for (const x of obj) {
      const n = buscarEnObjeto(x, profundidad + 1)
      if (enRango(n)) return n
    }
    return NaN
  }
  if (typeof obj === 'object') {
    for (const k of CLAVES_PROBABLES) {
      const clave = Object.keys(obj).find((x) => x.toLowerCase() === k)
      if (clave) {
        const n = aNumero(obj[clave])
        if (enRango(n)) return n
        const m = buscarEnObjeto(obj[clave], profundidad + 1)
        if (enRango(m)) return m
      }
    }
    for (const v of Object.values(obj)) {
      if (typeof v === 'object') {
        const n = buscarEnObjeto(v, profundidad + 1)
        if (enRango(n)) return n
      }
    }
  }
  return NaN
}

/**
 * Saca el valor (Bs por 1 USD) de la respuesta de una fuente.
 * - Con `campo` («data.venta», «0.compra»): se lee ese campo del JSON.
 * - Sin campo: busca claves típicas (venta, sell, valor…) en el JSON, o el primer número razonable en el texto.
 */
export function extraerValor(texto, campo = '') {
  let json = null
  try {
    json = JSON.parse(texto)
  } catch {
    /* no es JSON */
  }
  if (campo) {
    if (json == null) throw new Error('La respuesta no es JSON y se indicó un campo.')
    const v = String(campo).split('.').reduce((o, k) => (o == null ? undefined : o[k]), json)
    const n = aNumero(v)
    if (!enRango(n)) throw new Error(`El campo «${campo}» no tiene un valor válido.`)
    return n
  }
  if (json != null) {
    const n = typeof json === 'number' ? json : buscarEnObjeto(json)
    if (enRango(n)) return n
    throw new Error('No se encontró el valor en la respuesta JSON.')
  }
  const numeros = String(texto).replace(/<[^>]+>/g, ' ').match(/\d+(?:[.,]\d+)?/g) ?? []
  for (const x of numeros) {
    const n = aNumero(x)
    if (n >= 4 && n <= 40) return n
  }
  throw new Error('No se encontró un valor en la respuesta.')
}

export function ajustesTC(db) {
  return leerAjuste(db, 'tipoCambio', AJUSTES_TC)
}

/** URL y campo efectivos de una fuente: lo de Ajustes manda; si está vacío, la variable de entorno. */
export function fuenteTC(db, tipo) {
  const a = ajustesTC(db)
  const { env, ajuste } = TIPOS_TC[tipo]
  return {
    url: a[`${ajuste}Url`] || process.env[`${env}_URL`] || '',
    campo: a[`${ajuste}Campo`] || process.env[`${env}_CAMPO`] || '',
  }
}

/** Último valor guardado de un tipo (opcionalmente hasta una fecha). */
export function ultimoTC(db, tipo, hasta = null) {
  return db.prepare(`SELECT * FROM tipos_cambio WHERE tipo = ? ${hasta ? 'AND fecha <= ?' : ''} ORDER BY fecha DESC, id DESC LIMIT 1`).get(...(hasta ? [tipo, hasta] : [tipo])) ?? null
}

/** Valor (número) vigente para un uso ('costos' | 'precios') en una fecha. */
export function tcPara(db, uso = 'precios', fecha = hoy()) {
  const tipo = ajustesTC(db)[uso] === 'oficial' ? 'oficial' : 'paralelo'
  const fila = ultimoTC(db, tipo, fecha) ?? ultimoTC(db, tipo)
  return { tipo, valor: fila?.valor ?? null }
}

// Estado de la última consulta a cada fuente (en memoria: se reinicia con el servidor)
const estadoConsulta = { paralelo: null, oficial: null }

export function guardarTC(db, { tipo, valor, fecha = hoy(), fuente = '', manual = false, usuarioId = null }) {
  if (!TIPOS_TC[tipo]) throw new Error('Tipo de cambio desconocido.')
  const v = Math.round(Number(valor) * 10000) / 10000
  if (!enRango(v)) throw new Error('El valor del dólar no es válido.')
  const info = db.prepare('INSERT INTO tipos_cambio (tipo, valor, fecha, fuente, manual, usuario_id) VALUES (?,?,?,?,?,?)').run(tipo, v, fecha, fuente, manual ? 1 : 0, usuarioId)
  completarSinTC(db)
  return db.prepare('SELECT * FROM tipos_cambio WHERE id = ?').get(info.lastInsertRowid)
}

/**
 * Consulta las fuentes configuradas. Respeta la caché (MINUTOS_CACHE) salvo con `forzar`.
 * `pedir` se puede reemplazar en las pruebas. Nunca lanza: si falla, deja el aviso en el estado.
 */
export async function actualizarTC(db, { forzar = false, pedir = fetch, tipos = Object.keys(TIPOS_TC) } = {}) {
  const resultado = {}
  for (const tipo of tipos) {
    const { url, campo } = fuenteTC(db, tipo)
    if (!url) {
      resultado[tipo] = { ok: false, omitido: true, motivo: 'Sin fuente configurada' }
      continue
    }
    const previo = estadoConsulta[tipo]
    if (!forzar && previo?.ok && Date.now() - previo.en < MINUTOS_CACHE * 60000) {
      resultado[tipo] = { ok: true, cache: true }
      continue
    }
    try {
      if (!/^https?:\/\//i.test(url)) throw new Error('La URL debe empezar con http:// o https://')
      const control = new AbortController()
      const espera = setTimeout(() => control.abort(), 8000)
      let texto
      try {
        const r = await pedir(url, { signal: control.signal, headers: { Accept: 'application/json, text/plain, */*' } })
        if (!r.ok) throw new Error(`La fuente respondió ${r.status}`)
        texto = await r.text()
      } finally {
        clearTimeout(espera)
      }
      const valor = extraerValor(texto, campo)
      const anterior = ultimoTC(db, tipo)
      // Si el valor del día no cambió, no se repite la fila
      if (!(anterior && anterior.fecha === hoy() && anterior.valor === valor && !anterior.manual)) {
        guardarTC(db, { tipo, valor, fuente: new URL(url).hostname })
      }
      estadoConsulta[tipo] = { ok: true, en: Date.now() }
      resultado[tipo] = { ok: true, valor }
    } catch (e) {
      const motivo = e.name === 'AbortError' ? 'La fuente tardó demasiado' : e.message
      estadoConsulta[tipo] = { ok: false, en: Date.now(), motivo }
      resultado[tipo] = { ok: false, motivo }
    }
  }
  return resultado
}

/** Lo que muestran el ERP y el panel: los dos dólares con valor, fecha, fuente y aviso. */
export function estadoTC(db) {
  const a = ajustesTC(db)
  const fecha = hoy()
  const tipos = {}
  for (const [tipo, info] of Object.entries(TIPOS_TC)) {
    const ultimo = ultimoTC(db, tipo)
    const { url } = fuenteTC(db, tipo)
    const consulta = estadoConsulta[tipo]
    let aviso = null
    if (!ultimo) aviso = 'Todavía no hay un valor cargado. Cárgalo a mano en Ajustes.'
    else if (consulta && !consulta.ok) aviso = `No se pudo actualizar (${consulta.motivo}). Se usa el último valor guardado, del ${ultimo.fecha.split('-').reverse().join('/')}.`
    else if (ultimo.fecha < fecha) aviso = `Valor del ${ultimo.fecha.split('-').reverse().join('/')}. ${url ? 'Se actualizará en la próxima consulta.' : 'Sin fuente automática: actualízalo a mano.'}`
    tipos[tipo] = {
      tipo,
      nombre: info.nombre,
      corto: info.corto,
      valor: ultimo?.valor ?? null,
      fecha: ultimo?.fecha ?? null,
      fuente: ultimo ? (ultimo.manual ? 'Carga manual' : ultimo.fuente || 'Sin dato') : null,
      manual: Boolean(ultimo?.manual),
      automatico: Boolean(url),
      aviso,
    }
  }
  return { hoy: fecha, usoCostos: a.costos, usoPrecios: a.precios, tipos }
}

/** Arranca la actualización periódica (cada hora). Devuelve una función para detenerla. */
export function programarTC(db) {
  const correr = () => actualizarTC(db).catch(() => {})
  correr()
  const t = setInterval(correr, MINUTOS_CACHE * 60000)
  t.unref?.()
  return () => clearInterval(t)
}

/** true si la URL apunta a un servidor público (no a la red interna del servidor). */
export function esHostPublico(url) {
  let h
  try { h = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '') } catch { return false }
  if (!h.includes('.') || h === 'localhost' || /\.(local|internal|localhost)$/.test(h)) return false
  if (h.includes(':')) return false
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (m) {
    const [a, b] = [+m[1], +m[2]]
    if (a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false
  }
  return true
}

/** Guarda los ajustes de tipo de cambio validados. */
export function guardarAjustesTC(db, datos) {
  const actual = ajustesTC(db)
  const limpio = { ...actual }
  for (const uso of ['costos', 'precios']) if (['paralelo', 'oficial'].includes(datos?.[uso])) limpio[uso] = datos[uso]
  for (const k of ['paraleloUrl', 'bcbUrl']) {
    if (datos?.[k] === undefined) continue
    const v = String(datos[k] ?? '').trim()
    if (v && !/^https?:\/\/[^\s]+$/i.test(v)) throw new Error('La dirección de la fuente debe empezar con http:// o https://')
    if (v !== (actual[k] ?? '') && process.env.DEMO_SIN_LOGIN === '1') throw new Error('En la demo no se puede cambiar la fuente del dólar')
    if (v && !esHostPublico(v)) throw new Error('La fuente debe ser una dirección pública de internet')
    limpio[k] = v.slice(0, 500)
  }
  for (const k of ['paraleloCampo', 'bcbCampo']) if (datos?.[k] !== undefined) limpio[k] = String(datos[k] ?? '').trim().slice(0, 100)
  guardarAjuste(db, 'tipoCambio', limpio)
  // Si cambió la fuente, la próxima consulta no usa la caché
  estadoConsulta.paralelo = null
  estadoConsulta.oficial = null
  return limpio
}

export function reiniciarEstadoTC() {
  estadoConsulta.paralelo = null
  estadoConsulta.oficial = null
}
