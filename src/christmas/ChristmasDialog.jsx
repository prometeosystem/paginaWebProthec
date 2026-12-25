import { useEffect, useRef } from 'react'
import { FaTimes } from 'react-icons/fa'
import logo from '../assets/logo-sin-fondo.webp'
import { createTreeScene } from './treeScene.js'
import './christmas.css'

/** <dialog> nativo: el navegador atrapa el foco, atiende Esc y devuelve el foco al cerrar. */
export default function ChristmasDialog({ onClose }) {
  const dialogRef = useRef(null)
  const stageRef = useRef(null)
  const copyRef = useRef(null)
  const continueRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    const { body, documentElement } = document
    const previous = { overflow: body.style.overflow, paddingRight: body.style.paddingRight }
    const scrollbar = window.innerWidth - documentElement.clientWidth

    dialog.showModal()
    body.style.overflow = 'hidden'
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`

    let disposeScene
    try {
      disposeScene = createTreeScene(stageRef.current, {
        above: copyRef.current,
        below: continueRef.current,
        onContextLost: onClose
      })
    } catch {
      onClose()
    }

    return () => {
      disposeScene?.()
      dialog.close()
      body.style.overflow = previous.overflow
      body.style.paddingRight = previous.paddingRight
    }
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      className="xmas-dialog"
      aria-labelledby="xmas-title"
      aria-describedby="xmas-message"
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="xmas-card">
        <div ref={stageRef} className="xmas-stage" aria-hidden="true" />
        <div ref={copyRef} className="xmas-copy">
          <p className="xmas-brand">
            <img src={logo} alt="" width="64" height="64" /> Prothec
          </p>
          <h2 id="xmas-title">¡Felices fiestas!</h2>
          <p id="xmas-message">
            De parte de todo el equipo de Prothec: que en 2027 tu negocio venda más y opere mejor.
          </p>
        </div>
        <button ref={continueRef} type="button" className="xmas-continue" onClick={onClose}>
          Continuar al sitio
        </button>
        <button type="button" className="xmas-close" onClick={onClose} aria-label="Cerrar mensaje navideño">
          <FaTimes size={18} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  )
}
