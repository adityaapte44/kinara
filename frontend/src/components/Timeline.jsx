import { useRef, useEffect, useState, useCallback } from 'react'

const EASING_COLORS = {
  linear: '#888780',
  ease_in: '#378ADD',
  ease_out: '#639922',
  ease_in_out: '#7F77DD',
  spring: '#EF9F27',
  bounce: '#D85A30',
}

const LABEL_WIDTH = 120
const DOT_RADIUS = 6
const TRACK_HEIGHT = 48
const PLAYHEAD_COLOR = '#A5B4FC'

export default function Timeline({ data, onFrameChange }) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const [tooltip, setTooltip] = useState(null)
  const [playheadX, setPlayheadX] = useState(LABEL_WIDTH)
  const [currentFrame, setCurrentFrame] = useState(0)
  const dragging = useRef(false)
  const rafRef = useRef(null)

  const objects = data?.objects || []
  const maxFrame = objects.reduce((max, obj) => {
    const frames = obj.keyframes.map((kf) => kf.frame)
    return Math.max(max, ...frames, 0)
  }, 1)

  const canvasHeight = Math.max(objects.length * TRACK_HEIGHT + 40, 80)

  const draw = useCallback(
    (phX) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const W = canvas.width
      const H = canvas.height
      const trackW = W - LABEL_WIDTH

      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#111827'
      ctx.fillRect(0, 0, W, H)

      objects.forEach((obj, i) => {
        const y = i * TRACK_HEIGHT + TRACK_HEIGHT / 2

        // Track line
        ctx.strokeStyle = '#374151'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(LABEL_WIDTH, y)
        ctx.lineTo(W, y)
        ctx.stroke()

        // Object label
        ctx.fillStyle = '#9CA3AF'
        ctx.font = '12px system-ui, sans-serif'
        ctx.textAlign = 'right'
        ctx.fillText(obj.name, LABEL_WIDTH - 10, y + 4)

        // Keyframe dots
        obj.keyframes.forEach((kf) => {
          const xRatio = maxFrame > 0 ? kf.frame / maxFrame : 0
          const x = LABEL_WIDTH + xRatio * trackW
          ctx.beginPath()
          ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2)
          ctx.fillStyle = EASING_COLORS[kf.easing] || '#888780'
          ctx.fill()
        })
      })

      // Playhead
      const clampedX = Math.max(LABEL_WIDTH, Math.min(W, phX))
      ctx.strokeStyle = PLAYHEAD_COLOR
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(clampedX, 0)
      ctx.lineTo(clampedX, H)
      ctx.stroke()

      // Frame label at top
      const frame = Math.round(((clampedX - LABEL_WIDTH) / trackW) * maxFrame)
      ctx.fillStyle = PLAYHEAD_COLOR
      ctx.font = 'bold 11px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillRect(clampedX - 18, 2, 36, 16)
      ctx.fillStyle = '#1F2937'
      ctx.fillText(`f${Math.max(0, frame)}`, clampedX, 14)
    },
    [objects, maxFrame]
  )

  // Resize observer to match canvas to container
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ro = new ResizeObserver(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      canvas.width = container.clientWidth
      canvas.height = canvasHeight
      draw(playheadX)
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [draw, canvasHeight, playheadX])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.height = canvasHeight
    draw(playheadX)
  }, [data, draw, canvasHeight, playheadX])

  function xToFrame(x) {
    const canvas = canvasRef.current
    if (!canvas) return 0
    const trackW = canvas.width - LABEL_WIDTH
    const ratio = Math.max(0, Math.min(1, (x - LABEL_WIDTH) / trackW))
    return Math.round(ratio * maxFrame)
  }

  function handleMouseDown(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x >= LABEL_WIDTH - 10) {
      dragging.current = true
      updatePlayhead(x)
    }
  }

  function updatePlayhead(x) {
    const canvas = canvasRef.current
    if (!canvas) return
    const clamped = Math.max(LABEL_WIDTH, Math.min(canvas.width, x))
    setPlayheadX(clamped)
    const frame = xToFrame(clamped)
    setCurrentFrame(frame)
    onFrameChange?.(frame)
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => draw(clamped))
  }

  function handleMouseMove(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    if (dragging.current) {
      updatePlayhead(x)
      return
    }

    // Tooltip hit test
    const canvas = canvasRef.current
    const trackW = canvas.width - LABEL_WIDTH
    let hit = null
    objects.forEach((obj, i) => {
      const ty = i * TRACK_HEIGHT + TRACK_HEIGHT / 2
      obj.keyframes.forEach((kf) => {
        const kx = LABEL_WIDTH + (kf.frame / maxFrame) * trackW
        if (Math.abs(x - kx) <= DOT_RADIUS + 2 && Math.abs(y - ty) <= DOT_RADIUS + 2) {
          hit = { kf, screenX: e.clientX, screenY: e.clientY }
        }
      })
    })
    setTooltip(hit)
  }

  function handleMouseUp() {
    dragging.current = false
  }

  useEffect(() => {
    window.addEventListener('mouseup', handleMouseUp)
    return () => window.removeEventListener('mouseup', handleMouseUp)
  }, [])

  if (!data) {
    return (
      <div className="h-full flex items-center justify-center text-gray-600 text-sm">
        Generate an animation to see the timeline
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-300">{data.scene}</span>
        <span className="text-xs text-gray-500">Frame {currentFrame} / {maxFrame}</span>
      </div>

      <div ref={containerRef} className="flex-1 relative cursor-col-resize">
        <canvas
          ref={canvasRef}
          className="w-full rounded-lg"
          style={{ height: canvasHeight }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setTooltip(null)}
        />

        {/* Tooltip */}
        {tooltip && (
          <div
            className="fixed z-50 bg-gray-800 border border-gray-700 rounded-lg p-3 text-xs text-gray-200 shadow-xl pointer-events-none"
            style={{ left: tooltip.screenX + 12, top: tooltip.screenY - 10 }}
          >
            <div className="font-semibold mb-1 text-white">Frame {tooltip.kf.frame}</div>
            <div>Position: ({tooltip.kf.x}, {tooltip.kf.y}, {tooltip.kf.z})</div>
            <div>Rotation: ({tooltip.kf.rotation_x}°, {tooltip.kf.rotation_y}°, {tooltip.kf.rotation_z}°)</div>
            <div>Scale: {tooltip.kf.scale}</div>
            <div>Opacity: {tooltip.kf.opacity}</div>
            <div>Easing: {tooltip.kf.easing}</div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-gray-400">
        {Object.entries(EASING_COLORS).map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
            {label.replace('_', ' ')}
          </span>
        ))}
      </div>
    </div>
  )
}
