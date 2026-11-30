// Finanzas del dueño, tipo de cambio y avisos en vivo (base en memoria con la demo).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

process.env.FECHA_HOY = '2026-11-25'
process.env.SERVIR_ESTATICOS = '0'
process.env.DEMO_SIN_LOGIN = '0'
process.env.TC_PARALELO_URL = ''
process.env.TC_BCB_URL = ''
const { abrirBD } = await import('../src/db.js')
const { sembrar } = await import('../src/semilla.js')
const { crearApp } = await import('../src/app.js')
const { reiniciarIntentos } = await import('../src/auth.js')
const tcMod = await import('../src/tipoCambio.js')
const { equivalenteMensual, montoDelMes, cuentaEnMes, aDolares } = await import('@jerusalen/reportes')

let servidor
let base
let db

function cliente() {
  let cookie = ''
  const llamar = async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, {
      method: metodo,
      headers: { ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    })
    const sc = r.headers.get('set-cookie')
    if (sc) cookie = sc.split(';')[0]
    return { estado: r.status, datos: await r.json().catch(() => null) }
  }
  return { get: (r) => llamar('GET', r), post: (r, c = {}) => llamar('POST', r, c), put: (r, c = {}) => llamar('PUT', r, c), cookie: () => cookie }
}
const nain = async () => {
  const c = cliente()
  expect((await c.post('/api/auth/ingresar', { email: 'nain@jerusalen.demo', clave: 'jerusalen2026' })).estado).toBe(200)
  return c
}
const dueno = async () => {
  const c = cliente()
  expect((await c.post('/api/auth/pin', { pin: '2580' })).estado).toBe(200)
  return c
}

beforeAll(async () => {
  db = abrirBD(':memory:')
  sembrar(db, { costoHash: 4 })
  reiniciarIntentos()
  servidor = crearApp(db, { estaticos: false }).listen(0)
  await new Promise((ok) => servidor.once('listening', ok))
  base = `http://127.0.0.1:${servidor.address().port}`
})
afterAll(() => servidor?.close())

describe('equivalente mensual', () => {
  it('convierte lo que se repite a su parte de cada mes', () => {
    expect(equivalenteMensual(960, 'trimestral')).toBe(320)
    expect(equivalenteMensual(420, 'anual')).toBe(35)
    expect(equivalenteMensual(100, 'semanal')).toBeCloseTo(433.33, 2)
    expect(equivalenteMensual(2000, 'mensual')).toBe(2000)
    expect(equivalenteMensual(6000, 'unico')).toBeNull()
  })
  it('cuenta cada movimiento en los meses que corresponde', () => {
    const cuota = { frecuencia: 'mensual', fecha: '2026-03-05', fecha_fin: '2026-08-31', monto_usd: 2000, estado: 'vigente' }
    expect(cuentaEnMes(cuota, '2026-02')).toBe(false)
    expect(montoDelMes(cuota, '2026-03')).toBe(2000)
    expect(montoDelMes(cuota, '2026-09')).toBe(0)
    const vacuna = { frecuencia: 'trimestral', fecha: '2026-01-15', monto_usd: 960, estado: 'vigente' }
    expect(montoDelMes(vacuna, '2026-11')).toBe(320)
    expect(montoDelMes({ frecuencia: 'unico', fecha: '2026-11-12', monto_usd: 6000, estado: 'vigente' }, '2026-11')).toBe(6000)
    expect(montoDelMes({ frecuencia: 'unico', fecha: '2026-11-12', monto_usd: 6000, estado: 'anulado' }, '2026-11')).toBe(0)
    expect(aDolares(9550, 'Bs', 9.55)).toBe(1000)
  })
})

