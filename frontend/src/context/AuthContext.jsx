import { createContext, useContext, useState, useEffect } from 'react'
import { customer } from '../api/customer'

const AuthContext = createContext()
const key = 'kv_customer_session'

export function AuthProvider({children}) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(() => localStorage.getItem(key))
  const [loading, setLoading] = useState(!!token)
  const clear = () => {
    localStorage.removeItem(key)
    setToken(null)
    setUser(null)
    setLoading(false)
  }
  useEffect(() => {
    let active = true
    window.addEventListener('kv-expired', clear)
    localStorage.removeItem('kv_token')
    localStorage.removeItem('kv_user')
    if (token && !user) customer('session', {}, token)
      .then(profile => { if (active) setUser(profile) })
      .catch(() => { if (active) clear() })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
      window.removeEventListener('kv-expired', clear)
    }
  }, [token, user])
  const login = (profile, session) => {
    localStorage.setItem(key, session)
    setToken(session)
    setUser(profile)
  }
  const logout = () => {
    customer('logout', {}, token).catch(() => {})
    clear()
  }
  return <AuthContext.Provider value={{user, token, loading, isLoggedIn: !!user, login, logout}}>
    {children}
  </AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
