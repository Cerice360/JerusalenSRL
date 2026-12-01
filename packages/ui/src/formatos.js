// Formatos para Bolivia: coma decimal, punto de miles, fechas dd/mm/aaaa.
// Dinero en dos monedas: bolivianos (Bs) y dólares (USD). Los montos del ERP se guardan en Bs
// y cada documento guarda su tipo de cambio (Bs por 1 USD), así el histórico no cambia.

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** 1234567.891 → «1.234.567,89» */
export function formatearNumero(n, decimales = 2) {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  const fijo = Math.abs(v).toFixed(decimales)
  const [entero, dec] = fijo.split('.')
  const signo = v < 0 && Number(fijo) !== 0 ? '−' : ''
  return signo + entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (dec ? `,${dec}` : '')
}

/** «Bs 1.234,50». Con `entero` sin decimales: «Bs 1.235». */
export function formatearBs(n, { entero = false } = {}) {
  return `Bs ${formatearNumero(n, entero ? 0 : 2)}`
}

/** «$ 1.234,50». Con `entero` sin decimales: «$ 1.235». */
export function formatearUSD(n, { entero = false } = {}) {
  return `$ ${formatearNumero(n, entero ? 0 : 2)}`
}

/** Monto en la moneda indicada. */
export function formatearMoneda(n, moneda = 'USD', opciones = {}) {
  return moneda === 'USD' ? formatearUSD(n, opciones) : formatearBs(n, opciones)
}

/** Tipo de cambio: «9,51 Bs por $» */
export function formatearTC(tc) {
  return Number(tc) > 0 ? `${formatearNumero(tc, 2)} Bs por $` : '—'
}

// ── Moneda en la que se muestran los montos ──
// Un solo botón cambia toda la app en ciclo: Bs → $ oficial (BCB) → $ paralelo → Bs.
// Los montos del ERP se guardan en Bs. Para pasarlos a dólares se usa el tipo de cambio del propio
// documento si es del mismo tipo (oficial o paralelo) que el elegido; si no, el del día.
export const MODOS_MONEDA = ['Bs', 'oficial', 'paralelo']
export const NOMBRE_MODO = { Bs: 'Bs', oficial: '$ oficial', paralelo: '$ paralelo' }
const vista = { modo: 'paralelo', tcs: { oficial: null, paralelo: null }, base: 'paralelo' }
const tcOk = (t) => (Number(t) > 0 ? Number(t) : null)

/** El modo que sigue al tocar el botón. */
export const siguienteModo = (m) => MODOS_MONEDA[(MODOS_MONEDA.indexOf(m) + 1) % MODOS_MONEDA.length]
/** Acepta modos viejos guardados («USD» → paralelo). */
export const modoValido = (m) => (MODOS_MONEDA.includes(m) ? m : m === 'USD' ? 'paralelo' : 'Bs')

/**
 * - modo: 'Bs' | 'oficial' | 'paralelo' (también acepta moneda 'USD'/'Bs' por compatibilidad).
 * - tcs: { oficial, paralelo } del día. `tc` solo: el del día del tipo `base`.
 * - base: con qué dólar vienen calculados los montos que ya llegan en USD (panel del dueño).
 */
export function configurarMoneda({ modo, moneda, tc, tcs, base } = {}) {
  if (modo !== undefined) vista.modo = modoValido(modo)
  else if (moneda === 'Bs') vista.modo = 'Bs'
  else if (moneda === 'USD' && vista.modo === 'Bs') vista.modo = vista.base
  if (base === 'oficial' || base === 'paralelo') vista.base = base
  if (tcs) vista.tcs = { oficial: tcOk(tcs.oficial), paralelo: tcOk(tcs.paralelo) }
  if (tc !== undefined) vista.tcs = { ...vista.tcs, [vista.base]: tcOk(tc) }
}
export const modoVista = () => vista.modo
export const monedaVista = () => (vista.modo === 'Bs' ? 'Bs' : 'USD')
/** Tipo de cambio del día del dólar elegido (o null si se ve en Bs o no hay dato). */
export const tcVista = () => (vista.modo === 'Bs' ? null : vista.tcs[vista.modo])
export const tcDelDia = (tipo) => vista.tcs[tipo] ?? null

/** Tipo de cambio que corresponde a un monto: el del documento si es del mismo dólar, si no el del día. */
function tcPara(tc, tcTipo) {
  if (vista.modo === 'Bs') return null
  const doc = tcOk(tc)
  if (doc && (!tcTipo || tcTipo === vista.modo)) return doc
  return vista.tcs[vista.modo]
}

/** Convierte un monto en Bs a la moneda de la pantalla. */
export function enMonedaVista(montoBs, tc = null, tcTipo = null) {
  const t = tcPara(tc, tcTipo)
  return t ? Number(montoBs) / t : Number(montoBs)
}
/** Moneda efectiva (si no hay tipo de cambio, se queda en Bs). */
const monedaEfectiva = (tc, tcTipo) => (tcPara(tc, tcTipo) ? 'USD' : 'Bs')

