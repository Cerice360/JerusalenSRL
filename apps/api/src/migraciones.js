// Migraciones de la base de datos. Cada una se aplica una sola vez y en orden
// (se guarda el número en PRAGMA user_version). Nunca borran datos: solo agregan.
//
// Para agregar una migración: sumar un objeto al final de MIGRACIONES. No cambiar las anteriores.

// Expresión SQL: qué tipo de cambio usar ('paralelo' u 'oficial') según los ajustes.
const usoTC = (uso) =>
  `COALESCE((SELECT json_extract(valor, '$.${uso}') FROM ajustes WHERE clave = 'tipoCambio'), 'paralelo')`

// Expresión SQL: valor del tipo de cambio vigente para una fecha (el último cargado hasta esa fecha;
// si la fecha es anterior a todos, el primero que exista).
const valorTC = (tipoExpr, fechaExpr) => `COALESCE(
  (SELECT t.valor FROM tipos_cambio t WHERE t.tipo = ${tipoExpr} AND t.fecha <= ${fechaExpr} ORDER BY t.fecha DESC, t.id DESC LIMIT 1),
  (SELECT t.valor FROM tipos_cambio t WHERE t.tipo = ${tipoExpr} ORDER BY t.fecha ASC, t.id ASC LIMIT 1))`

// Documentos que guardan el tipo de cambio con el que se hicieron (y qué uso aplica)
const DOCUMENTOS = [
  { tabla: 'proformas', uso: 'precios' },
  { tabla: 'ventas', uso: 'precios' },
  { tabla: 'pagos', uso: 'precios' },
  { tabla: 'egresos', uso: 'costos' },
  { tabla: 'proyectos', uso: 'costos' },
]

/** Documentos que todavía no tienen tipo de cambio (p. ej. de antes de cargar el primero): se completan una sola vez. */
export function completarSinTC(db) {
  for (const { tabla, uso } of DOCUMENTOS) {
    db.exec(`UPDATE ${tabla} SET tc_tipo = ${usoTC(uso)}, tc = ${valorTC(usoTC(uso), `${tabla}.fecha`)} WHERE tc IS NULL`)
  }
}

const columnas = (db, tabla) => db.prepare(`PRAGMA table_info(${tabla})`).all().map((c) => c.name)

export const MIGRACIONES = [
  {
    nombre: 'Tipos de cambio (paralelo y BCB) y tipo de cambio guardado en cada documento',
    aplicar(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS tipos_cambio (
          id          INTEGER PRIMARY KEY,
          tipo        TEXT NOT NULL CHECK (tipo IN ('paralelo','oficial')),
          valor       REAL NOT NULL CHECK (valor > 0),   -- bolivianos por 1 dólar
          fecha       TEXT NOT NULL,                     -- AAAA-MM-DD
          fuente      TEXT NOT NULL DEFAULT '',
          manual      INTEGER NOT NULL DEFAULT 0,
          usuario_id  INTEGER,
          creado_en   TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS ix_tc_tipo_fecha ON tipos_cambio(tipo, fecha);
      `)
      for (const { tabla, uso } of DOCUMENTOS) {
        const cols = columnas(db, tabla)
        if (!cols.includes('tc')) db.exec(`ALTER TABLE ${tabla} ADD COLUMN tc REAL`)
        if (!cols.includes('tc_tipo')) db.exec(`ALTER TABLE ${tabla} ADD COLUMN tc_tipo TEXT`)
        // Al crear un documento sin tipo de cambio, se le pone el vigente en su fecha. Después no cambia nunca.
        db.exec(`
          CREATE TRIGGER IF NOT EXISTS tc_${tabla} AFTER INSERT ON ${tabla} WHEN NEW.tc IS NULL
          BEGIN
            UPDATE ${tabla} SET tc_tipo = ${usoTC(uso)}, tc = ${valorTC(usoTC(uso), 'NEW.fecha')} WHERE id = NEW.id;
          END;
        `)
        // Documentos que ya existían: se completan con el tipo de cambio de su fecha (si hay alguno cargado)
        db.exec(`UPDATE ${tabla} SET tc_tipo = ${usoTC(uso)}, tc = ${valorTC(usoTC(uso), `${tabla}.fecha`)} WHERE tc IS NULL`)
      }
    },
  },
  {
    nombre: 'Negocios del dueño y movimientos de ingresos y gastos',
    aplicar(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS negocios (
          id        INTEGER PRIMARY KEY,
          nombre    TEXT NOT NULL UNIQUE,
          origen    TEXT NOT NULL DEFAULT 'manual' CHECK (origen IN ('erp','manual')),  -- 'erp' = ventas y egresos de este sistema
          color     TEXT NOT NULL DEFAULT '',
          orden     INTEGER NOT NULL DEFAULT 0,
          activo    INTEGER NOT NULL DEFAULT 1,
          creado_en TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS fin_movimientos (
          id           INTEGER PRIMARY KEY,
          negocio_id   INTEGER NOT NULL REFERENCES negocios(id),
          tipo         TEXT NOT NULL CHECK (tipo IN ('ingreso','gasto')),
          concepto     TEXT NOT NULL,
          monto        REAL NOT NULL CHECK (monto > 0),    -- en la moneda en que se cargó
          moneda       TEXT NOT NULL CHECK (moneda IN ('USD','Bs')),
          tc           REAL NOT NULL CHECK (tc > 0),       -- tipo de cambio usado al cargarlo (Bs por USD)
          tc_tipo      TEXT NOT NULL DEFAULT 'paralelo',
          monto_usd    REAL NOT NULL,
          frecuencia   TEXT NOT NULL DEFAULT 'unico' CHECK (frecuencia IN ('unico','semanal','mensual','trimestral','anual')),
          fecha        TEXT NOT NULL,                      -- fecha del movimiento o desde cuándo se repite
          fecha_fin    TEXT,                               -- hasta cuándo se repite (vacío = sigue)
          nota         TEXT NOT NULL DEFAULT '',
          estado       TEXT NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','anulado')),
          motivo_anulacion TEXT NOT NULL DEFAULT '',
          creado_por   INTEGER REFERENCES usuarios(id),
          creado_en    TEXT NOT NULL DEFAULT (datetime('now')),
          editado_por  INTEGER REFERENCES usuarios(id),
          editado_en   TEXT,
          anulado_por  INTEGER REFERENCES usuarios(id),
          anulado_en   TEXT
        );
        CREATE INDEX IF NOT EXISTS ix_finmov_negocio ON fin_movimientos(negocio_id, fecha);
        CREATE INDEX IF NOT EXISTS ix_finmov_estado ON fin_movimientos(estado, fecha);
      `)
      // Toda base tiene al menos el negocio del mármol (alimentado por el ERP)
      db.prepare("INSERT OR IGNORE INTO negocios (nombre, origen, color, orden) VALUES ('Mármol (Jerusalén SRL)', 'erp', 'piedra', 1)").run()
    },
  },
]

/** Aplica las migraciones pendientes. Devuelve cuántas aplicó. */
export function migrar(db) {
  const actual = db.pragma('user_version', { simple: true })
  let aplicadas = 0
  for (let i = actual; i < MIGRACIONES.length; i++) {
    db.transaction(() => {
      MIGRACIONES[i].aplicar(db)
      db.pragma(`user_version = ${i + 1}`)
    })()
    aplicadas++
  }
  return aplicadas
}
