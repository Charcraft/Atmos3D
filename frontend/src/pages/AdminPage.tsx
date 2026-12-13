import React, { useEffect, useState } from 'react'
import { Save, Shield, Sliders, Trash2, UserPlus } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { ROLE_LABELS, useAuth } from '../context/AuthContext'
import type { RoleCode, Threshold, User } from '../types'

export function AdminPage() {
  const { hasRole } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [thresholds, setThresholds] = useState<Threshold[]>([])
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const [newUser, setNewUser] = useState({
    full_name: '',
    email: '',
    username: '',
    password: '',
    role: 'tecnico' as RoleCode,
  })

  async function loadAll() {
    const th = await apiRequest<Threshold[]>('/thresholds')
    setThresholds(th)
    if (hasRole('admin')) {
      const us = await apiRequest<User[]>('/users')
      setUsers(us)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setErr(null)
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      })
      setMsg(`Usuario '${newUser.username}' creado correctamente.`)
      setNewUser({ full_name: '', email: '', username: '', password: '', role: 'tecnico' })
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al crear usuario.')
    }
  }

  async function handleChangeRole(u: User, role: RoleCode) {
    setMsg(null)
    setErr(null)
    try {
      await apiRequest(`/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ role }),
      })
      setMsg(`Rol de ${u.username} actualizado a ${ROLE_LABELS[role]}.`)
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'No se pudo cambiar el rol.')
    }
  }

  async function handleToggleUser(u: User) {
    setMsg(null)
    setErr(null)
    try {
      await apiRequest(`/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !u.is_active }),
      })
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al actualizar estado.')
    }
  }

  async function handleDeleteUser(u: User) {
    if (!confirm(`¿Eliminar al usuario ${u.username}?`)) return
    try {
      await apiRequest(`/users/${u.id}`, { method: 'DELETE' })
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'No se pudo eliminar.')
    }
  }

  async function handleSaveThreshold(th: Threshold) {
    setMsg(null)
    setErr(null)
    try {
      await apiRequest(`/thresholds/${encodeURIComponent(th.pollutant)}`, {
        method: 'PUT',
        body: JSON.stringify({
          min_valid_value: th.min_valid_value,
          max_valid_value: th.max_valid_value,
          good_max: th.good_max,
          moderate_max: th.moderate_max,
          sensitive_max: th.sensitive_max,
          unhealthy_max: th.unhealthy_max,
        }),
      })
      setMsg(`Umbrales de ${th.pollutant} guardados correctamente.`)
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al guardar umbrales.')
    }
  }

  function updateLocalThreshold(pollutant: string, field: keyof Threshold, value: number) {
    setThresholds((prev) =>
      prev.map((t) => (t.pollutant === pollutant ? { ...t, [field]: value } : t))
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">
          Administración, Roles y Umbrales de Contaminación (RF-10 y RF-07.2)
        </h1>
        <p className="text-sm text-slate-600">
          Control de cuentas, asignación de roles RBAC y configuración de límites de riesgo y rangos de validación.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {err}
        </div>
      )}

      {/* Gestión de Usuarios (solo Admin) */}
      {hasRole('admin') && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <form
            onSubmit={handleCreateUser}
            className="space-y-2.5 rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-4"
          >
            <div className="flex items-center gap-2 text-[#0F2942]">
              <UserPlus className="h-4 w-4 text-[#0E7490]" />
              <h2 className="font-display text-sm font-bold">Crear nuevo usuario (RF-10.2)</h2>
            </div>
            <input
              required
              placeholder="Nombre completo"
              value={newUser.full_name}
              onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
            <input
              required
              type="email"
              placeholder="Correo electrónico"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Usuario"
                value={newUser.username}
                onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Contraseña (mín. 6)"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value as RoleCode })}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              <option value="admin">Administrador</option>
              <option value="tecnico">Técnico ambiental</option>
              <option value="analista">Analista ambiental</option>
              <option value="consulta">Usuario de consulta</option>
            </select>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
            >
              Registrar usuario
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-8">
            <div className="mb-3 flex items-center gap-2 text-[#0F2942]">
              <Shield className="h-4 w-4 text-[#0E7490]" />
              <h2 className="font-display text-sm font-bold">
                Usuarios y permisos RBAC ({users.length})
              </h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2">Usuario</th>
                  <th className="px-3 py-2">Nombre / Correo</th>
                  <th className="px-3 py-2">Rol asignado</th>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-mono-num font-bold text-[#0F2942]">
                      {u.username}
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-semibold">{u.full_name}</p>
                      <p className="text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={u.role}
                        onChange={(e) => handleChangeRole(u, e.target.value as RoleCode)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="admin">Administrador</option>
                        <option value="tecnico">Técnico ambiental</option>
                        <option value="analista">Analista ambiental</option>
                        <option value="consulta">Usuario de consulta</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        onClick={() => handleToggleUser(u)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {u.is_active ? 'Activo' : 'Inactivo'}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleDeleteUser(u)}
                        className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                        title="Eliminar usuario"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Umbrales y rangos configurables (RF-04.10 y RF-07.2) */}
      <div className="overflow-x-auto rounded-xl border border-[#DCE4ED] bg-white p-4">
        <div className="mb-3 flex items-center gap-2 text-[#0F2942]">
          <Sliders className="h-4 w-4 text-[#0E7490]" />
          <h2 className="font-display text-base font-bold">
            Umbrales de riesgo y rangos de validación por contaminante
          </h2>
        </div>

        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-3 py-2">Contaminante</th>
              <th className="px-3 py-2 text-emerald-700">Bueno ≤</th>
              <th className="px-3 py-2 text-amber-700">Moderado ≤</th>
              <th className="px-3 py-2 text-orange-700">Sensibles ≤</th>
              <th className="px-3 py-2 text-red-700">Dañino ≤</th>
              <th className="px-3 py-2">Máx. válido</th>
              <th className="px-3 py-2 text-right">Guardar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {thresholds.map((t) => (
              <tr key={t.pollutant}>
                <td className="px-3 py-2">
                  <span className="font-bold text-[#0F2942]">{t.pollutant}</span>
                  <span className="ml-1 text-[11px] text-slate-500">({t.default_unit})</span>
                </td>
                {(
                  [
                    'good_max',
                    'moderate_max',
                    'sensitive_max',
                    'unhealthy_max',
                    'max_valid_value',
                  ] as const
                ).map((field) => (
                  <td key={field} className="px-3 py-2">
                    <input
                      type="number"
                      step="0.1"
                      value={t[field]}
                      onChange={(e) =>
                        updateLocalThreshold(t.pollutant, field, Number(e.target.value))
                      }
                      className="w-20 rounded border border-slate-300 px-2 py-1 font-mono-num text-xs"
                    />
                  </td>
                ))}
                <td className="px-3 py-2 text-right">
                  <button
                    onClick={() => handleSaveThreshold(t)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0E7490] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c6077]"
                  >
                    <Save className="h-3 w-3" />
                    Guardar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
