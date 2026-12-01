// Botón único de moneda: un toque cambia TODA la app en ciclo Bs → $ oficial (BCB) → $ paralelo → Bs.
// La elección se recuerda por usuario en este navegador (localStorage).
import { useState } from 'react'
import { configurarMoneda, modoValido, siguienteModo } from './formatos.js'

const leer = (clave) => {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}
const guardar = (clave, valor) => {
  try {
    localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}

/** Clave de localStorage para la moneda de un usuario. */
export const claveMoneda = (usuarioId) => `jerusalen-moneda-${usuarioId ?? 'anon'}`

/**
 * Estado de la moneda recordado por usuario. Devuelve [modo, cambiar(modo)].
 * Lee también la clave vieja «jerusalen-moneda» (USD/Bs) la primera vez.
 */
export function useMoneda(usuarioId, defecto = 'Bs') {
  const clave = claveMoneda(usuarioId)
  const inicial = () => modoValido(leer(clave) ?? leer('jerusalen-moneda') ?? defecto)
  const [estado, setEstado] = useState(() => ({ clave, modo: inicial() }))
  // Si cambia el usuario, se lee su elección.
  const modo = estado.clave === clave ? estado.modo : inicial()
  if (estado.clave !== clave) setEstado({ clave, modo })
  configurarMoneda({ modo })
  const cambiar = (m) => {
    const v = modoValido(m)
    configurarMoneda({ modo: v })
    guardar(clave, v)
    setEstado({ clave, modo: v })
  }
  return [modo, cambiar]
}

const TEXTO = { Bs: 'Bs', oficial: '$ oficial', paralelo: '$ paralelo' }
const SIGUE = { Bs: 'dólar oficial', oficial: 'dólar paralelo', paralelo: 'bolivianos' }
const DICE = { Bs: 'bolivianos', oficial: 'dólar oficial', paralelo: 'dólar paralelo' }

/**
 * - variante 'simple' (Don Emiliano): solo «Bs» o «$» grande y, debajo, «oficial» / «paralelo».
 * - variante 'texto' (Nain): «Bs» · «$ oficial» · «$ paralelo».
 */
export function BotonMoneda({ modo, alCambiar, variante = 'texto', className = '' }) {
  const etiqueta = `Montos en ${DICE[modo]}. Tocar para ver en ${SIGUE[modo]}`
  return (
    <button
      type="button"
      className={`boton-moneda boton-moneda-${variante} moneda-${modo} ${className}`}
      onClick={() => alCambiar(siguienteModo(modo))}
      aria-label={etiqueta}
      title={etiqueta}
      data-modo={modo}
    >
      {variante === 'simple' ? (
        <>
          <span className="bm-simbolo">{modo === 'Bs' ? 'Bs' : '$'}</span>
          {modo !== 'Bs' ? <span className="bm-sub">{modo}</span> : null}
        </>
      ) : (
        <span className="bm-texto">{TEXTO[modo]}</span>
      )}
    </button>
  )
}
