import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../api/client'
import useAuthStore from '../store/authStore'
import AuthForm, { authLinkStyle } from '../components/AuthForm'
import UnderlineField from '../components/UnderlineField'

// Opened from the link in the reset email: /reset-password?token=...
export default function ResetPassword() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const logout = useAuthStore((s) => s.logout)
  const [password, setPassword] = useState('')

  async function handleSubmit() {
    const res = await resetPassword(token, password)
    // A reset ends every session, including one in this browser
    await logout()
    navigate('/login', { replace: true, state: { notice: res.data.message } })
  }

  if (!token) return <Navigate to="/forgot-password" replace />

  return (
    <AuthForm
      title={['New', 'password.']}
      submitLabel="Save password →"
      fallbackError="Could not reset the password. Try again."
      onSubmit={handleSubmit}
      footer={<>Link expired? <Link to="/forgot-password" style={authLinkStyle}>Get a new one</Link></>}
    >
      <UnderlineField label="New password" type="password" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} autoFocus />
    </AuthForm>
  )
}
