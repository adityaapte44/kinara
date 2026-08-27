import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuthStore from '../store/authStore'

export default function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const navigate = useNavigate()

  useEffect(() => {
    function onScroll() { setScrolled(window.scrollY > 80) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      height: '56px',
      zIndex: 50,
      display: 'flex',
      alignItems: 'center',
      paddingLeft: 'clamp(24px, 4vw, 64px)',
      paddingRight: 'clamp(24px, 4vw, 64px)',
      background: 'rgba(10,10,10,0.85)',
      backdropFilter: 'blur(12px)',
      borderBottom: scrolled ? '1px solid rgba(255,255,255,0.08)' : '1px solid transparent',
      transition: 'border-color 300ms var(--ease-out)',
    }}>
      {/* Logo */}
      <Link to="/" style={{
        fontFamily: "'DM Mono', monospace",
        fontSize: '11px',
        fontWeight: 400,
        letterSpacing: '0.2em',
        color: 'var(--white)',
        textTransform: 'uppercase',
        marginRight: 'auto',
      }}>
        KINARA
      </Link>

      {/* Center links */}
      <div style={{ display: 'flex', gap: '32px', position: 'absolute', left: '50%', transform: 'translateX(-50%)' }}>
        {[
          { label: 'Product', to: '/#how-it-works' },
          { label: 'Docs',    to: '/#how-it-works' },
          { label: 'Pricing', to: '/register' },
        ].map(({ label, to }) => (
          <Link key={label} to={to} style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '11px',
            letterSpacing: '0.1em',
            color: 'var(--gray-300)',
            transition: 'color 150ms',
          }}
          onMouseEnter={e => e.target.style.color = 'var(--white)'}
          onMouseLeave={e => e.target.style.color = 'var(--gray-300)'}
          >
            {label}
          </Link>
        ))}
      </div>

      {/* Right actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {isAuthenticated ? (
          <Link to="/dashboard" style={{
            fontFamily: "'DM Mono', monospace",
            fontSize: '11px',
            letterSpacing: '0.1em',
            color: 'var(--gray-300)',
            transition: 'color 150ms',
          }}>
            Dashboard
          </Link>
        ) : (
          <>
            <Link to="/login" style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '11px',
              letterSpacing: '0.1em',
              color: 'var(--gray-300)',
              transition: 'color 150ms',
            }}
            onMouseEnter={e => e.target.style.color = 'var(--white)'}
            onMouseLeave={e => e.target.style.color = 'var(--gray-300)'}
            >
              Log in
            </Link>
            <Link to="/register" style={{
              fontFamily: "'DM Mono', monospace",
              fontSize: '11px',
              letterSpacing: '0.1em',
              color: 'var(--black)',
              background: 'var(--accent)',
              padding: '8px 16px',
              display: 'inline-block',
              transition: 'background 150ms',
            }}
            onMouseEnter={e => e.currentTarget.style.background = '#AADE00'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--accent)'}
            >
              Start free
            </Link>
          </>
        )}
      </div>
    </nav>
  )
}
