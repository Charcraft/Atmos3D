import React, { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Box,
  FileText,
  Globe2,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Radio,
  Shield,
  Wind,
  X,
} from 'lucide-react'
import { ROLE_LABELS, useAuth } from '../context/AuthContext'

const NAV_ITEMS = [
  { to: '/', label: 'Panel general', icon: LayoutDashboard },
  { to: '/mapa', label: 'Mapas y zonas críticas', icon: MapIcon },
  { to: '/terreno-3d', label: 'Modelo 3D del terreno', icon: Box },
  { to: '/estaciones', label: 'Estaciones de monitoreo', icon: Radio },
  { to: '/mediciones', label: 'Contaminantes', icon: Activity },
  { to: '/meteorologia', label: 'Meteorología y viento', icon: Wind },
  { to: '/geografia', label: 'Geografía y polígonos', icon: Globe2 },
  { to: '/comparacion', label: 'Análisis temporal', icon: BarChart3 },
  { to: '/reportes', label: 'Reportes PDF / CSV', icon: FileText },
]

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, hasRole } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#0F2942] text-slate-100">
      <div>
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E7490] font-display text-sm font-bold text-white">
                A3
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Atmos3D
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              Monitoreo del aire · Valle de Tuxtla
            </p>
          </div>
          <button
            className="rounded p-1 text-slate-300 hover:bg-white/10 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-3 space-y-0.5 px-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0E7490] text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}

          {hasRole('admin', 'analista') && (
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `mt-2 flex items-center gap-3 rounded-lg border-t border-white/10 px-3 pt-3 pb-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0E7490] text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`
              }
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span>Administración y umbrales</span>
            </NavLink>
          )}
        </nav>
      </div>

      <div className="border-t border-white/10 p-4">
        {user && (
          <div className="mb-3 rounded-lg bg-white/6 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">{user.full_name}</p>
            <p className="text-xs text-cyan-300">{ROLE_LABELS[user.role]}</p>
            <p className="truncate font-mono-num text-[11px] text-slate-400">{user.email}</p>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Cerrar sesión
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#F6F8FA]">
      {/* Sidebar desktop */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Sidebar mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shadow-2xl">{navContent}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#DCE4ED] bg-white/95 px-4 py-3 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="font-display text-sm font-semibold text-[#0F2942]">
                Sistema de Monitoreo de Contaminación del Aire
              </p>
              <p className="text-xs text-slate-500">
                Zona Metropolitana de Tuxtla Gutiérrez · Cálculo de Varias Variables 4C (UPChiapas)
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-3 sm:flex">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Motor IDW / Kriging activo
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  )
}
