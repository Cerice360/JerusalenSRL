// Datos de ejemplo para ver el panel sin conexión con el sistema (modo demo).
// Misma forma que GET /api/finanzas/resumen. Montos en dólares.
const r2 = (n) => Math.round(n * 100) / 100

function sumar(mes, n) {
  const [a, m] = mes.split('-').map(Number)
  const t = a * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
const ESTACION = [0.72, 0.68, 0.85, 0.9, 1, 1.18, 1.22, 1.05, 0.95, 1.05, 1.32, 1.35]

function conPct(items) {
  const total = items.reduce((s, x) => s + x.monto, 0)
  return items.map((x) => ({ ...x, monto: r2(x.monto), pct: total ? r2((x.monto / total) * 100) : 0 })).sort((a, b) => b.monto - a.monto)
}

function negocios(mes) {
  const f = ESTACION[Number(mes.slice(5, 7)) - 1]
  const venta = (concepto, base) => ({ concepto, monto: base * f, frecuencia: 'unico', origen: 'sistema' })
  const fijo = (concepto, monto, frecuencia = 'mensual', extra = {}) => ({ concepto, monto, frecuencia, origen: 'manual', ...extra })
  const marmol = {
    id: 1, nombre: 'Mármol (Jerusalén SRL)', origen: 'erp',
    ingresos: conPct([
      venta('Ventas de Piedra sinterizada Calacatta', 9200), venta('Ventas de Granito Negro San Gabriel', 6100), venta('Ventas de Granito Blanco Fortaleza', 4300),
      venta('Servicios (corte, colocación, transporte)', 5200), venta('Ventas de Mármol Blanco Carrara', 2100), fijo('Alquiler de un depósito del taller', 368),
    ]),
    gastos: conPct([
      venta('Compras de material', 10800), fijo('Sueldos', 10800), fijo('Alquiler', 2370), fijo('Cuota del préstamo de la cortadora puente', 1250),
      fijo('Luz, agua e internet', 560), venta('Transporte', 260),
    ]),
  }
  const vacas = mes.endsWith('-11') ? [fijo('Venta de dos vacas de descarte', 6000, 'unico', { montoOriginalUsd: 6000 })] : mes.endsWith('-10') ? [fijo('Venta de lote de 14 novillos gordos', 9100, 'unico')] : []
  const ganaderia = {
    id: 2, nombre: 'Ganadería', origen: 'manual',
    ingresos: conPct([...vacas, fijo('Leche entregada a la quesería', 1318), fijo('Alquiler de potrero a un vecino', 350)]),
    gastos: conPct([
      fijo('Cuota de las vaquillas compradas a plazo', 2000), fijo('Sueldo del capataz y dos vaqueros', 1025),
      fijo('Vacunas, vitaminas y veterinario', 320, 'trimestral', { montoOriginalUsd: 960, equivalenteMensual: 320 }),
      fijo('Sal mineral y suplemento para el ganado', 324), fijo('Combustible de la camioneta de la estancia', 152),
      fijo('Patente y registro de marca de ganado', 35, 'anual', { montoOriginalUsd: 420, equivalenteMensual: 35 }),
    ]),
  }
  return [marmol, ganaderia].map((n) => {
    const ti = r2(n.ingresos.reduce((s, x) => s + x.monto, 0))
    const tg = r2(n.gastos.reduce((s, x) => s + x.monto, 0))
    return { ...n, ingresos: { total: ti, items: n.ingresos }, gastos: { total: tg, items: n.gastos }, neta: r2(ti - tg) }
  })
}

export function resumenDemo(mes) {
  const act = negocios(mes)
  const ant = negocios(sumar(mes, -1))
  const tot = (l, k) => r2(l.reduce((s, n) => s + (k === 'neta' ? n.neta : n[k].total), 0))
  const neta = tot(act, 'neta')
  const netaAnt = tot(ant, 'neta')
  return {
    mes,
    hoy: `${mes}-25`,
    mesEnCurso: false,
    moneda: 'USD',
    demo: true,
    tipoCambio: {
      hoy: `${mes}-25`, usoCostos: 'paralelo', usoPrecios: 'paralelo',
      tipos: {
        paralelo: { tipo: 'paralelo', nombre: 'Dólar paralelo', corto: 'Paralelo', valor: 9.55, fecha: `${mes}-25`, fuente: 'Valor de ejemplo', aviso: null },
        oficial: { tipo: 'oficial', nombre: 'Dólar oficial (BCB)', corto: 'BCB', valor: 6.96, fecha: `${mes}-25`, fuente: 'Valor de ejemplo', aviso: null },
      },
    },
    totales: {
      ingresos: tot(act, 'ingresos'), gastos: tot(act, 'gastos'), neta,
      anterior: { mes: sumar(mes, -1), ingresos: tot(ant, 'ingresos'), gastos: tot(ant, 'gastos'), neta: netaAnt },
      variacionNetaPct: netaAnt ? r2(((neta - netaAnt) / Math.abs(netaAnt)) * 100) : null,
    },
    negocios: act,
    reparto: {
      gana: act.map((n) => ({ id: n.id, nombre: n.nombre, monto: n.ingresos.total })),
      gasta: act.map((n) => ({ id: n.id, nombre: n.nombre, monto: n.gastos.total })),
    },
    mejorPeor: {
      bien: ['Mármol (Jerusalén SRL) es lo que más le deja este mes.', 'El producto que más se vendió es Piedra sinterizada Calacatta.'],
      mal: ['En Ganadería la cuota de las vaquillas es el gasto más grande.', 'El que menos se vendió es Cuarzo Negro Galaxia.'],
    },
    ultimos: [],
    actualizado: new Date().toISOString(),
  }
}
