import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { login as apiLogin } from '../api/client'
import useAuthStore from '../store/authStore'
import AuthForm, { authLinkStyle } from '../components/AuthForm'
import AuthNote from '../components/AuthNote'
import UnderlineField from '../components/UnderlineField'

export default function Login() {
  const navigate = useNavigate()
  const notice = useLocation().state?.notice
  const authLogin = useAuthStore((s) => s.login)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  async function handleSubmit() {
    const res = await apiLogin(email.trim(), password)
    authLogin(res.data, { email: email.trim() })
    navigate('/dashboard')
  }

  return (
    <AuthForm
      title={['Sign', 'in.']}
      submitLabel="Sign in →"
      fallbackError="Sign in failed. Try again."
      onSubmit={handleSubmit}
      footer={<>
        Don't have an account? <Link to="/register" style={authLinkStyle}>Start free</Link>
        <br /><br />
        <Link to="/forgot-password" style={authLinkStyle}>Forgot password?</Link>
      </>}
    >
      {notice && <AuthNote>{notice}</AuthNote>}
      <UnderlineField label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} autoFocus />
      <UnderlineField label="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
    </AuthForm>
  )
}
