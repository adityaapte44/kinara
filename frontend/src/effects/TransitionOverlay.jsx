import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

export default function TransitionOverlay() {
  const location = useLocation()
  const overlayRef = useRef(null)
  const [, setKey] = useState(0)

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return

    // Slide in from bottom
    overlay.style.transition = 'none'
    overlay.style.transform = 'translateY(100%)'
    overlay.style.opacity = '1'

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        overlay.style.transition = 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1)'
        overlay.style.transform = 'translateY(0%)'

        setTimeout(() => {
          overlay.style.transition = 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1)'
          overlay.style.transform = 'translateY(-100%)'
        }, 350)
      })
    })

    setKey(k => k + 1)
  }, [location.pathname])

  return (
    <div
      ref={overlayRef}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--black)',
        zIndex: 100,
        transform: 'translateY(100%)',
        pointerEvents: 'none',
      }}
    />
  )
}
