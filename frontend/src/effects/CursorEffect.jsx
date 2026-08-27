import { useEffect, useRef } from 'react'

export default function CursorEffect() {
  const dotRef = useRef(null)
  const ringRef = useRef(null)

  useEffect(() => {
    const dot = dotRef.current
    const ring = ringRef.current
    if (!dot || !ring) return

    let mx = -100, my = -100

    function onMove(e) {
      mx = e.clientX
      my = e.clientY
      dot.style.transform = `translate(${mx}px, ${my}px)`
      ring.style.transform = `translate(${mx}px, ${my}px)`
    }

    function onEnterInteractive() {
      dot.style.opacity = '0'
      dot.style.transition = 'opacity 200ms var(--ease-out)'
      ring.style.width = '64px'
      ring.style.height = '64px'
      ring.style.marginLeft = '-32px'
      ring.style.marginTop = '-32px'
      ring.style.borderColor = 'var(--accent)'
      ring.style.transition = 'width 200ms var(--ease-out), height 200ms var(--ease-out), margin 200ms var(--ease-out), border-color 200ms var(--ease-out)'
    }

    function onLeaveInteractive() {
      dot.style.opacity = '1'
      ring.style.width = '32px'
      ring.style.height = '32px'
      ring.style.marginLeft = '-16px'
      ring.style.marginTop = '-16px'
      ring.style.borderColor = 'rgba(255,255,255,0.4)'
    }

    function onEnterText() {
      dot.style.width = '2px'
      dot.style.height = '20px'
      dot.style.borderRadius = '0'
      dot.style.marginLeft = '-1px'
      dot.style.marginTop = '-10px'
      dot.style.background = 'var(--white)'
      ring.style.opacity = '0'
    }

    function onLeaveText() {
      dot.style.width = '6px'
      dot.style.height = '6px'
      dot.style.borderRadius = '50%'
      dot.style.marginLeft = '-3px'
      dot.style.marginTop = '-3px'
      dot.style.background = 'var(--accent)'
      ring.style.opacity = '1'
    }

    function addListeners() {
      document.querySelectorAll('a, button, [data-hover]').forEach(el => {
        el.addEventListener('mouseenter', onEnterInteractive)
        el.addEventListener('mouseleave', onLeaveInteractive)
      })
      document.querySelectorAll('input, textarea').forEach(el => {
        el.addEventListener('mouseenter', onEnterText)
        el.addEventListener('mouseleave', onLeaveText)
      })
    }

    // Use MutationObserver to re-attach on DOM changes
    const observer = new MutationObserver(addListeners)
    observer.observe(document.body, { childList: true, subtree: true })
    addListeners()

    window.addEventListener('mousemove', onMove)
    return () => {
      window.removeEventListener('mousemove', onMove)
      observer.disconnect()
    }
  }, [])

  return (
    <>
      <div
        ref={dotRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '6px',
          height: '6px',
          marginLeft: '-3px',
          marginTop: '-3px',
          background: 'var(--accent)',
          borderRadius: '50%',
          pointerEvents: 'none',
          zIndex: 9999,
          willChange: 'transform',
        }}
      />
      <div
        ref={ringRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '32px',
          height: '32px',
          marginLeft: '-16px',
          marginTop: '-16px',
          border: '1px solid rgba(255,255,255,0.4)',
          borderRadius: '50%',
          pointerEvents: 'none',
          zIndex: 9998,
          transition: 'transform 80ms ease-out',
          willChange: 'transform',
        }}
      />
    </>
  )
}
