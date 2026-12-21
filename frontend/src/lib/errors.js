// Turn an API error into a string that is safe to render. The backend sends
// `detail` as a string, as an object ({error, message}) for the demo limit, or
// as a list of validation errors; the rate limiter sends {error} instead.
export function errorMessage(err, fallback) {
  if (err.code === 'ECONNABORTED') return 'Request timed out. Try a shorter description.'
  if (err.response?.status === 429) return 'Too many attempts. Wait a minute and try again.'
  const detail = err.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map(d => d.msg?.replace(/^Value error, /, '')).filter(Boolean).join(' · ') || fallback
  }
  return detail?.message || fallback
}
