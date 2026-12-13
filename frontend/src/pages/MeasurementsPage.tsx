import React, { useEffect, useState } from 'react'
import { Check, Edit3, Plus, Trash2, Upload, X } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { formatUnit, POLLUTANTS } from '../lib/colors'
import { useAuth } from '../context/AuthContext'
import type { Measurement, PollutantCode, Station } from '../types'

export function MeasurementsPage() {
  const { hasRole } = useAuth()
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [filterPol, setFilterPol] = useState<string>('')
  const [filterStation, setFilterStation] = useState<string>('')

  const [form, setForm] = useState({
    station_id: '',
    pollutant: 'PM2.5' as PollutantCode,
    value: '',
    unit: 'ug/m3' as 'ug/m3' | 'ppm',
    measured_at: '2026-11-29T14:00',
    notes: '',
  })
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function loadData() {
    const params = new URLSearchParams({ limit: '120' })
    if (filterPol) params.set('pollutant', filterPol)
    if (filterStation) params.set('station_id', filterStation)

    const [m, st] = await Promise.all([
      apiRequest<Measurement[]>(`/measurements?${params.toString()}`),
      apiRequest<Station[]>('/stations'),
    ])
    setMeasurements(m)
    setStations(st)
    if (!form.station_id && st.length > 0) {
      setForm((prev) => ({ ...prev, station_id: String(st[0].id) }))
    }
  }

  useEffect(() => {
    loadData()
  }, [filterPol, filterStation])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setStatusMsg(null)
    setErrorMsg(null)
    try {
      await apiRequest('/measurements', {
        method: 'POST',
        body: JSON.stringify({
          station_id: Number(form.station_id),
          pollutant: form.pollutant,
          value: Number(form.value),
          unit: form.unit,
          measured_at: new Date(form.measured_at).toISOString(),
          notes: form.notes || null,
        }),
      })
      setStatusMsg('Medición registrada y validada correctamente.')
      setForm((prev) => ({ ...prev, value: '', notes: '' }))
      await loadData()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar medición.')
    }
  }

  async function handleSaveEdit(id: number) {
    setErrorMsg(null)
    try {
      await apiRequest(`/measurements/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ value: Number(editValue) }),
      })
      setEditingId(null)
      setStatusMsg(`Medición #${id} corregida.`)
      await loadData()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo corregir la medición.')
    }
  }

  async function handleDelete(id: number) {
    await apiRequest(`/measurements/${id}`, { method: 'DELETE' })
    await loadData()
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault()
    if (!importFile) return
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const fd = new FormData()
      fd.append('file', importFile)
      const res = await apiRequest<{ imported: number; rejected_count: number }>(
        '/measurements/import',
        { method: 'POST', body: fd }
      )
      setStatusMsg(
        `Importación completada: ${res.imported} mediciones guardadas, ${res.rejected_count} rechazadas por validación.`
      )
      setImportFile(null)
      await loadData()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al importar archivo.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">
          Registro de Concentraciones de Contaminantes (RF-04)
        </h1>
        <p className="text-sm text-slate-600">
          Captura manual, importación CSV/Excel, corrección y validación contra rangos configurables para PM2.5, PM10, NO₂, SO₂, CO y O₃.
        </p>
      </div>

      {hasRole('admin', 'tecnico') && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:col-span-8"
          >
            <h2 className="font-display text-sm font-bold text-[#0F2942]">
              Captura manual de medición (RF-04.7)
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                value={form.station_id}
                onChange={(e) => setForm({ ...form, station_id: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>

              <select
                value={form.pollutant}
                onChange={(e) => {
                  const p = e.target.value as PollutantCode
                  setForm({ ...form, pollutant: p, unit: p === 'CO' ? 'ppm' : 'ug/m3' })
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {POLLUTANTS.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </select>

              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Valor"
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: e.target.value })}
                  className="w-2/3 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value as 'ug/m3' | 'ppm' })}
                  className="w-1/3 rounded-lg border border-slate-300 px-1.5 py-2 text-xs"
                >
                  <option value="ug/m3">µg/m³</option>
                  <option value="ppm">ppm</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="datetime-local"
                required
                value={form.measured_at}
                onChange={(e) => setForm({ ...form, measured_at: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Notas / observación opcional"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs sm:col-span-2"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar medición
            </button>
          </form>

          <form
            onSubmit={handleImport}
            className="flex flex-col justify-between space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:col-span-4"
          >
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F2942]">
                Importación masiva CSV / Excel (RF-04.8)
              </h2>
              <p className="mt-1 text-[11px] text-slate-500">
                Columnas: <code>station_code, pollutant, value, unit, measured_at</code>
              </p>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                required
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="mt-3 w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-2.5 py-1.5 file:text-xs file:font-semibold"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c6077]"
            >
              <Upload className="h-3.5 w-3.5" />
              Subir archivo de mediciones
            </button>
          </form>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Filtros y tabla */}
      <div className="rounded-xl border border-[#DCE4ED] bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <select
            value={filterPol}
            onChange={(e) => setFilterPol(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">Todos los contaminantes</option>
            {POLLUTANTS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
          <select
            value={filterStation}
            onChange={(e) => setFilterStation(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">Todas las estaciones</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
          <span className="ml-auto text-xs text-slate-500">
            Mostrando {measurements.length} registros recientes
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Fecha / Hora</th>
                <th className="px-4 py-2.5 font-semibold">Estación</th>
                <th className="px-4 py-2.5 font-semibold">Contaminante</th>
                <th className="px-4 py-2.5 font-semibold">Concentración</th>
                <th className="px-4 py-2.5 font-semibold">Origen</th>
                {hasRole('admin', 'tecnico') && (
                  <th className="px-4 py-2.5 text-right font-semibold">Corregir</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {measurements.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2 font-mono-num text-[11px] text-slate-600">
                    {m.measured_at.slice(0, 16).replace('T', ' ')}
                  </td>
                  <td className="px-4 py-2">
                    <span className="font-mono-num font-semibold text-[#0F2942]">
                      {m.station_code}
                    </span>{' '}
                    <span className="text-slate-600">{m.station_name}</span>
                  </td>
                  <td className="px-4 py-2 font-bold text-[#0E7490]">{m.pollutant}</td>
                  <td className="px-4 py-2 font-mono-num font-semibold">
                    {editingId === m.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="0.01"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-20 rounded border border-cyan-500 px-1.5 py-0.5 text-xs"
                        />
                        <button
                          onClick={() => handleSaveEdit(m.id)}
                          className="rounded bg-emerald-600 p-1 text-white"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="rounded bg-slate-200 p-1 text-slate-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      `${m.value} ${formatUnit(m.unit)}`
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      {m.source}
                    </span>
                  </td>
                  {hasRole('admin', 'tecnico') && (
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          onClick={() => {
                            setEditingId(m.id)
                            setEditValue(String(m.value))
                          }}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          title="Editar valor"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(m.id)}
                          className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
