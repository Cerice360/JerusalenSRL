# Panel del dueño (adminj.cerice360.com)

App React + Vite aparte, para **Don Emiliano Acero**. Es su pantalla principal: muestra las finanzas de **todos sus negocios** (Mármol – Jerusalén SRL, Ganadería y los que se agreguen) en **dólares**, con letra de 20 px o más, pocos botones y sin palabras técnicas. Solo lectura.

## Qué muestra

1. **Lo que le queda este mes** (entró − salió) y si **sube o baja** frente al mes anterior (en el mes en curso, frente a los mismos días).
2. **Dos donas**: cuánto ganó y cuánto gastó, por negocio. Al tocar una porción o un negocio se abre el **desglose** (`Desglose.jsx`): cada ítem con monto, % del total, si es de **una vez** o **se repite**, de mayor a menor, con flechas de mes.
3. Lo que se repite con otra frecuencia aparece como **equivalente mensual** («USD 960 cada 3 meses = USD 320 por mes»).
4. **Cada negocio**: lo que ganó, lo que gastó y lo que deja.
5. **Lo que va bien / para mirar**: frases cortas (negocio, producto, sucursal).
6. **El taller de mármol por dentro** (`DetalleMarmol.jsx`, se abre con un botón): producción, merma, compras y vendedores.
7. **Dólar paralelo y oficial (BCB)** del día, con su fecha y fuente.

## En vivo

Escucha `GET /api/finanzas/eventos` (Server-Sent Events). Cuando Nain registra, corrige o anula un movimiento aparece arriba un aviso («Nain registró un gasto de 2.000 USD en Ganadería») y los números se vuelven a pedir. Si la conexión en vivo falla tres veces, pasa a consultar cada 15 segundos.

## Ingreso

PIN de 4 a 6 dígitos con teclado grande (también el teclado físico). Con `DEMO_SIN_LOGIN=1` aparece «Entrar como dueño sin número (demo)». «Mirar con números de ejemplo» (o `?demo=1`) funciona sin servidor (`datosDemo.js`). La sesión con PIN solo puede **leer** `/api/finanzas/*` y `/api/dueno/*`.

## Datos

- `GET /api/finanzas/resumen?mes=AAAA-MM` (contrato en `docs/API.md`).
- `GET /api/dueno/resumen?mes=AAAA-MM` para «El taller por dentro».

## Correr

```bash
npm run dev:api      # API en :3100
npm run dev:dueno    # http://localhost:5174
npm run build -w @jerusalen/dueno   # → apps/dueno/dist (la API lo sirve en /dueno/ y en adminj.*)
```

PIN de la demo: **2580** (Don Emiliano). Nain también tiene el PIN **1234**.
