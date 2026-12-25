import { useCallback, useEffect, useState } from 'react'
import { CHRISTMAS_MODAL_END } from '../config.js'

function isSeason() {
  return Boolean(CHRISTMAS_MODAL_END) && Date.now() < Date.parse(CHRISTMAS_MODAL_END)
}

/** Descarta también el WebGL emulado por CPU: el árbol trabaría la página. */
function hasWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(gl)
  } catch {
    return false
  }
}

/**
 * Decide si toca mostrar el árbol. El modal y Three.js viven en un archivo aparte que se
 * descarga cuando la página ya terminó de cargar; si algo falla, la página sigue igual.
 */
export default function ChristmasModal() {
  const [Dialog, setDialog] = useState(null)
  const close = useCallback(() => setDialog(null), [])

  useEffect(() => {
    if (!isSeason()) return

    let cancelled = false
    let timer = 0

    const load = () => {
      timer = window.setTimeout(async () => {
        if (!hasWebGL()) return
        try {
          const module = await import('./ChristmasDialog.jsx')
          if (!cancelled) setDialog(() => module.default)
        } catch {
          // Sin conexión o archivo no disponible: no se muestra el modal.
        }
      }, 300)
    }

    if (document.readyState === 'complete') load()
    else window.addEventListener('load', load, { once: true })

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.removeEventListener('load', load)
    }
  }, [])

  return Dialog ? <Dialog onClose={close} /> : null
}