describe('tipo de cambio', () => {
  it('lee el valor de respuestas comunes', () => {
    expect(tcMod.extraerValor('{"compra": 9.40, "venta": 9.55}')).toBe(9.55)
    expect(tcMod.extraerValor('{"data":{"precio":"9,62"}}')).toBe(9.62)
    expect(tcMod.extraerValor('[{"rate": 6.96}]')).toBe(6.96)
    expect(tcMod.extraerValor('<p>Dólar oficial: 6,96 Bs</p>')).toBe(6.96)
    expect(tcMod.extraerValor('{"a":{"b":[0,{"c":10.1}]}}', 'a.b.1.c')).toBe(10.1)
    expect(() => tcMod.extraerValor('sin números')).toThrow()
  })

  it('si la fuente falla, sigue con el último valor guardado y avisa', async () => {
    tcMod.reiniciarEstadoTC()
    const antes = tcMod.ultimoTC(db, 'paralelo')
    tcMod.guardarAjustesTC(db, { paraleloUrl: 'https://fuente-de-prueba.example/dolar' })
    const falla = async () => { throw new Error('sin conexión') }
    const r = await tcMod.actualizarTC(db, { forzar: true, pedir: falla, tipos: ['paralelo'] })
    expect(r.paralelo.ok).toBe(false)
    const est = tcMod.estadoTC(db).tipos.paralelo
    expect(est.valor).toBe(antes.valor)
    expect(est.aviso).toMatch(/No se pudo actualizar.*último valor/)
    // Respuesta que no es 200: igual
    const r500 = await tcMod.actualizarTC(db, { forzar: true, pedir: async () => ({ ok: false, status: 500 }), tipos: ['paralelo'] })
    expect(r500.paralelo.motivo).toMatch(/500/)
    expect(tcMod.ultimoTC(db, 'paralelo').valor).toBe(antes.valor)
  })

  it('con la fuente bien, guarda el nuevo valor y respeta la caché de una hora', async () => {
    tcMod.reiniciarEstadoTC()
    let llamadas = 0
    const ok = async () => { llamadas++; return { ok: true, status: 200, text: async () => '{"venta": 9.87}' } }
    expect((await tcMod.actualizarTC(db, { pedir: ok, tipos: ['paralelo'] })).paralelo.valor).toBe(9.87)
    expect((await tcMod.actualizarTC(db, { pedir: ok, tipos: ['paralelo'] })).paralelo.cache).toBe(true)
    expect(llamadas).toBe(1)
    const u = tcMod.ultimoTC(db, 'paralelo')
    expect(u.valor).toBe(9.87)
    expect(u.fuente).toBe('fuente-de-prueba.example')
    tcMod.guardarAjustesTC(db, { paraleloUrl: '' })
  })

  it('se carga a mano y los documentos viejos no cambian su tipo de cambio', async () => {
    const c = await nain()
    const venta = db.prepare('SELECT id, tc FROM ventas ORDER BY id DESC LIMIT 1').get()
    expect(venta.tc).toBeGreaterThan(9)
    const r = await c.post('/api/tipo-cambio', { tipo: 'paralelo', valor: 10.25 })
    expect(r.estado).toBe(201)
    expect(r.datos.tipos.paralelo.valor).toBe(10.25)
    expect(r.datos.tipos.paralelo.fuente).toBe('Carga manual')
    expect(db.prepare('SELECT tc FROM ventas WHERE id = ?').get(venta.id).tc).toBe(venta.tc)
    // Una venta nueva guarda el valor del día
    const cli = db.prepare('SELECT id FROM clientes LIMIT 1').get().id
    const mat = db.prepare("SELECT id FROM materiales WHERE categoria = 'plancha' LIMIT 1").get().id
    const nueva = await c.post('/api/ventas', { cliente_id: cli, sucursal_id: 1, fecha: '2026-11-25', items: [{ tipo: 'pieza', material_id: mat, descripcion: 'Mesón', cantidad: 2, unidad: 'm2', precio_unit: 500 }] })
    expect(nueva.estado).toBe(201)
    expect(db.prepare('SELECT tc, tc_tipo FROM ventas WHERE id = ?').get(nueva.datos.id)).toEqual({ tc: 10.25, tc_tipo: 'paralelo' })
    // Valores fuera de rango se rechazan
    expect((await c.post('/api/tipo-cambio', { tipo: 'oficial', valor: 0 })).estado).toBe(422)
    // El dueño con PIN no puede tocar el tipo de cambio
    const d = await dueno()
    expect((await d.post('/api/tipo-cambio', { tipo: 'paralelo', valor: 9 })).estado).toBe(403)
  })
})

