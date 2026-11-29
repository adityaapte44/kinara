// Keyframe interpolation for the timeline preview.
//
// A keyframe's `easing` shapes the segment that starts at that keyframe and
// runs to the next one (the same rule Blender uses). The curves mirror the
// Blender export (backend/services/export_service.py) so the preview matches
// what the exported script plays back:
//
//   linear       LINEAR
//   ease_in      SINE, ease in
//   ease_out     SINE, ease out
//   ease_in_out  SINE, ease in and out
//   spring       ELASTIC, ease out (Blender's default amplitude and period)
//   bounce       BOUNCE, ease out
//
// Easing functions take Blender's (time, begin, change, duration) arguments,
// with time and duration in frames, and are ported from Blender's
// source/blender/blenlib/intern/easing.cc.

const PROPS = ['x', 'y', 'z', 'rotation_x', 'rotation_y', 'rotation_z', 'scale', 'opacity']
const DEG = Math.PI / 180

// Blender's defaults for a newly inserted keyframe
const ELASTIC_AMPLITUDE = 0.8
const ELASTIC_PERIOD = 4.1 // frames

function linear(t, b, c, d) { return c * t / d + b }

function sineIn(t, b, c, d) { return -c * Math.cos(t / d * (Math.PI / 2)) + c + b }
function sineOut(t, b, c, d) { return c * Math.sin(t / d * (Math.PI / 2)) + b }
function sineInOut(t, b, c, d) { return -c / 2 * (Math.cos(Math.PI * t / d) - 1) + b }

function bounceOut(t, b, c, d) {
  t /= d
  if (t < 1 / 2.75) return c * (7.5625 * t * t) + b
  if (t < 2 / 2.75) { t -= 1.5 / 2.75; return c * (7.5625 * t * t + 0.75) + b }
  if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return c * (7.5625 * t * t + 0.9375) + b }
  t -= 2.625 / 2.75
  return c * (7.5625 * t * t + 0.984375) + b
}

function elasticOut(t, b, c, d, amplitude = ELASTIC_AMPLITUDE, period = ELASTIC_PERIOD) {
  let f = 1
  let s
  if (t === 0) return b
  if ((t /= d) === 1) return b + c
  t = -t
  if (!period) period = d * 0.3
  if (!amplitude || amplitude < Math.abs(c)) {
    s = period / 4
    // Blender's USE_ELASTIC_BLEND: fade the overshoot in for small amplitudes
    if (c) {
      f = amplitude ? f * (amplitude / Math.abs(c)) : 0
      if (Math.abs(t * d) < s) {
        const l = Math.abs(t * d) / s
        f = f * l + (1 - l)
      }
    }
    amplitude = c
  } else {
    s = period / (2 * Math.PI) * Math.asin(c / amplitude)
  }
  return f * (amplitude * Math.pow(2, 10 * t) * Math.sin((t * d - s) * (2 * Math.PI) / period)) + c + b
}

export const EASING_FUNCTIONS = {
  linear,
  ease_in: sineIn,
  ease_out: sineOut,
  ease_in_out: sineInOut,
  spring: elasticOut,
  bounce: bounceOut,
}

export function ease(easing, t, b, c, d) {
  return (EASING_FUNCTIONS[easing] || linear)(t, b, c, d)
}

export function interpolateAtFrame(keyframes, frame) {
  if (!keyframes?.length) return null
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame)
  if (frame <= sorted[0].frame) return sorted[0]
  if (frame >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1]
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1]
    if (frame >= a.frame && frame <= b.frame) {
      const t = frame - a.frame
      const d = b.frame - a.frame
      const out = { easing: a.easing }
      for (const p of PROPS) {
        if (p.startsWith('rotation_')) {
          // Blender eases rotations in radians; the elastic curve depends on
          // the size of the change, so do the same to match the export.
          const r = ease(a.easing, t, a[p] * DEG, (b[p] - a[p]) * DEG, d)
          out[p] = r / DEG
        } else {
          out[p] = ease(a.easing, t, a[p], b[p] - a[p], d)
        }
      }
      return out
    }
  }
  return null
}
