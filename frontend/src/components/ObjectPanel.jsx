function lerp(a, b, t) {
  return a + (b - a) * t
}

function interpolateAtFrame(keyframes, frame) {
  if (!keyframes || keyframes.length === 0) return null
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame)
  if (frame <= sorted[0].frame) return sorted[0]
  if (frame >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1]

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (frame >= a.frame && frame <= b.frame) {
      const t = (frame - a.frame) / (b.frame - a.frame)
      return {
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        z: lerp(a.z, b.z, t),
        rotation_x: lerp(a.rotation_x, b.rotation_x, t),
        rotation_y: lerp(a.rotation_y, b.rotation_y, t),
        rotation_z: lerp(a.rotation_z, b.rotation_z, t),
        scale: lerp(a.scale, b.scale, t),
        opacity: lerp(a.opacity, b.opacity, t),
      }
    }
  }
  return null
}

function fmt(v) {
  return typeof v === 'number' ? v.toFixed(2) : '—'
}

export default function ObjectPanel({ data, currentFrame }) {
  if (!data) {
    return (
      <div className="text-gray-600 text-sm">
        Object values will appear here after generation.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Objects</h2>
      {data.objects.map((obj) => {
        const vals = interpolateAtFrame(obj.keyframes, currentFrame)
        return (
          <div key={obj.name} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <h3 className="font-semibold text-white mb-3">{obj.name}</h3>
            {vals ? (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-400">
                <span>X</span><span className="text-white text-right">{fmt(vals.x)}</span>
                <span>Y</span><span className="text-white text-right">{fmt(vals.y)}</span>
                <span>Z</span><span className="text-white text-right">{fmt(vals.z)}</span>
                <span>Rot X</span><span className="text-white text-right">{fmt(vals.rotation_x)}°</span>
                <span>Rot Y</span><span className="text-white text-right">{fmt(vals.rotation_y)}°</span>
                <span>Rot Z</span><span className="text-white text-right">{fmt(vals.rotation_z)}°</span>
                <span>Scale</span><span className="text-white text-right">{fmt(vals.scale)}</span>
                <span>Opacity</span><span className="text-white text-right">{fmt(vals.opacity)}</span>
              </div>
            ) : (
              <p className="text-xs text-gray-600">— before first keyframe</p>
            )}
          </div>
        )
      })}
    </div>
  )
}
