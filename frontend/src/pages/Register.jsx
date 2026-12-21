import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { register as apiRegister } from '../api/client'
import useAuthStore from '../store/authStore'
import AuthForm, { authLinkStyle } from '../components/AuthForm'
import UnderlineField from '../components/UnderlineField'

export default function Register() {
  const navigate = useNavigate()
  const authLogin = useAuthStore((s) => s.login)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  async function handleSubmit() {
    const res = await apiRegister(email.trim(), password, name.trim())
    authLogin(res.data, { email: email.trim(), name: name.trim() })
    navigate('/dashboard')
  }

  return (
    <AuthForm
      title={['Create', 'account.']}
      submitLabel="Create account →"
      fallbackError="Registration failed."
      onSubmit={handleSubmit}
      footer={<>Already have an account? <Link to="/login" style={authLinkStyle}>Sign in</Link></>}
    >
      <UnderlineField label="Name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} autoFocus />
      <UnderlineField label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
      <UnderlineField label="Password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
    </AuthForm>
  )
}
