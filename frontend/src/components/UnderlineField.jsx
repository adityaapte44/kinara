import { useId, useState } from 'react'

export default function UnderlineField({ label, type = 'text', value, onChange, ...inputProps }) {
  const [focused, setFocused] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const isPassword = type === 'password'
  const id = useId()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <label htmlFor={id} style={{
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
          id={id}
          type={isPassword && showPass ? 'text' : type}
          value={value}
          onChange={onChange}
          {...inputProps}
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
            aria-label={showPass ? 'Hide password' : 'Show password'}
            onClick={() => setShowPass(s => !s)}
            style={{
              position: 'absolute',
              right: 0,
              top: '2px',
              background: 'none',
              border: 'none',
              padding: 0,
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
