# ERP Jerusalén S.R.L.

Sistema de gestión de **Jerusalén S.R.L.**, marmolería de Santa Cruz, Bolivia (mármol, granito, cuarzo y piedra sinterizada importada de Brasil). Lo hace **CERICE 360** · *Crece completo.*

Tiene tres partes que comparten la misma API y la misma base de datos:

| Parte | Dominio | Para quién |
|---|---|---|
| **ERP** (`apps/erp`) | erpj.cerice360.com | Nain (administración) y el equipo: ventas, taller, contabilidad y personal. |
| **Panel del dueño** (`apps/dueno`) | adminj.cerice360.com | Don Emiliano: las finanzas de **todos sus negocios** (mármol, ganadería y los que se agreguen) en una sola pantalla, con letra grande. |
| **API** (`apps/api`) | (interna, `/api`) | Node + Express + SQLite. También sirve las dos apps compiladas. |

Todo se muestra en **dólares (USD) y bolivianos (Bs)**, con el **dólar paralelo** y el **oficial del BCB** por separado.

## Empezar

Requisitos: Node 20 o más reciente.

```bash
cp .env.example .env   # para la demo, descomenta DEMO_SIN_LOGIN=1
npm ci
npm test               # pruebas (Vitest)
npm run build          # compila el ERP y el panel del dueño
npm start              # http://localhost:3100  (ERP en /, panel del dueño en /dueno/)
```

En el primer arranque se carga sola la **demo** (datos de ejemplo de mármol y ganadería). Para volver a empezar: `npm run demo:reiniciar`, o en el ERP *Usuarios y ajustes → Dólar → Reiniciar la demo* (con `DEMO_SIN_LOGIN=1`).

### Entrar a la demo

Con `DEMO_SIN_LOGIN=1` la pantalla de ingreso muestra botones **«Entrar como Don Emiliano (dueño)»**, **«Entrar como Nain (administración)»**, ventas, taller, contabilidad y personal. Sin esa variable se entra con correo y clave (`CLAVE_DEMO`) y el dueño con su PIN (`PIN_DEMO`, 2580 en la demo; Nain también tiene el PIN 1234).

| Correo | Rol |
|---|---|
| nain@jerusalen.demo | Administración (todo, y carga ingresos y gastos del dueño) |
| carla@, jorge@, lucia@, rodrigo@jerusalen.demo | Ventas (cada uno ve lo suyo) |
| marcelo@, wilson@, alvaro@jerusalen.demo | Taller (cortador / medidor) |
| patricia@jerusalen.demo | Contabilidad |
| fernanda@jerusalen.demo | Personal |

Antes de cargar datos reales cambia las claves (en *Usuarios y ajustes* o con `npm run clave -w @jerusalen/api -- correo NuevaClave`) y quita `DEMO_SIN_LOGIN`.

## Dólar: paralelo y oficial (BCB)

- Se muestran los dos (valor, fecha y fuente) en el ERP (columna izquierda y *Ajustes → Dólar*) y en el panel del dueño.
- En *Ajustes → Dólar* se elige cuál se usa **para costos** (por defecto, el paralelo) y cuál **para precios**.
- **Cada proforma, venta, pago, compra/egreso, proyecto y movimiento guarda el tipo de cambio de su día**: si mañana cambia el dólar, lo ya registrado no cambia.
- Los montos del ERP se cargan en bolivianos (como se cobra en caja) y se pueden **ver en USD o en Bs** con el interruptor de la columna izquierda. Los ingresos y gastos del dueño se cargan en USD o en Bs, como venga.

### Conectar la página del tipo de cambio

La página que se va a usar todavía no está definida, así que la fuente es configurable:

1. Pon la dirección en el `.env` (`TC_PARALELO_URL`, `TC_BCB_URL`) **o** en *Ajustes → Dólar → Fuentes automáticas* (lo de Ajustes manda).
2. La respuesta puede ser JSON o texto. Si es JSON se busca solo un campo típico (`venta`, `sell`, `valor`, `value`, `precio`, `price`, `rate`, `compra`…). Si el valor está en otro lugar, indica el campo con puntos, por ejemplo `data.venta` o `0.compra` (`TC_PARALELO_CAMPO` o el campo en Ajustes).
3. Si la página es muy distinta (HTML con varias cifras, por ejemplo), se cambia **una sola función**: `extraerValor` en `apps/api/src/tipoCambio.js`.
4. Se consulta al arrancar y luego **cada hora** (caché; `TC_ACTUALIZAR_MIN` para cambiarlo). Si la fuente falla o tarda más de 8 s, se sigue usando **el último valor guardado** y aparece un aviso. Siempre se puede **cargar el valor a mano**.
5. Botón *Consultar las fuentes ahora* para probar la conexión.

