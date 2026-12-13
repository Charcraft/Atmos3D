import React, { createContext, useContext, useEffect, useState } from 'react'
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api'
import type { RoleCode, User } from '../types'

interface AuthContextValue {
  user: User | null
  permissions: string[]
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  hasRole: (...roles: RoleCode[]) => boolean
  can: (permission: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const ROLE_LABELS: Record<RoleCode, string> = {
  admin: 'Administrador',
  tecnico: 'Técnico ambiental',
  analista: 'Analista ambiental',
  consulta: 'Usuario de consulta',
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setLoading(false)
      return
    }
    apiRequest<{ user: User; permissions: string[] }>('/auth/me')
      .then((res) => {
        setUser(res.user)
        setPermissions(res.permissions)
      })
      .catch(() => {
        setStoredToken(null)
        setUser(null)
        setPermissions([])
      })
      .finally(() => setLoading(false))
  }, [])

  async function login(username: string, password: string) {
    const res = await apiRequest<{
      access_token: string
      user: User
      permissions: string[]
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
    setStoredToken(res.access_token)
    setUser(res.user)
    setPermissions(res.permissions)
  }

  async function logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } catch {
      // ignore if token already expired
    }
    setStoredToken(null)
    setUser(null)
    setPermissions([])
  }

  function hasRole(...roles: RoleCode[]) {
    return !!user && roles.includes(user.role)
  }

  function can(permission: string) {
    return permissions.includes(permission)
  }

  return (
    <AuthContext.Provider value={{ user, permissions, loading, login, logout, hasRole, can }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return ctx
}
