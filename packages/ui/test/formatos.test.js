import { describe, expect, it } from 'vitest'
import { bsParaVoz, formatearBs, formatearBsCorto, formatearFecha, formatearMes, formatearNumero, formatearPorcentaje, sumarMes } from '../src/formatos.js'

describe('formatos bolivianos', () => {
  it('números y Bs', () => {
    expect(formatearNumero(1234567.891)).toBe('1.234.567,89')
    expect(formatearNumero(-5, 0)).toBe('−5')
    expect(formatearNumero(NaN)).toBe('—')
    expect(formatearBs(54000)).toBe('Bs 54.000,00')
    expect(formatearBs(1234.5, { entero: true })).toBe('Bs 1.235')
    expect(formatearBsCorto(345600)).toBe('Bs 346 mil')
    expect(formatearBsCorto(12345)).toBe('Bs 12,3 mil')
    expect(formatearBsCorto(1250000)).toBe('Bs 1,3 M')
    expect(formatearPorcentaje(48.25)).toBe('48,3 %')
  })
  it('fechas y meses', () => {
    expect(formatearFecha('2026-11-25')).toBe('25/11/2026')
    expect(formatearMes('2026-11')).toBe('noviembre de 2026')
    expect(formatearMes('2026-01', { corto: true })).toBe('ene 26')
    expect(sumarMes('2026-01', -1)).toBe('2025-12')
  })
  it('texto para la voz sin separadores', () => {
    expect(bsParaVoz(12345.6)).toBe('12346 bolivianos')
    expect(bsParaVoz(-200)).toBe('menos 200 bolivianos')
  })
})

describe('dinero en Bs, $ oficial y $ paralelo (un solo botón)', () => {
  it('formatos de dólar y tipo de cambio con símbolo $', async () => {
    const f = await import('../src/formatos.js')
    expect(f.formatearUSD(2000)).toBe('$ 2.000,00')
    expect(f.formatearUSD(1234.5, { entero: true })).toBe('$ 1.235')
    expect(f.formatearTC(9.5)).toBe('9,50 Bs por $')
    expect(f.usdParaVoz(6000)).toBe('6000 dólares')
  })
  it('el botón da la vuelta: Bs → oficial → paralelo → Bs (y acepta el «USD» viejo)', async () => {
    const f = await import('../src/formatos.js')
    expect(f.siguienteModo('Bs')).toBe('oficial')
    expect(f.siguienteModo('oficial')).toBe('paralelo')
    expect(f.siguienteModo('paralelo')).toBe('Bs')
    expect(f.modoValido('USD')).toBe('paralelo')
    expect(f.modoValido('cualquiera')).toBe('Bs')
  })
  it('convierte bien en los 3 estados y el símbolo siempre dice qué moneda es', async () => {
    const f = await import('../src/formatos.js')
    f.configurarMoneda({ tcs: { oficial: 6.96, paralelo: 10 }, base: 'paralelo' })
    f.configurarMoneda({ modo: 'Bs' })
    expect(f.dinero(1000)).toBe('Bs 1.000,00')
    expect(f.dineroDesdeUsd(100)).toBe('Bs 1.000')
    expect(f.dineroOtro(1000)).toBe('$ 100,00')
    f.configurarMoneda({ modo: 'oficial' })
    expect(f.dinero(696)).toBe('$ 100,00')
    expect(f.dineroDesdeUsd(100)).toBe('$ 144') // 100 $ paralelo = 1.000 Bs = 143,68 $ oficial
    expect(f.dineroCorto(69600)).toBe('$ 10,0 mil')
    f.configurarMoneda({ modo: 'paralelo' })
    expect(f.dinero(1000)).toBe('$ 100,00')
    expect(f.dineroDesdeUsd(100)).toBe('$ 100')
    expect(f.dineroOtro(1000)).toBe('Bs 1.000,00')
  })
  it('el histórico usa el tipo de cambio guardado en su documento si es del mismo dólar', async () => {
    const f = await import('../src/formatos.js')
    f.configurarMoneda({ tcs: { oficial: 6.96, paralelo: 10 }, base: 'paralelo', modo: 'paralelo' })
    expect(f.dinero(960, { tc: 9.6, tcTipo: 'paralelo' })).toBe('$ 100,00')
    expect(f.dinero(960, { tc: 9.6 })).toBe('$ 100,00') // documento viejo sin tipo: se respeta su TC
    f.configurarMoneda({ modo: 'oficial' })
    expect(f.dinero(696, { tc: 9.6, tcTipo: 'paralelo' })).toBe('$ 100,00') // otro dólar: usa el oficial del día
    f.configurarMoneda({ modo: 'Bs' })
    expect(f.dinero(960, { tc: 9.6, tcTipo: 'paralelo' })).toBe('Bs 960,00')
  })
  it('resúmenes del mes: línea chica con el dólar del día', async () => {
    const f = await import('../src/formatos.js')
    f.configurarMoneda({ tcs: { oficial: 6.96, paralelo: 12.05 }, base: 'paralelo', modo: 'paralelo' })
    expect(f.textoTCResumen()).toBe('a 12,05 Bs por $, paralelo de hoy')
    f.configurarMoneda({ modo: 'oficial' })
    expect(f.textoTCResumen()).toBe('a 6,96 Bs por $, oficial (BCB) de hoy')
    f.configurarMoneda({ modo: 'Bs' })
    expect(f.textoTCResumen()).toMatch(/^en Bs, con 12,05 Bs por \$/)
  })
  it('sin tipo de cambio no inventa dólares', async () => {
    const f = await import('../src/formatos.js')
    f.configurarMoneda({ tcs: { oficial: null, paralelo: null }, modo: 'oficial' })
    expect(f.dinero(1000)).toBe('Bs 1.000,00')
  })
  it('los textos del servidor («USD 1.234») pasan a la moneda elegida', async () => {
    const f = await import('../src/formatos.js')
    f.configurarMoneda({ tcs: { oficial: 6.96, paralelo: 10 }, base: 'paralelo', modo: 'Bs' })
    expect(f.textoEnVista('Ganadería es lo que más le deja: USD 1.234.')).toBe('Ganadería es lo que más le deja: Bs 12.340.')
    f.configurarMoneda({ modo: 'paralelo' })
    expect(f.textoEnVista('de USD 500 a USD 2.000')).toBe('de $ 500 a $ 2.000')
  })
})
