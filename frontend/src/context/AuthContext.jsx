import { createContext, useContext, useState, useEffect } from 'react'
import { customer } from '../api/customer'
import { toast } from 'sonner'

const AuthContext = createContext()

export function AuthProvider({children}) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    const expire = () => setUser(null)
    window.addEventListener('kv-expired', expire)
    const restore = () => customer('session').then(profile => {
      if (active) setUser(profile)
    }).catch(() => {
      if (active) setUser(null)
    }).finally(() => {
      if (active) setLoading(false)
    })
    const refresh = event => {
      if (event.persisted) restore()
    }
    window.addEventListener('pageshow',refresh)
    const timer = setTimeout(restore,0)
    return () => {
      active=false
      clearTimeout(timer)
      window.removeEventListener('pageshow',refresh)
      window.removeEventListener('kv-expired',expire)
    }
  },[])
  const logout = async () => {
    try {
      await customer('logout',{},true)
      setUser(null)
      return true
    } catch (error) {
      toast.error(error.message)
      return false
    }
  }
  return <AuthContext.Provider value={{user, loading, isLoggedIn:!!user, login:setUser, logout}}>
    {children}
  </AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
