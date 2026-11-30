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

/** «USD 1.234,50». Con `entero` sin decimales: «USD 1.235». */
export function formatearUSD(n, { entero = false } = {}) {
  return `USD ${formatearNumero(n, entero ? 0 : 2)}`
}

/** Monto en la moneda indicada. */
export function formatearMoneda(n, moneda = 'USD', opciones = {}) {
  return moneda === 'USD' ? formatearUSD(n, opciones) : formatearBs(n, opciones)
}

/** Tipo de cambio: «9,51 Bs por USD» */
export function formatearTC(tc) {
  return Number(tc) > 0 ? `${formatearNumero(tc, 2)} Bs por USD` : '—'
}

// ── Moneda en la que se muestran los montos del ERP ──
// La pantalla elige USD o Bs. Para pasar de Bs a USD se usa el tipo de cambio del propio documento
// (si se pasa `tc`) o, si no, el del día (el que se configuró con configurarMoneda).
const vista = { moneda: 'USD', tc: null }

export function configurarMoneda({ moneda, tc } = {}) {
  if (moneda === 'USD' || moneda === 'Bs') vista.moneda = moneda
  if (tc !== undefined) vista.tc = Number(tc) > 0 ? Number(tc) : null
}
export const monedaVista = () => vista.moneda
export const tcVista = () => vista.tc

/** Convierte un monto en Bs a la moneda de la pantalla. */
export function enMonedaVista(montoBs, tc = null) {
  const t = Number(tc) > 0 ? Number(tc) : vista.tc
  if (vista.moneda === 'USD' && t) return Number(montoBs) / t
  return Number(montoBs)
}
/** Moneda efectiva (si no hay tipo de cambio, se queda en Bs). */
const monedaEfectiva = (tc) => (vista.moneda === 'USD' && (Number(tc) > 0 || vista.tc) ? 'USD' : 'Bs')

/** Monto guardado en Bs, mostrado en la moneda elegida: «USD 1.234,50» o «Bs 8.580,00». */
export function dinero(montoBs, { tc = null, entero = false } = {}) {
  return formatearMoneda(enMonedaVista(montoBs, tc), monedaEfectiva(tc), { entero })
}

/** Versión corta para ejes de gráficos, en la moneda elegida. */
export function dineroCorto(montoBs, { tc = null } = {}) {
  const v = enMonedaVista(montoBs, tc)
  const pre = monedaEfectiva(tc) === 'USD' ? 'USD' : 'Bs'
  return formatearBsCorto(v).replace(/^Bs/, pre)
}

/** El otro valor, para mostrar debajo en chico: si se ve en USD devuelve «Bs …» y al revés. */
export function dineroOtro(montoBs, { tc = null, entero = false } = {}) {
  const t = Number(tc) > 0 ? Number(tc) : vista.tc
  if (!t) return ''
  return vista.moneda === 'USD' ? formatearBs(montoBs, { entero }) : formatearUSD(Number(montoBs) / t, { entero })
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
