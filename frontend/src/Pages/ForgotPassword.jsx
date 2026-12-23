import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Link, useNavigate } from 'react-router-dom'
import { customer } from '../api/customer'

export default function ForgotPassword() {
  const {login} = useAuth()
  const navigate = useNavigate()
  const params = new URLSearchParams(window.location.hash.slice(1))
  const key = params.get('key')
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState('')
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const result = await customer(key ? 'reset' : 'forgot', {...fields, key, login:params.get('login')})
      if (key && result.user && result.token) {
        login(result.user,result.token)
        navigate('/profile',{replace:true})
        return
      }
      setNotice(key ? 'Password updated. Sign in with your new password.' : 'If an account exists, check your email for a reset link.')
    } catch (err) { setNotice(err.message) }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen grid place-items-center bg-stone-50 px-6">
    <form onSubmit={submit} className="max-w-sm w-full space-y-6">
      <h1 className="text-4xl font-serif">{key ? params.has('setup') ? 'Set a password to track your order' : 'Choose a new password' : 'Reset your password'}</h1>
      <label className="block">{key ? 'New password · at least 8 characters' : 'Account email'}
        <input className="mt-2 block border-b w-full p-3" required minLength={key ? 8 : undefined}
          type={key ? 'password' : 'email'} name={key ? 'password' : 'email'} />
      </label>
      <button className="w-full bg-black text-white p-4" disabled={busy}>{key ? 'Save and open dashboard' : 'Send reset link'}</button>
      <p role="status">{notice}</p>
      <Link className="underline" to="/login">Back to sign in</Link>
    </form>
  </main>
}
