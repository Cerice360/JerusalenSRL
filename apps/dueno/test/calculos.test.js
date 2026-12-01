import { describe, expect, it } from 'vitest'
import { configurarMoneda } from '@ui/formatos.js'
import { itemsDesglose, plata, textoEquivalente, textoVariacion, textoVoz } from '../src/calculos.js'
import { resumenDemo } from '../src/datosDemo.js'

describe('panel de Don Emiliano', () => {
  it('montos sin centavos en la moneda del botón (Bs, $ oficial, $ paralelo)', () => {
    configurarMoneda({ tcs: { oficial: 6.96, paralelo: 10 }, base: 'paralelo', modo: 'paralelo' })
    expect(plata(8471.26)).toBe('$ 8.471')
    expect(plata(-350)).toBe('− $ 350')
    configurarMoneda({ modo: 'Bs' })
    expect(plata(-350)).toBe('− Bs 3.500')
    configurarMoneda({ modo: 'oficial' })
    expect(plata(696)).toBe('$ 1.000')
    configurarMoneda({ modo: 'paralelo' })
  })
  it('variación contra el mes anterior en palabras', () => {
    expect(textoVariacion(12.4, '2026-11')).toEqual({ texto: 'Sube 12 % frente a octubre', sube: true })
    expect(textoVariacion(-5, '2026-01', { mismosDias: true })).toEqual({ texto: 'Baja 5 % frente a los mismos días de diciembre', sube: false })
    expect(textoVariacion(null, '2026-11')).toBeNull()
  })
  it('equivalente mensual de lo que se repite con otra frecuencia', () => {
    expect(textoEquivalente({ frecuencia: 'trimestral', montoOriginalUsd: 960, equivalenteMensual: 320 })).toBe('$ 960 cada 3 meses = $ 320 por mes')
    expect(textoEquivalente({ frecuencia: 'mensual', montoOriginalUsd: 2000, equivalenteMensual: 2000 })).toBeNull()
    expect(textoEquivalente({ frecuencia: 'unico', montoOriginalUsd: 6000 })).toBeNull()
  })
  it('los datos de ejemplo respetan el contrato de /api/finanzas/resumen y arman la voz', () => {
    const d = resumenDemo('2026-11')
    for (const k of ['mes', 'totales', 'negocios', 'reparto', 'mejorPeor', 'tipoCambio']) expect(d).toHaveProperty(k)
    expect(d.totales.neta).toBeCloseTo(d.totales.ingresos - d.totales.gastos, 1)
    expect(d.negocios.map((n) => n.nombre)).toEqual(['Mármol (Jerusalén SRL)', 'Ganadería'])
    const g = itemsDesglose(d.negocios[1], 'gastos')
    expect(g[0].monto).toBeGreaterThanOrEqual(g[g.length - 1].monto)
    expect(Math.round(g.reduce((s, x) => s + x.pct, 0))).toBe(100)
    expect(textoVoz(d)).toMatch(/^En noviembre entraron \d+ dólares y salieron \d+ dólares\./)
    configurarMoneda({ modo: 'Bs' })
    expect(textoVoz(d)).toMatch(/^En noviembre entraron \d+ bolivianos/)
    configurarMoneda({ modo: 'paralelo' })
  })
})
