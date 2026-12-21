import { useState } from 'react'
import { Link } from 'react-router-dom'
import { forgotPassword } from '../api/client'
import AuthForm, { authLinkStyle } from '../components/AuthForm'
import AuthNote from '../components/AuthNote'
import UnderlineField from '../components/UnderlineField'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sentMessage, setSentMessage] = useState('')

  async function handleSubmit() {
    const res = await forgotPassword(email.trim())
    setSentMessage(res.data.message)
  }

  return (
    <AuthForm
      title={['Reset', 'password.']}
      submitLabel={sentMessage ? 'Send again →' : 'Send reset link →'}
      fallbackError="Could not send the link. Try again."
      onSubmit={handleSubmit}
      footer={<Link to="/login" style={authLinkStyle}>Back to sign in</Link>}
    >
      {sentMessage && <AuthNote>{sentMessage} It works for one hour.</AuthNote>}
      <UnderlineField label="Email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} autoFocus />
    </AuthForm>
  )
}
