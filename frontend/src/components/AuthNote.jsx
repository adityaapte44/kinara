export default function AuthNote({ children }) {
  return (
    <p role="status" style={{ fontFamily: "'DM Mono', monospace", fontSize: '12px', lineHeight: 1.6, color: 'var(--accent)' }}>
      {children}
    </p>
  )
}
