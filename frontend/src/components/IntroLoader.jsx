import { useEffect, useRef, useState } from 'react'

const SHOWN_KEY = 'kinara_intro_shown'

export default function IntroLoader() {
  const [visible, setVisible] = useState(() => !sessionStorage.getItem(SHOWN_KEY))
  const [fading, setFading] = useState(false)
  const textRef = useRef(null)

  useEffect(() => {
    if (!visible) return

    const text = textRef.current
    if (!text) return

    // Animate letter-spacing from wide to tight
    text.style.letterSpacing = '0.4em'
    text.style.transition = 'letter-spacing 800ms cubic-bezier(0.16, 1, 0.3, 1)'

    const t1 = setTimeout(() => {
      text.style.letterSpacing = '-0.02em'
    }, 50)

    const t2 = setTimeout(() => {
      setFading(true)
      setTimeout(() => {
        setVisible(false)
        sessionStorage.setItem(SHOWN_KEY, '1')
      }, 500)
    }, 1200)

    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [visible])

  if (!visible) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--black)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        opacity: fading ? 0 : 1,
        transition: 'opacity 500ms var(--ease-out)',
        pointerEvents: fading ? 'none' : 'all',
      }}
    >
      <span
        ref={textRef}
        style={{
          fontFamily: "'Playfair Display', serif",
          fontWeight: 200,
          fontSize: 'clamp(32px, 6vw, 72px)',
          color: 'var(--white)',
          letterSpacing: '0.4em',
          userSelect: 'none',
        }}
      >
        KINARA
      </span>
    </div>
  )
}
