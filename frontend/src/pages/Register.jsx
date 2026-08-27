import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { register as apiRegister } from '../api/client'
import useAuthStore from '../store/authStore'

function UnderlineField({ label, type = 'text', value, onChange, autoFocus }) {
  const [focused, setFocused] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const isPassword = type === 'password'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <label style={{
        fontFamily: "'DM Mono', monospace",
        fontSize: '10px',
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: 'var(--gray-500)',
      }}>
        {label}
      </label>
      <div style={{ position: 'relative', borderBottom: `1px solid ${focused ? 'var(--white)' : 'rgba(255,255,255,0.2)'}`, transition: 'border-color 200ms', paddingBottom: '8px' }}>
        <input
          type={isPassword && showPass ? 'text' : type}
          value={value}
          onChange={onChange}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '14px',
            color: 'var(--white)',
            background: 'transparent',
            border: 'none',
            outline: 'none',
            width: '100%',
            paddingRight: isPassword ? '28px' : '0',
          }}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPass(s => !s)}
            style={{
              position: 'absolute', right: 0, top: '2px',
              background: 'none', border: 'none', padding: 0,
              color: showPass ? 'var(--white)' : 'var(--gray-500)',
              transition: 'color 150ms',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              {showPass
                ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></>
                : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>
              }
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

export default function Register() {
  const navigate = useNavigate()
  const authLogin = useAuthStore((s) => s.login)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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
      const res = await apiRegister(email.trim(), password, name.trim())
      const { access_token, refresh_token } = res.data
      localStorage.setItem('kinara_refresh_token', refresh_token)
      const payload = JSON.parse(atob(access_token.split('.')[1]))
      authLogin(access_token, { email: payload.sub, id: payload.user_id, name: name.trim() })
      navigate('/dashboard')
    } catch (err) {
      const detail = err.response?.data?.detail
      if (Array.isArray(detail)) {
        setError(detail.map(d => d.msg).join(' · '))
      } else {
        setError(detail || 'Registration failed.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--black)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <Link to="/" style={{
        position: 'fixed', top: '24px', left: '24px',
        fontFamily: "'DM Mono', monospace", fontSize: '11px',
        letterSpacing: '0.08em', color: 'var(--gray-500)', transition: 'color 150ms',
      }}
      onMouseEnter={e => e.target.style.color = 'var(--white)'}
      onMouseLeave={e => e.target.style.color = 'var(--gray-500)'}
      >
        ← KINARA
      </Link>

      <div style={{ width: '100%', maxWidth: '400px' }}>
        <h1 style={{ marginBottom: '48px' }}>
          <span className="display" style={{ fontSize: '48px', color: 'var(--white)' }}>Create </span>
          <span className="display-italic" style={{ fontSize: '48px', color: 'var(--white)' }}>account.</span>
        </h1>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
          <UnderlineField label="Name" value={name} onChange={e => setName(e.target.value)} autoFocus />
          <UnderlineField label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
          <UnderlineField label="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />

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
              {loading
                ? <span style={{ opacity: blink ? 1 : 0, transition: 'opacity 100ms', color: 'var(--gray-300)' }}>_</span>
                : 'Create account →'
              }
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
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--white)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              Sign in
            </Link>
          </p>
        </form>
      </div>

      <style>{`@keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }`}</style>
    </div>
  )
}
