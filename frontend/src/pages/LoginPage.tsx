import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Lock, Mountain, ShieldCheck, User as UserIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const DEMO_ACCOUNTS = [
  {
    role: 'Administrador',
    username: 'admin',
    pass: 'Admin2026!',
    person: 'Carlos de Jesús Martínez Pineda',
    desc: 'Usuarios, roles, estaciones, umbrales y control total',
  },
  {
    role: 'Analista ambiental',
    username: 'analista',
    pass: 'Analista2026!',
    person: 'Carlos Alarcón Valencia',
    desc: 'Mapas IDW/Kriging, terreno 3D, comparación temporal y reportes',
  },
  {
    role: 'Técnico ambiental',
    username: 'tecnico',
    pass: 'Tecnico2026!',
    person: 'Ing. Sofía Hernández López',
    desc: 'Captura e importación CSV/Excel de contaminantes, clima y DEM',
  },
  {
    role: 'Usuario de consulta',
    username: 'consulta',
    pass: 'Consulta2026!',
    person: 'Consulta Ciudadana',
    desc: 'Visualización de mapas, indicadores y descarga de reportes',
  },
]

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('Admin2026!')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(username, password)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setSubmitting(false)
    }
  }

  async function quickLogin(u: string, p: string) {
    setUsername(u)
    setPassword(p)
    setError(null)
    setSubmitting(true)
    try {
      await login(u, p)
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de acceso.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Panel izquierdo: identidad cartográfica y científica */}
      <div className="relative flex flex-col justify-between bg-[#0F2942] px-8 py-10 text-white lg:col-span-7 lg:px-14">
        <div>
          <div className="inline-flex items-center gap-2.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-200">
            <Mountain className="h-3.5 w-3.5" />
            Universidad Politécnica de Chiapas · Cálculo de Varias Variables 4C
          </div>

          <h1 className="mt-8 max-w-xl font-display text-4xl font-bold leading-tight tracking-tight lg:text-5xl">
            Atmos3D: Monitoreo Espacial de Contaminación del Aire
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
            Analiza concentraciones de PM2.5, PM10 y gases atmosféricos sobre el relieve
            tridimensional real del Valle de Tuxtla Gutiérrez mediante interpolación espacial
            IDW y Kriging Ordinario con Multiplicadores de Lagrange.
          </p>

          <div className="mt-10 grid max-w-xl grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono-num text-2xl font-bold text-cyan-300">z = h(x,y)</p>
              <p className="mt-1 text-xs text-slate-300">
                Terreno 3D desde DEM con estaciones georreferenciadas
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono-num text-2xl font-bold text-emerald-300">IDW + Kriging</p>
              <p className="mt-1 text-xs text-slate-300">
                Interpolación espacial con variograma y multiplicador μ
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono-num text-2xl font-bold text-amber-300">∇C(x,y)</p>
              <p className="mt-1 text-xs text-slate-300">
                Curvas de nivel, gradiente y detección de zonas críticas
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-5 text-xs text-slate-400">
          Desarrollado por <strong className="text-slate-200">Carlos de Jesús Martínez Pineda (253432)</strong> y{' '}
          <strong className="text-slate-200">Carlos Alarcón Valencia</strong> · Grupo 4°C
        </div>
      </div>

      {/* Panel derecho: formulario + accesos rápidos por rol */}
      <div className="flex flex-col justify-center bg-[#F6F8FA] px-6 py-10 lg:col-span-5 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-[#DCE4ED] bg-white p-7 shadow-sm">
            <div className="flex items-center gap-2 text-[#0E7490]">
              <ShieldCheck className="h-5 w-5" />
              <span className="text-xs font-semibold">Acceso seguro por rol (RBAC)</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#0F2942]">
              Iniciar sesión
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa con tu usuario o correo institucional para operar la plataforma.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Usuario o correo
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-[#0E7490] focus:ring-2 focus:ring-cyan-600/20 focus:outline-none"
                    placeholder="admin"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 focus:border-[#0E7490] focus:ring-2 focus:ring-cyan-600/20 focus:outline-none"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#163a5c] disabled:opacity-60"
              >
                {submitting ? 'Verificando credenciales...' : 'Entrar a Atmos3D'}
              </button>
            </form>
          </div>

          <div className="mt-5 rounded-2xl border border-[#DCE4ED] bg-white p-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
              <KeyRound className="h-4 w-4 text-[#0E7490]" />
              Cuentas precargadas por rol (clic para entrar)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  disabled={submitting}
                  onClick={() => quickLogin(acc.username, acc.pass)}
                  className="rounded-lg border border-slate-200 p-2.5 text-left transition hover:border-[#0E7490] hover:bg-cyan-50/40"
                >
                  <p className="text-xs font-bold text-[#0F2942]">{acc.role}</p>
                  <p className="truncate text-[11px] text-slate-600">{acc.person}</p>
                  <p className="mt-1 font-mono-num text-[10px] text-slate-500">
                    {acc.username} / {acc.pass}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
