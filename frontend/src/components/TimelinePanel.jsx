import { useEffect, useRef, useState, useCallback } from 'react'
import { interpolateAtFrame } from '../lib/interpolate'

const EASING_COLORS = {
  linear: '#6B6B6B', ease_in: '#378ADD', ease_out: '#639922',
  ease_in_out: '#7F77DD', spring: '#EF9F27', bounce: '#D85A30',
}
const LABEL_W = 120
const TRACK_H = 48
const RULER_H = 20
const DOT_R = 5
const END_PAD = 24 // room after the last frame for its dot, ring and ruler number

export default function TimelinePanel({ data, currentFrame, onFrameChange, onObjectSelect }) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const dragging = useRef(false)
  const playing = useRef(false)
  const playRaf = useRef(null)
  const frameRef = useRef(0)
  const [frame, setFrame] = useState(0)
  const [looping, setLooping] = useState(true)
  const [isPlaying, setIsPlaying] = useState(false)
  const [tooltip, setTooltip] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [selectedObj, setSelectedObj] = useState(null)

  const objects = data?.objects || []
  const maxFrame = Math.max(1, ...objects.flatMap(o => o.keyframes.map(k => k.frame)))
  // The playback loop outlives renders, so it reads the latest values from here
  const playback = useRef({})
  playback.current = { looping, maxFrame, onFrameChange }
  const canvasH = RULER_H + objects.length * TRACK_H + 1

  const draw = useCallback((currentFrame) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    // Draw in CSS pixels; the backing store is scaled for HiDPI screens
    const dpr = window.devicePixelRatio || 1
    const W = canvas.width / dpr
    const H = canvas.height / dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const trackW = (W - LABEL_W - END_PAD) * zoom

    ctx.clearRect(0, 0, W, H)
    // Canvas can't resolve CSS variables, so use the raw palette values
    ctx.fillStyle = '#0A0A0A' // --black
    ctx.fillRect(0, 0, W, H)

    // Ruler
    ctx.fillStyle = '#141414'
    ctx.fillRect(LABEL_W, 0, W - LABEL_W, RULER_H)
    for (let f = 0; f <= maxFrame; f++) {
      const x = LABEL_W + (f / maxFrame) * trackW
      if (x > W) break
      const isMajor = f % 6 === 0
      ctx.fillStyle = isMajor ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.07)'
      ctx.fillRect(x, isMajor ? 8 : 12, 1, isMajor ? 8 : 4)
      if (isMajor && f > 0) {
        ctx.fillStyle = '#6B6B6B' // --gray-500
        ctx.font = '9px "DM Mono", monospace'
        ctx.textAlign = 'center'
        ctx.fillText(f, x, 9)
      }
    }

    // Tracks
    objects.forEach((obj, i) => {
      const y = RULER_H + i * TRACK_H
      const mid = y + TRACK_H / 2

      // Alternating bg
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.005)' : 'transparent'
      ctx.fillRect(0, y, W, TRACK_H)

      // Track separator
      ctx.fillStyle = 'rgba(255,255,255,0.05)'
      ctx.fillRect(0, y + TRACK_H - 1, W, 1)

      // Label
      ctx.fillStyle = selectedObj === obj.name ? '#F5F4F0' : '#ADADAD' // --white : --gray-300
      ctx.font = '12px "DM Mono", monospace'
      ctx.textAlign = 'right'
      ctx.fillText(obj.name, LABEL_W - 12, mid + 4)

      // Track line
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(LABEL_W, mid); ctx.lineTo(W, mid); ctx.stroke()

      // Keyframe dots
      obj.keyframes.forEach(kf => {
        const x = LABEL_W + (kf.frame / maxFrame) * trackW
        if (x > W) return
        ctx.beginPath()
        ctx.arc(x, mid, DOT_R, 0, Math.PI * 2)
        ctx.fillStyle = EASING_COLORS[kf.easing] || '#6B6B6B'
        ctx.fill()

        // Highlight dot at current frame
        const val = interpolateAtFrame(obj.keyframes, currentFrame)
        if (val && kf.frame === currentFrame) {
          ctx.beginPath()
          ctx.arc(x, mid, DOT_R + 3, 0, Math.PI * 2)
          ctx.strokeStyle = EASING_COLORS[kf.easing] || '#6B6B6B'
          ctx.lineWidth = 1
          ctx.stroke()
        }
      })
    })

    // Label separator
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(LABEL_W, 0, 1, H)

    // Playhead
    const phX = LABEL_W + (currentFrame / maxFrame) * trackW
    if (phX <= W) {
      ctx.strokeStyle = '#C8FF00'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(phX, 0); ctx.lineTo(phX, H); ctx.stroke()
      // Triangle handle
      ctx.fillStyle = '#C8FF00'
      ctx.beginPath()
      ctx.moveTo(phX - 5, 0)
      ctx.lineTo(phX + 5, 0)
      ctx.lineTo(phX, 8)
      ctx.fill()
    }
  }, [objects, maxFrame, zoom, selectedObj])

  // Resize observer
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(container.clientWidth * dpr)
      canvas.height = Math.round(canvasH * dpr)
      canvas.style.width = `${container.clientWidth}px`
      canvas.style.height = `${canvasH}px`
      draw(frame)
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [draw, canvasH, frame])

  useEffect(() => { draw(frame) }, [data, frame, draw])

  function xToFrame(x) {
    const canvas = canvasRef.current
    if (!canvas) return 0
    const trackW = (canvas.clientWidth - LABEL_W - END_PAD) * zoom
    return Math.max(0, Math.min(maxFrame, Math.round(((x - LABEL_W) / trackW) * maxFrame)))
  }

  function updateFrame(f) {
    frameRef.current = f
    setFrame(f)
    onFrameChange?.(f)
  }

  // Follow frame changes made outside the timeline (e.g. clicking a
  // keyframe in the properties panel), including during playback.
  useEffect(() => {
    if (currentFrame == null || currentFrame === frameRef.current) return
    frameRef.current = currentFrame
    setFrame(currentFrame)
  }, [currentFrame])

  function onMouseDown(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x >= LABEL_W - 12) {
      dragging.current = true
      const f = xToFrame(x)
      updateFrame(f)

      // Object selection
      const y = e.clientY - rect.top - RULER_H
      const objIdx = Math.floor(y / TRACK_H)
      if (objIdx >= 0 && objIdx < objects.length) {
        const name = objects[objIdx].name
        setSelectedObj(name)
        onObjectSelect?.(objects[objIdx])
      }
    }
  }

  function onMouseMove(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    if (dragging.current) {
      updateFrame(xToFrame(x))
      return
    }

    // Tooltip hit test
    const canvas = canvasRef.current
    const trackW = (canvas.clientWidth - LABEL_W - END_PAD) * zoom
    let hit = null
    objects.forEach((obj, i) => {
      const mid = RULER_H + i * TRACK_H + TRACK_H / 2
      obj.keyframes.forEach(kf => {
        const kx = LABEL_W + (kf.frame / maxFrame) * trackW
        if (Math.abs(x - kx) <= DOT_R + 4 && Math.abs(y - mid) <= DOT_R + 4) {
          hit = { kf, screenX: e.clientX, screenY: e.clientY, objName: obj.name }
        }
      })
    })
    setTooltip(hit)
  }

  function onMouseUp() { dragging.current = false }

  useEffect(() => {
    window.addEventListener('mouseup', onMouseUp)
    return () => window.removeEventListener('mouseup', onMouseUp)
  }, [])

  // Playback
  function togglePlay() {
    if (isPlaying) {
      playing.current = false
      setIsPlaying(false)
      cancelAnimationFrame(playRaf.current)
    } else {
      playing.current = true
      setIsPlaying(true)
      if (!looping && frameRef.current >= maxFrame) updateFrame(0)
      const frameMs = 1000 / 24
      let last = null
      function step(ts) {
        if (!playing.current) return
        if (!last) last = ts
        const elapsed = Math.floor((ts - last) / frameMs)
        if (elapsed > 0) {
          // Keep the remainder, so playback holds 24 fps at any refresh rate
          last += elapsed * frameMs
          const { looping, maxFrame, onFrameChange } = playback.current
          let f = frameRef.current + elapsed
          const ended = f > maxFrame
          if (ended) f = looping ? f % (maxFrame + 1) : maxFrame
          frameRef.current = f
          setFrame(f)
          onFrameChange?.(f)
          if (ended && !looping) { playing.current = false; setIsPlaying(false); return }
        }
        playRaf.current = requestAnimationFrame(step)
      }
      playRaf.current = requestAnimationFrame(step)
    }
  }

  useEffect(() => {
    return () => { playing.current = false; cancelAnimationFrame(playRaf.current) }
  }, [])

  const fmtFrame = (f) => String(f).padStart(3, '0')

  return (
    <div style={{ flex: 1, background: 'var(--black)', display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
      {/* Top bar */}
      <div style={{
        height: '48px', flexShrink: 0,
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center',
        padding: '0 20px', gap: '24px',
      }}>
        <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--white)', letterSpacing: '0.05em' }}>
          FRAME <span style={{ color: 'var(--accent)' }}>{fmtFrame(frame)}</span>
        </span>
        <span style={{ flex: 1, fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', textAlign: 'center' }}>
          24 FPS
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button data-hover onClick={() => setZoom(z => Math.max(0.5, z - 0.25))} style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--gray-500)', background: 'none', border: 'none', transition: 'color 150ms' }} onMouseEnter={e=>e.target.style.color='var(--white)'} onMouseLeave={e=>e.target.style.color='var(--gray-500)'}>−</button>
          <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', minWidth: '36px', textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button data-hover onClick={() => setZoom(z => Math.min(4, z + 0.25))} style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--gray-500)', background: 'none', border: 'none', transition: 'color 150ms' }} onMouseEnter={e=>e.target.style.color='var(--white)'} onMouseLeave={e=>e.target.style.color='var(--gray-500)'}>+</button>
        </div>
      </div>

      {/* Canvas area */}
      <div ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden', cursor: 'col-resize' }}>
        {!data ? (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: '#2C2C2C' }}>
              Generate an animation to see the timeline.
            </span>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseLeave={() => setTooltip(null)}
            style={{ display: 'block' }}
          />
        )}

        {/* Tooltip */}
        {tooltip && (
          <div style={{
            position: 'fixed',
            left: tooltip.screenX + 14,
            top: tooltip.screenY - 8,
            background: 'var(--gray-900)',
            border: '1px solid rgba(255,255,255,0.1)',
            padding: '8px 12px',
            zIndex: 200,
            pointerEvents: 'none',
          }}>
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', marginBottom: '4px' }}>{tooltip.objName}</div>
            <div style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--white)', marginBottom: '4px' }}>Frame {tooltip.kf.frame}</div>
            {[['x',tooltip.kf.x],['y',tooltip.kf.y],['z',tooltip.kf.z],
              ['rot_x',tooltip.kf.rotation_x],['rot_y',tooltip.kf.rotation_y],['rot_z',tooltip.kf.rotation_z],
              ['scale',tooltip.kf.scale],['opacity',tooltip.kf.opacity],['easing',tooltip.kf.easing]
            ].map(([k,v]) => (
              <div key={k} style={{ display: 'flex', gap: '12px', justifyContent: 'space-between' }}>
                <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--gray-500)', textTransform: 'uppercase' }}>{k}</span>
                <span style={{ fontFamily: "'DM Mono', monospace", fontSize: '10px', color: 'var(--white)' }}>{typeof v === 'number' ? v.toFixed(2) : v}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom bar */}
      <div style={{
        height: '48px', flexShrink: 0,
        borderTop: '1px solid rgba(255,255,255,0.08)',
        display: 'flex', alignItems: 'center',
        padding: '0 20px', gap: '8px',
      }}>
        <button data-hover onClick={() => updateFrame(0)} style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--gray-500)', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', transition: 'color 150ms' }} onMouseEnter={e=>e.target.style.color='var(--white)'} onMouseLeave={e=>e.target.style.color='var(--gray-500)'}>|◀</button>
        <button data-hover onClick={togglePlay} style={{ fontFamily: "'DM Mono', monospace", fontSize: '14px', color: 'var(--white)', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none' }}>
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button data-hover onClick={() => updateFrame(maxFrame)} style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', color: 'var(--gray-500)', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', transition: 'color 150ms' }} onMouseEnter={e=>e.target.style.color='var(--white)'} onMouseLeave={e=>e.target.style.color='var(--gray-500)'}>▶|</button>

        <div style={{ flex: 1 }} />
        <button
          data-hover
          onClick={() => setLooping(l => !l)}
          style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '10px',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: looping ? 'var(--accent)' : 'var(--gray-500)',
            background: 'none', border: 'none',
            transition: 'color 150ms',
          }}
        >
          Loop
        </button>
      </div>
    </div>
  )
}