/** Monto guardado en Bs, mostrado en la moneda elegida: «$ 1.234,50» o «Bs 8.580,00». */
export function dinero(montoBs, { tc = null, tcTipo = null, entero = false } = {}) {
  return formatearMoneda(enMonedaVista(montoBs, tc, tcTipo), monedaEfectiva(tc, tcTipo), { entero })
}

/** Versión corta para ejes de gráficos, en la moneda elegida. */
export function dineroCorto(montoBs, { tc = null, tcTipo = null } = {}) {
  const v = enMonedaVista(montoBs, tc, tcTipo)
  return formatearBsCorto(v).replace(/^Bs/, monedaEfectiva(tc, tcTipo) === 'USD' ? '$' : 'Bs')
}

/** El otro valor, para mostrar debajo en chico: si se ve en $ devuelve «Bs …»; si se ve en Bs, «$ …» (paralelo). */
export function dineroOtro(montoBs, { tc = null, tcTipo = null, entero = false } = {}) {
  if (vista.modo !== 'Bs') return tcPara(tc, tcTipo) ? formatearBs(montoBs, { entero }) : ''
  const t = tcOk(tc) ?? vista.tcs[vista.base]
  return t ? formatearUSD(Number(montoBs) / t, { entero }) : ''
}

/** Monto que ya viene en dólares (calculado con el dólar `base` del día), llevado a la moneda elegida. */
export function usdAVista(usd, base = vista.base) {
  const n = Number(usd) || 0
  if (vista.modo === base) return { valor: n, moneda: 'USD' }
  const tb = vista.tcs[base]
  if (!tb) return { valor: n, moneda: 'USD' }
  const bs = n * tb
  if (vista.modo === 'Bs') return { valor: bs, moneda: 'Bs' }
  const t = vista.tcs[vista.modo]
  return t ? { valor: bs / t, moneda: 'USD' } : { valor: n, moneda: 'USD' }
}

/** Monto en USD mostrado en la moneda elegida: «$ 104» o «Bs 1.234». */
export function dineroDesdeUsd(usd, { entero = true } = {}) {
  const { valor, moneda } = usdAVista(usd)
  return formatearMoneda(valor, moneda, { entero })
}

/** Línea chica para resúmenes del mes: «a 12,05 Bs por $, paralelo de hoy». Vacía si se ve en Bs. */
export function textoTCResumen() {
  if (vista.modo === 'Bs') {
    const t = vista.tcs[vista.base]
    return t ? `en Bs, con ${formatearNumero(t, 2)} Bs por $ (${vista.base} de hoy)` : ''
  }
  const t = vista.tcs[vista.modo]
  return t ? `a ${formatearNumero(t, 2)} Bs por $, ${vista.modo === 'oficial' ? 'oficial (BCB)' : 'paralelo'} de hoy` : ''
}

/** Versión corta para gráficos: Bs 12,3 mil · Bs 1,2 M */
export function formatearBsCorto(n) {
  const v = Number(n) || 0
  const a = Math.abs(v)
  if (a >= 1e6) return `Bs ${formatearNumero(v / 1e6, 1)} M`
  if (a >= 1e3) return `Bs ${formatearNumero(v / 1e3, a >= 1e5 ? 0 : 1)} mil`
  return `Bs ${formatearNumero(v, 0)}`
}

export function formatearPorcentaje(n, decimales = 1) {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return `${formatearNumero(n, decimales)} %`
}

/** «2026-11-25» → «25/11/2026» */
export function formatearFecha(f) {
  if (!f) return '—'
  const [a, m, d] = String(f).slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

/** «2026-11» → «noviembre de 2026» (o «nov 2026» si es corto) */
export function formatearMes(mes, { corto = false } = {}) {
  const [a, m] = String(mes).split('-').map(Number)
  return corto ? `${MESES_CORTOS[m - 1]} ${String(a).slice(2)}` : `${MESES[m - 1]} de ${a}`
}

export function sumarMes(mes, n) {
  const [a, m] = mes.split('-').map(Number)
  const t = a * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** Dólares para leer en voz alta. */
export function usdParaVoz(n) {
  const v = Math.round(Number(n) || 0)
  return `${v < 0 ? 'menos ' : ''}${Math.abs(v)} dólares`
}

/** Número para leer en voz alta: sin separadores para que el sintetizador lo diga bien. */
export function bsParaVoz(n) {
  const v = Math.round(Number(n) || 0)
  return `${v < 0 ? 'menos ' : ''}${Math.abs(v)} bolivianos`
}

/** Unidades legibles */
export function formatearUnidad(u) {
  return { m2: 'm²', ml: 'm', unidad: 'unid.', servicio: 'serv.', bolsa: 'bolsas', planchas: 'planchas', kg: 'kg' }[u] ?? u ?? ''
}

/** Cambia los «USD 1.234» que vienen escritos en textos del servidor a la moneda elegida. */
export function textoEnVista(texto) {
  return String(texto ?? '').replace(/USD (−?\d{1,3}(?:\.\d{3})*(?:,\d+)?)/g, (_, n) => dineroDesdeUsd(Number(n.replace('−', '-').replace(/\./g, '').replace(',', '.'))))
}