## Panel de Don Emiliano

- Arriba, **lo que le queda este mes** (entró − salió) y si sube o baja frente al mes anterior (en el mes en curso, frente a los mismos días).
- **Dos donas grandes**: cuánto ganó y cuánto gastó, repartido por negocio. Al tocar un negocio o una porción se abre el **desglose**: cada ítem con su monto, el % del total y si es de **una vez** o **se repite**, de mayor a menor, con cambio de mes.
- Lo que se repite con otra frecuencia se muestra como **equivalente mensual** («USD 960 cada 3 meses = USD 320 por mes»).
- **Lo que va bien / para mirar**, en frases cortas (negocio, producto, sucursal).
- **Avisos en vivo**: lo que Nain registra aparece al instante («Nain registró un gasto de 2.000 USD en Ganadería»), por Server-Sent Events; si la conexión en vivo se corta, el panel consulta cada 15 segundos.
- Botón «Escuchar» (lectura en voz alta), modo noche y «El taller de mármol por dentro» (producción, merma, compras y vendedores).

## Botón de Nain: «Registrar ingreso / gasto»

Siempre visible en el ERP (columna izquierda en la PC, botón flotante en el celular): negocio, ingreso o gasto, concepto, monto, moneda (USD/Bs), una vez o cada semana / mes / 3 meses / año, fecha, nota. En *Finanzas del dueño* se corrige o se **anula con motivo** (nunca se borra) y cada cambio queda en la bitácora (quién y cuándo).

## Desarrollo

```bash
npm run dev:api      # API en :3100 (se reinicia sola al guardar)
npm run dev:erp      # ERP en :5173 (pasa /api a :3100)
npm run dev:dueno    # Panel del dueño en :5174
npm test             # todas las pruebas
```

La base usa **migraciones** numeradas (`apps/api/src/migraciones.js`, `PRAGMA user_version`): una base vieja se actualiza sola al arrancar, sin perder datos.

## Módulos del ERP

1. **Proformas** con PDF (Bs y su equivalente en USD con el tipo de cambio de la proforma) y envío por WhatsApp.
2. **Ventas y cobros** (efectivo, QR, transferencia, tarjeta), saldo y anulación.
3. **Costos por trabajo** (m², plancha, desperdicio, insumos, mano de obra, margen) y producción.
4. **Planchas y cortes**: matriz de corte (vendido / retazo útil / merma), retazos al stock, historial.
5. **Stock y compras**: existencias por sucursal, mínimos y lista de qué comprar.
6. **Finanzas del dueño**: ingresos y gastos de todos sus negocios.
7. **Contabilidad**: ingresos, egresos, resultado por sucursal, por cobrar, CSV para el contador.
8. **Personal y planilla** con antigüedad y bono.
9. **Reportes y gráficas**: más y menos vendidos, estacionalidad, modas, conversión por vendedor, mermas.
10. **Usuarios y ajustes**: roles, datos del PDF, **dólar**, planilla, bitácora.

## Documentos

- [`docs/MAPA_DEL_CODIGO.md`](docs/MAPA_DEL_CODIGO.md): qué hay en cada carpeta y dónde tocar para cada cambio.
- [`docs/API.md`](docs/API.md): todos los endpoints · [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md): Docker, nginx y los dominios.
- [`CAMBIOS.md`](CAMBIOS.md) · [`ESTADO.md`](ESTADO.md) · [`docs/MANUAL_USUARIO.md`](docs/MANUAL_USUARIO.md) · [`docs/GUION_DEMO.md`](docs/GUION_DEMO.md).
- [`apps/dueno/README.md`](apps/dueno/README.md): el panel del dueño · [`packages/matriz-corte/README.md`](packages/matriz-corte/README.md): la matriz de corte.