describe('movimientos de Nain en el panel del dueño', () => {
  it('lo que carga Nain aparece en el resumen del dueño y llega el aviso en vivo', async () => {
    const c = await nain()
    const d = await dueno()
    const ganaderia = db.prepare("SELECT id FROM negocios WHERE nombre = 'Ganadería'").get().id
    const antes = (await d.get('/api/finanzas/resumen?mes=2026-11')).datos
    const gAntes = antes.negocios.find((n) => n.id === ganaderia).gastos.total

    // El dueño escucha los avisos en vivo
    const control = new AbortController()
    const r = await fetch(`${base}/api/finanzas/eventos`, { headers: { Cookie: d.cookie() }, signal: control.signal })
    expect(r.headers.get('content-type')).toMatch(/text\/event-stream/)
    const lector = r.body.getReader()
    const recibido = (async () => {
      let texto = ''
      while (!texto.includes('event: movimiento')) {
        const { value, done } = await lector.read()
        if (done) break
        texto += new TextDecoder().decode(value)
      }
      return texto
    })()

    const nuevo = await c.post('/api/finanzas/movimientos', { negocio_id: ganaderia, tipo: 'gasto', concepto: 'Pago de una vaca', monto: 2000, moneda: 'USD', frecuencia: 'mensual', fecha: '2026-11-20' })
    expect(nuevo.estado).toBe(201)
    expect(nuevo.datos.equivalente_mensual_usd).toBe(2000)
    const texto = await recibido
    control.abort()
    expect(texto).toContain('Nain registró un gasto de 2.000 USD (mensual) en Ganadería')

    const despues = (await d.get('/api/finanzas/resumen?mes=2026-11')).datos
    const g = despues.negocios.find((n) => n.id === ganaderia)
    expect(g.gastos.total).toBeCloseTo(gAntes + 2000, 2)
    const item = g.gastos.items.find((x) => x.concepto === 'Pago de una vaca')
    expect(item).toMatchObject({ monto: 2000, frecuencia: 'mensual', origen: 'manual', cargadoPor: 'Nain Torrico' })
    expect(item.pct).toBeGreaterThan(0)
    // Ordenado de mayor a menor
    const montos = g.gastos.items.map((x) => x.monto)
    expect([...montos].sort((a, b) => b - a)).toEqual(montos)
    // También cuenta en diciembre (se repite)
    expect((await d.get('/api/finanzas/resumen?mes=2026-12')).datos.negocios.find((n) => n.id === ganaderia).gastos.items.some((x) => x.concepto === 'Pago de una vaca')).toBe(true)
    // Un gasto en bolivianos se pasa a dólares con el tipo de cambio guardado
    const bs = await c.post('/api/finanzas/movimientos', { negocio_id: ganaderia, tipo: 'gasto', concepto: 'Herraduras', monto: 1025, moneda: 'Bs', frecuencia: 'unico', fecha: '2026-11-21' })
    expect(bs.datos.monto_usd).toBeCloseTo(1025 / bs.datos.tc, 2)
  })

  it('el resumen trae las dos gráficas, la neta, la comparación y las frases', async () => {
    const d = await dueno()
    const f = (await d.get('/api/finanzas/resumen?mes=2026-11')).datos
    expect(f.reparto.gana.length).toBe(2)
    expect(f.reparto.gasta.length).toBe(2)
    expect(f.totales.neta).toBeCloseTo(f.totales.ingresos - f.totales.gastos, 1)
    expect(f.totales.anterior.mes).toBe('2026-10')
    expect(f.mejorPeor.bien.length).toBeGreaterThan(0)
    expect(f.tipoCambio.tipos.oficial.valor).toBe(6.96)
    const trimestral = f.negocios.flatMap((n) => n.gastos.items).find((x) => x.frecuencia === 'trimestral')
    expect(trimestral.monto).toBeCloseTo(trimestral.montoOriginalUsd / 3, 2)
  })

  it('se corrige y se anula con motivo (nunca se borra) y queda en la bitácora', async () => {
    const c = await nain()
    const d = await dueno()
    const m = (await c.get('/api/finanzas/movimientos?mes=2026-11')).datos.find((x) => x.concepto === 'Pago de una vaca')
    const corr = await c.put(`/api/finanzas/movimientos/${m.id}`, { monto: 1800 })
    expect(corr.datos.monto).toBe(1800)
    expect(corr.datos.editado_por_nombre).toBe('Nain Torrico')
    expect((await c.post(`/api/finanzas/movimientos/${m.id}/anular`, {})).estado).toBe(422)
    const an = await c.post(`/api/finanzas/movimientos/${m.id}/anular`, { motivo: 'Se cargó dos veces' })
    expect(an.datos.estado).toBe('anulado')
    expect(an.datos.motivo_anulacion).toBe('Se cargó dos veces')
    expect((await c.post(`/api/finanzas/movimientos/${m.id}/anular`, { motivo: 'otra vez' })).estado).toBe(422)
    expect((await c.put(`/api/finanzas/movimientos/${m.id}`, { monto: 5 })).estado).toBe(422)
    // Ya no cuenta para el dueño, pero sigue en la lista con anulados y en la base
    const f = (await d.get('/api/finanzas/resumen?mes=2026-11')).datos
    expect(f.negocios.flatMap((n) => n.gastos.items).some((x) => x.concepto === 'Pago de una vaca')).toBe(false)
    expect((await c.get('/api/finanzas/movimientos?mes=2026-11')).datos.some((x) => x.id === m.id)).toBe(false)
    expect((await c.get('/api/finanzas/movimientos?mes=2026-11&anulados=1')).datos.some((x) => x.id === m.id)).toBe(true)
    const h = (await c.get(`/api/finanzas/movimientos/${m.id}/historial`)).datos.map((x) => x.accion)
    expect(h).toEqual(['gasto registrado', 'movimiento corregido', 'movimiento anulado'])
    // El dueño solo mira: no puede cargar ni anular
    expect((await d.post('/api/finanzas/movimientos', { negocio_id: 1, tipo: 'gasto', concepto: 'x', monto: 1, moneda: 'USD', fecha: '2026-11-25' })).estado).toBe(403)
  })

  it('valida los datos y permite agregar negocios', async () => {
    const c = await nain()
    expect((await c.post('/api/finanzas/movimientos', { negocio_id: 2, tipo: 'gasto', concepto: '', monto: 10, moneda: 'USD', fecha: '2026-11-25' })).estado).toBe(422)
    expect((await c.post('/api/finanzas/movimientos', { negocio_id: 2, tipo: 'gasto', concepto: 'x', monto: -5, moneda: 'USD', fecha: '2026-11-25' })).estado).toBe(422)
    expect((await c.post('/api/finanzas/movimientos', { negocio_id: 2, tipo: 'gasto', concepto: 'x', monto: 5, moneda: 'EUR', fecha: '2026-11-25' })).estado).toBe(422)
    const n = await c.post('/api/negocios', { nombre: 'Alquileres' })
    expect(n.estado).toBe(201)
    expect((await c.get('/api/finanzas/resumen')).datos.negocios.some((x) => x.nombre === 'Alquileres')).toBe(true)
  })
})

