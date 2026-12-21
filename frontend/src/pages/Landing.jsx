import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Nav from '../components/Nav'

/* ── Typewriter ────────────────────────────────────────── */
const PROMPTS = [
  'A camera slowly pushes in on a face...',
  'A logo bounces into frame from below...',
  'Three objects orbit a center point...',
]

function useTypewriter(strings, typingSpeed = 40, deleteSpeed = 20, pause = 2000) {
  const [display, setDisplay] = useState('')
  const [blink, setBlink] = useState(true)
  const idx = useRef(0)
  const charIdx = useRef(0)
  const deleting = useRef(false)

  useEffect(() => {
    let timer
    function tick() {
      const current = strings[idx.current]
      if (!deleting.current) {
        charIdx.current++
        setDisplay(current.slice(0, charIdx.current))
        if (charIdx.current >= current.length) {
          deleting.current = true
          timer = setTimeout(tick, pause)
          return
        }
      } else {
        charIdx.current--
        setDisplay(current.slice(0, charIdx.current))
        if (charIdx.current <= 0) {
          deleting.current = false
          idx.current = (idx.current + 1) % strings.length
        }
      }
      timer = setTimeout(tick, deleting.current ? deleteSpeed : typingSpeed)
    }
    timer = setTimeout(tick, typingSpeed)
    const blinkTimer = setInterval(() => setBlink(b => !b), 530)
    return () => { clearTimeout(timer); clearInterval(blinkTimer) }
  }, [])

  return { display, blink }
}

/* ── Mini Timeline Canvas ──────────────────────────────── */
const EASING_COLORS = {
  ease_in: '#378ADD', ease_out: '#639922', bounce: '#D85A30',
  spring: '#EF9F27', ease_in_out: '#7F77DD', linear: '#6B6B6B',
}
const MINI_TRACKS = [
  { name: 'obj_a', keyframes: [0, 20, 40, 60, 80], easing: 'ease_in' },
  { name: 'obj_b', keyframes: [10, 30, 50, 70], easing: 'bounce' },
  { name: 'obj_c', keyframes: [5, 25, 45, 65, 85], easing: 'spring' },
]

function MiniTimeline() {
  const canvasRef = useRef(null)
  const frameRef = useRef(0)
  const rafRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width
    const H = canvas.height
    const trackH = H / MINI_TRACKS.length
    let animDots = [] // {track, dotIdx, opacity, size}
    let step = 0

    function drawFrame() {
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#141414'
      ctx.fillRect(0, 0, W, H)

      MINI_TRACKS.forEach((track, ti) => {
        const y = ti * trackH + trackH / 2
        ctx.strokeStyle = 'rgba(255,255,255,0.06)'
        ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke()

        track.keyframes.forEach((f, di) => {
          const x = (f / 90) * (W - 20) + 10
          const dot = animDots.find(d => d.track === ti && d.dotIdx === di)
          const opacity = dot ? dot.opacity : 0
          const size = dot ? dot.size : 0
          if (opacity <= 0) return
          ctx.beginPath()
          ctx.arc(x, y, size, 0, Math.PI * 2)
          ctx.fillStyle = EASING_COLORS[track.easing] + Math.round(opacity * 255).toString(16).padStart(2, '0')
          ctx.fill()
        })
      })
    }

    function animate() {
      step++
      // Stagger dot appearances
      const totalDots = MINI_TRACKS.reduce((s, t) => s + t.keyframes.length, 0)
      let dotIndex = 0
      MINI_TRACKS.forEach((track, ti) => {
        track.keyframes.forEach((_, di) => {
          const triggerStep = dotIndex * 4
          const age = step - triggerStep
          let dot = animDots.find(d => d.track === ti && d.dotIdx === di)
          if (!dot) {
            dot = { track: ti, dotIdx: di, opacity: 0, size: 0 }
            animDots.push(dot)
          }
          if (age > 0) {
            dot.opacity = Math.min(1, age / 10)
            dot.size = Math.min(5, (age / 10) * 5)
          }
          dotIndex++
        })
      })

      // Loop: reset after full cycle
      if (step > totalDots * 4 + 60) {
        step = 0
        animDots = []
      }

      drawFrame()
      rafRef.current = requestAnimationFrame(animate)
    }

    rafRef.current = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(rafRef.current)
  }, [])

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={80}
      style={{ display: 'block', width: '100%', height: '80px' }}
    />
  )
}

