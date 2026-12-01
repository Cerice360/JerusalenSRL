// Textos del panel de Don Emiliano (puros, probados con Vitest). Todo en dólares, en palabras simples.
import { bsParaVoz, formatearMes, formatearNumero, sumarMes, textoEnVista, usdAVista, usdParaVoz, dineroDesdeUsd } from '@ui/formatos.js'

const nombreMes = (mes) => formatearMes(mes).split(' de ')[0]

/** Monto grande en la moneda elegida con el botón: «$ 8.471» o «Bs 80.900» (sin centavos, con signo si es negativo). */
export const plata = (n) => `${n < 0 ? '− ' : ''}${dineroDesdeUsd(Math.abs(Number(n) || 0))}`

/** Para «Escuchar»: el monto dicho en la moneda que se está viendo. */
const voz = (usd) => {
  const { valor, moneda } = usdAVista(usd)
  return moneda === 'Bs' ? bsParaVoz(valor) : usdParaVoz(valor)
}

/** «Sube 12 % frente a octubre» · «Baja 5 % frente a los mismos días de octubre» · null */
export function textoVariacion(pct, mes, { mismosDias = false } = {}) {
  if (pct == null || !Number.isFinite(pct)) return null
  const contra = `${mismosDias ? 'los mismos días de ' : ''}${nombreMes(sumarMes(mes, -1))}`
  if (Math.abs(pct) < 0.5) return { texto: `Igual que en ${contra}`, sube: null }
  return { texto: `${pct > 0 ? 'Sube' : 'Baja'} ${formatearNumero(Math.abs(pct), 0)} % frente a ${contra}`, sube: pct > 0 }
}

export const FRECUENCIA_TEXTO = {
  unico: 'Una vez',
  semanal: 'Cada semana',
  mensual: 'Cada mes',
  trimestral: 'Cada 3 meses',
  anual: 'Cada año',
}

/** Para lo que se repite con otra frecuencia: «$ 960 cada 3 meses = $ 320 por mes». */
export function textoEquivalente(item) {
  if (!item || item.frecuencia === 'unico' || item.frecuencia === 'mensual' || item.equivalenteMensual == null) return null
  const cada = { semanal: 'cada semana', trimestral: 'cada 3 meses', anual: 'cada año' }[item.frecuencia]
  return `${dineroDesdeUsd(item.montoOriginalUsd)} ${cada} = ${dineroDesdeUsd(item.equivalenteMensual)} por mes`
}

/** Lo que dice «Escuchar»: el resumen del mes en la moneda elegida. */
export function textoVoz(f) {
  const mes = nombreMes(f.mes)
  const t = f.totales
  const partes = [`En ${mes} entraron ${voz(t.ingresos)} y salieron ${voz(t.gastos)}.`]
  partes.push(t.neta >= 0 ? `Le quedan ${voz(t.neta)}.` : `Está perdiendo ${voz(Math.abs(t.neta))}.`)
  const v = textoVariacion(f.totales.variacionNetaPct, f.mes, { mismosDias: f.mesEnCurso })
  if (v) partes.push(`${v.texto}.`)
  for (const n of f.negocios) {
    if (!n.ingresos.total && !n.gastos.total) continue
    partes.push(`${n.nombre}: ganó ${voz(n.ingresos.total)} y gastó ${voz(n.gastos.total)}.`)
  }
  if (f.mejorPeor?.bien?.length) partes.push(`Lo bueno: ${textoEnVista(f.mejorPeor.bien[0])}`)
  if (f.mejorPeor?.mal?.length) partes.push(`Para mirar: ${textoEnVista(f.mejorPeor.mal[0])}`)
  return partes.join(' ')
}

/** Une los ingresos y gastos de un negocio en una sola lista para el desglose. */
export function itemsDesglose(negocio, tipo) {
  return (tipo === 'gastos' ? negocio.gastos.items : negocio.ingresos.items).slice().sort((a, b) => b.monto - a.monto)
}