describe('sin euros', () => {
  it('no queda «€» ni «EUR» en el código', () => {
    const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
    const hallados = []
    const recorrer = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', 'dist', '.git', 'datos'].includes(e.name)) continue
        const p = path.join(dir, e.name)
        if (e.isDirectory()) recorrer(p)
        else if (/\.(js|jsx|css|html|sql|json|md)$/.test(e.name) && !e.name.endsWith('package-lock.json') && p !== fileURLToPath(import.meta.url)) {
          const t = fs.readFileSync(p, 'utf8')
          if (t.includes('€') || /\bEUR\b/.test(t) || /es-ES/.test(t)) hallados.push(path.relative(raiz, p))
        }
      }
    }
    recorrer(raiz)
    expect(hallados).toEqual([])
  })
})

describe('fuente del dólar: solo direcciones públicas', () => {
  it('rechaza direcciones internas y acepta públicas', async () => {
    const { esHostPublico } = await import('../src/tipoCambio.js')
    for (const u of ['http://127.0.0.1:8000/x', 'http://localhost/x', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://172.20.0.2/', 'http://169.254.169.254/', 'http://[::1]/', 'http://coolify/']) expect(esHostPublico(u)).toBe(false)
    for (const u of ['https://api.dolarbluebolivia.click/v1/officialRate', 'https://www.bcb.gob.bo/']) expect(esHostPublico(u)).toBe(true)
  })
})
