// Finanzas personales del dueño (todos sus negocios): cálculos puros, sin base de datos.
import { finDeMes, r2 } from './util.js'

/** Cada cuánto se repite un movimiento y cuánto pesa en un mes. */
export const FRECUENCIAS = {
  unico: { nombre: 'Una sola vez', corto: 'único', factor: null },
  semanal: { nombre: 'Cada semana', corto: 'semanal', factor: 52 / 12 },
  mensual: { nombre: 'Cada mes', corto: 'mensual', factor: 1 },
  trimestral: { nombre: 'Cada 3 meses', corto: 'cada 3 meses', factor: 1 / 3 },
  anual: { nombre: 'Cada año', corto: 'anual', factor: 1 / 12 },
}

export const esRecurrente = (frecuencia) => frecuencia !== 'unico' && Boolean(FRECUENCIAS[frecuencia])

/** Lo que un movimiento que se repite equivale por mes. Para los únicos devuelve null. */
export function equivalenteMensual(monto, frecuencia) {
  const f = FRECUENCIAS[frecuencia]
  if (!f || f.factor == null) return null
  return r2(Number(monto) * f.factor)
}

/** Monto en dólares de un tipo de cambio (Bs por 1 USD). */
export function aDolares(monto, moneda, tc) {
  const n = Number(monto)
  if (moneda === 'USD') return r2(n)
  if (!(Number(tc) > 0)) throw new Error('Falta el tipo de cambio para convertir a dólares.')
  return r2(n / Number(tc))
}

/** ¿El movimiento cuenta en el mes 'AAAA-MM'? (anulados no cuentan nunca) */
export function cuentaEnMes(mov, mes) {
  if (mov.estado === 'anulado') return false
  const ini = `${mes}-01`
  const fin = finDeMes(mes)
  if (!esRecurrente(mov.frecuencia)) return mov.fecha >= ini && mov.fecha <= fin
  return mov.fecha <= fin && (!mov.fecha_fin || mov.fecha_fin >= ini)
}

/** Cuánto suma el movimiento (en USD) dentro del mes: el monto si es único, el equivalente mensual si se repite. */
export function montoDelMes(mov, mes) {
  if (!cuentaEnMes(mov, mes)) return 0
  return esRecurrente(mov.frecuencia) ? equivalenteMensual(mov.monto_usd, mov.frecuencia) : r2(mov.monto_usd)
}

/** Variación porcentual (null si no hay base para comparar). */
export function variacion(actual, anterior) {
  if (!Number.isFinite(anterior) || Math.abs(anterior) < 0.005) return null
  return r2(((actual - anterior) / Math.abs(anterior)) * 100)
}

/** Ordena de mayor a menor y agrega el % de cada ítem sobre el total. */
export function conPorcentaje(items) {
  const total = items.reduce((s, x) => s + x.monto, 0)
  return items
    .filter((x) => x.monto > 0.004)
    .map((x) => ({ ...x, monto: r2(x.monto), pct: total > 0 ? r2((x.monto / total) * 100) : 0 }))
    .sort((a, b) => b.monto - a.monto)
}
