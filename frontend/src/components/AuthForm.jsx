import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../lib/errors'

export const authLinkStyle = { color: 'var(--white)', textDecoration: 'underline', textUnderlineOffset: '3px' }

// The page around the sign-in, sign-up and password reset forms. `title` is
// [plain, italic]; `onSubmit` may throw, and the error is shown under the button.
export default function AuthForm({ title, submitLabel, fallbackError, onSubmit, footer, children }) {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [blink, setBlink] = useState(true)

  useEffect(() => {
    if (!loading) return
    const t = setInterval(() => setBlink(b => !b), 500)
    return () => clearInterval(t)
  }, [loading])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await onSubmit()
    } catch (err) {
      setError(errorMessage(err, fallbackError))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--black)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      {/* Back link */}
      <Link to="/" style={{
        position: 'fixed',
        top: '24px',
        left: '24px',
        fontFamily: "'DM Mono', monospace",
        fontSize: '11px',
        letterSpacing: '0.08em',
        color: 'var(--gray-500)',
        transition: 'color 150ms',
      }}
      onMouseEnter={e => e.target.style.color = 'var(--white)'}
      onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
      >
        ← KINARA
      </Link>

      <div style={{ width: '100%', maxWidth: '400px' }}>
        <h1 style={{ marginBottom: '48px' }}>
          <span className="display" style={{ fontSize: '48px', color: 'var(--white)' }}>{title[0]} </span>
          <span className="display-italic" style={{ fontSize: '48px', color: 'var(--white)' }}>{title[1]}</span>
        </h1>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          {children}

          <div style={{ marginTop: '8px' }}>
            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                fontFamily: "'DM Mono', monospace",
                fontSize: '12px',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'var(--black)',
                background: loading ? 'var(--gray-700)' : 'var(--accent)',
                padding: '16px',
                border: 'none',
                transition: 'background 150ms, filter 150ms',
              }}
              onMouseEnter={e => { if (!loading) e.currentTarget.style.filter = 'brightness(1.1)' }}
              onMouseLeave={e => e.currentTarget.style.filter = 'brightness(1)'}
            >
              {loading ? (
                <span style={{ opacity: blink ? 1 : 0, transition: 'opacity 100ms', color: 'var(--gray-300)' }}>_</span>
              ) : submitLabel}
            </button>

            {error && (
              <p style={{
                marginTop: '12px',
                fontFamily: "'DM Mono', monospace",
                fontSize: '12px',
                color: '#FF6B6B',
                animation: 'fadeIn 150ms var(--ease-out)',
              }}>
                {error}
              </p>
            )}
          </div>

          <p style={{ fontFamily: "'DM Mono', monospace", fontSize: '11px', color: 'var(--gray-500)' }}>
            {footer}
          </p>
        </form>
      </div>

      <style>{`@keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }`}</style>
    </div>
  )
}