/* ── Scroll fade-up hook ───────────────────────────────── */
function useFadeUp(selector) {
  useEffect(() => {
    const els = document.querySelectorAll(selector)
    const obs = new IntersectionObserver(
      entries => entries.forEach((e, i) => {
        if (e.isIntersecting) {
          setTimeout(() => e.target.classList.add('visible'), i * 80)
        }
      }),
      { threshold: 0.15 }
    )
    els.forEach(el => obs.observe(el))
    return () => obs.disconnect()
  }, [])
}

/* ── Scroll indicator ──────────────────────────────────── */
function ScrollIndicator() {
  const lineRef = useRef(null)
  useEffect(() => {
    const line = lineRef.current
    if (!line) return
    function loop() {
      line.style.transition = 'none'
      line.style.transform = 'translateY(0) scaleY(1)'
      line.style.opacity = '1'
      setTimeout(() => {
        line.style.transition = 'transform 1.8s var(--ease-out), opacity 1.8s var(--ease-out)'
        line.style.transform = 'translateY(-20px) scaleY(0)'
        line.style.opacity = '0'
      }, 50)
    }
    loop()
    const t = setInterval(loop, 1800)
    return () => clearInterval(t)
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.2em', color: 'var(--gray-500)', textTransform: 'uppercase' }}>
        Scroll
      </span>
      <div ref={lineRef} style={{ width: '1px', height: '40px', background: 'var(--gray-700)', transformOrigin: 'top' }} />
    </div>
  )
}

/* ── Example prompts ───────────────────────────────────── */
const EXAMPLE_PROMPTS = [
  { category: 'Camera',    text: 'Slowly push in toward the subject, then hold.' },
  { category: 'Character', text: 'Walk from frame left to center, pause, then turn.' },
  { category: 'Object',    text: 'A logo drops in, overshoots slightly, settles.' },
  { category: 'Scene',     text: 'Three spheres orbit a center point at staggered speeds.' },
  { category: 'Abstract',  text: 'A grid of squares ripples outward from the middle.' },
  { category: 'Camera',    text: 'Crane up from ground level to a bird\'s-eye view.' },
]

/* ── Landing Page ──────────────────────────────────────── */
export default function Landing() {
  const navigate = useNavigate()
  const { display, blink } = useTypewriter(PROMPTS)
  useFadeUp('.fade-up')

  const [hoveredStep, setHoveredStep] = useState(null)
  const [hoveredPrompt, setHoveredPrompt] = useState(null)

  const px = 'clamp(24px, 4vw, 64px)'

  return (
    <div style={{ background: 'var(--black)', minHeight: '100vh' }}>
      <Nav />

      {/* ── HERO ── */}
      <section style={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: '7fr 5fr',
        gap: '24px',
        paddingLeft: px,
        paddingRight: px,
        paddingTop: '56px',
        alignItems: 'center',
      }}>
        {/* Left */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' }}>
            <div style={{ width: '32px', height: '1px', background: 'var(--gray-700)' }} />
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)' }}>
              AI Animation Tool
            </span>
          </div>

          <h1>
            <div className="display" style={{ fontSize: 'clamp(48px, 7vw, 96px)', color: 'var(--white)' }}>
              Describe motion.
            </div>
            <div className="display-italic" style={{ fontSize: 'clamp(48px, 7vw, 96px)', color: 'var(--white)' }}>
              Get keyframes.
            </div>
          </h1>

          <p style={{
            marginTop: '40px',
            fontFamily: "'DM Mono', monospace",
            fontSize: 'var(--text-base)',
            color: 'var(--gray-300)',
            maxWidth: '440px',
          }}>
            Type what should move. Kinara handles the math.
          </p>

          <div style={{ display: 'flex', gap: '16px', marginTop: '48px' }}>
            <button
              onClick={() => navigate('/editor')}
              style={{
                fontFamily: "'DM Mono', monospace",
                fontSize: '12px',
                letterSpacing: '0.05em',
                color: 'var(--black)',
                background: 'var(--accent)',
                padding: '14px 28px',
                border: 'none',
                transition: 'background 150ms',
              }}
              onMouseEnter={e => e.currentTarget.style.background = '#AADE00'}
              onMouseLeave={e => e.currentTarget.style.background = 'var(--accent)'}
            >
              Generate animation →
            </button>
            <button
              onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}
              style={{
                fontFamily: "'DM Mono', monospace",
                fontSize: '12px',
                letterSpacing: '0.05em',
                color: 'var(--white)',
                background: 'transparent',
                padding: '14px 28px',
                border: '1px solid rgba(255,255,255,0.2)',
                transition: 'border-color 150ms',
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.6)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'}
            >
              See it work
            </button>
          </div>
        </div>

        {/* Right — demo panel */}
        <div style={{
          background: 'var(--gray-900)',
          border: '1px solid rgba(255,255,255,0.08)',
          overflow: 'hidden',
        }}>
          {/* Panel header */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)' }}>
              Preview
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {['#FF5F56', '#FEBC2E', '#28C840'].map(c => (
                <div key={c} style={{ width: '12px', height: '12px', borderRadius: '50%', background: c }} />
              ))}
            </div>
          </div>

          {/* Typewriter prompt */}
          <div style={{ padding: '20px 16px 16px' }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--white)' }}>
              {display}
              <span style={{ opacity: blink ? 1 : 0, transition: 'opacity 100ms', color: 'var(--accent)' }}>|</span>
            </span>
          </div>

          {/* Mini timeline */}
          <div style={{ padding: '0 16px 8px' }}>
            <MiniTimeline />
          </div>

          {/* Panel footer */}
          <div style={{
            borderTop: '1px solid rgba(255,255,255,0.08)',
            padding: '10px 16px',
          }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)' }}>
              24fps&nbsp;&nbsp;·&nbsp;&nbsp;3 objects&nbsp;&nbsp;·&nbsp;&nbsp;47 keyframes
            </span>
          </div>
        </div>

        {/* Scroll indicator */}
        <div style={{ position: 'absolute', bottom: '32px', left: '50%', transform: 'translateX(-50%)' }}>
          <ScrollIndicator />
        </div>
      </section>

      {/* ── STATS ROW ── */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', paddingLeft: px, paddingRight: px }}>
          {[
            { num: '24fps', label: 'Frame rate' },
            { num: '∞', label: 'Export formats' },
            { num: '3', label: 'Objects per scene' },
          ].map(({ num, label }, i) => (
            <div key={i} style={{
              padding: '48px 0',
              borderRight: i < 2 ? '1px solid rgba(255,255,255,0.08)' : 'none',
              paddingLeft: i > 0 ? '48px' : '0',
            }}>
              <div className="display fade-up" style={{ fontSize: '48px', color: 'var(--white)' }}>{num}</div>
              <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gray-500)', marginTop: '8px' }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── HOW IT WORKS ── */}
      <section id="how-it-works" style={{ paddingTop: 'var(--space-8)', paddingBottom: 'var(--space-8)', paddingLeft: px, paddingRight: px }}>
        <div style={{ display: 'grid', gridTemplateColumns: '3fr 9fr', gap: '24px', marginBottom: '64px' }}>
          <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-700)', paddingTop: '6px' }}>01</div>
          <div>
            <h2 className="display fade-up" style={{ fontSize: 'clamp(32px, 4vw, 56px)', color: 'var(--white)' }}>
              Three{' '}
              <span className="display-italic" style={{ fontSize: 'clamp(32px, 4vw, 56px)' }}>steps.</span>
            </h2>
          </div>
        </div>

        {[
          { n: '01', title: 'Describe', body: 'Write what should move. Plain language. No timelines, no keyframe math. "A ball drops and bounces twice."' },
          { n: '02', title: 'Generate', body: 'Kinara calls the AI and returns a structured keyframe object: position, rotation, scale, easing — per frame.' },
          { n: '03', title: 'Export', body: 'Download as JSON, CSV, or a Blender Python script that runs directly in the Scripting workspace.' },
        ].map(({ n, title, body }, i) => (
          <div
            key={n}
            className="fade-up"
            data-hover
            style={{
              display: 'grid',
              gridTemplateColumns: '60px 3fr 8fr',
              gap: '24px',
              padding: '28px 0',
              borderTop: '1px solid rgba(255,255,255,0.08)',
              background: hoveredStep === i ? 'var(--gray-900)' : 'transparent',
              transition: 'background 150ms var(--ease-out)',
              cursor: 'default',
            }}
            onMouseEnter={() => setHoveredStep(i)}
            onMouseLeave={() => setHoveredStep(null)}
          >
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)', paddingTop: '2px' }}>{n}</span>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--white)' }}>{title}</span>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--gray-300)', lineHeight: 1.6 }}>{body}</span>
          </div>
        ))}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }} />
      </section>

      {/* ── EXAMPLE PROMPTS ── */}
      <section style={{ paddingBottom: 'var(--space-8)', paddingLeft: px, paddingRight: px }}>
        <h2 className="display fade-up" style={{ fontSize: 'clamp(32px, 4vw, 56px)', color: 'var(--white)', marginBottom: '48px' }}>
          Try{' '}
          <span className="display-italic" style={{ fontSize: 'clamp(32px, 4vw, 56px)' }}>one.</span>
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0' }}>
          {EXAMPLE_PROMPTS.map((p, i) => (
            <div
              key={i}
              className="fade-up"
              data-hover
              onClick={() => navigate(`/editor?prompt=${encodeURIComponent(p.text)}`)}
              style={{
                border: '1px solid rgba(255,255,255,0.08)',
                borderRight: i % 2 === 0 ? 'none' : '1px solid rgba(255,255,255,0.08)',
                borderTop: i < 2 ? '1px solid rgba(255,255,255,0.08)' : 'none',
                padding: '24px',
                background: hoveredPrompt === i ? 'rgba(255,255,255,0.02)' : 'transparent',
                transition: 'background 180ms, border-color 180ms',
                cursor: 'default',
                position: 'relative',
              }}
              onMouseEnter={() => setHoveredPrompt(i)}
              onMouseLeave={() => setHoveredPrompt(null)}
            >
              <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: '10px' }}>
                {p.category}
              </div>
              <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '13px', color: 'var(--white)', lineHeight: 1.5 }}>
                {p.text}
              </div>
              <div style={{
                marginTop: '16px',
                fontFamily: "'DM Mono', monospace",
                fontSize: '11px',
                color: 'var(--accent)',
                opacity: hoveredPrompt === i ? 1 : 0,
                transition: 'opacity 180ms',
              }}>
                → Try this
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer style={{
        borderTop: '1px solid rgba(255,255,255,0.08)',
        padding: '40px clamp(24px, 4vw, 64px)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)' }}>
          KINARA&nbsp;&nbsp;·&nbsp;&nbsp;© 2026
        </div>
        <div style={{ display: 'flex', gap: '24px' }}>
          {[
            { label: 'Docs', action: () => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' }) },
            { label: 'GitHub', action: () => window.open('https://github.com/adityaapte44/kinara', '_blank', 'noopener') },
            { label: 'Terms', action: () => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' }) },
          ].map(({ label, action }) => (
            <button key={label} onClick={action} style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '11px',
              color: 'var(--gray-500)',
              background: 'none',
              border: 'none',
              padding: 0,
              transition: 'color 150ms',
            }}
            onMouseEnter={e => e.target.style.color = 'var(--white)'}
            onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
            >
              {label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}
