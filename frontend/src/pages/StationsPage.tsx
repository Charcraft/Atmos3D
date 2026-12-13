import React, { useEffect, useState } from 'react'
import { History, Plus, Power, Radio, Trash2 } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { formatUnit } from '../lib/colors'
import { useAuth } from '../context/AuthContext'
import type { Station, StudyZone } from '../types'
import { Map2DView } from '../components/Map2DView'

interface StationHistoryData {
  station: Station
  measurements: {
    id: number
    pollutant: string
    value: number
    unit: string
    measured_at: string
    source: string
  }[]
  meteorology: {
    id: number
    temperature_c: number
    wind_speed_ms: number
    wind_speed_kmh: number
    wind_direction_deg: number
    wind_cardinal: string
    observed_at: string
  }[]
}

export function StationsPage() {
  const { hasRole } = useAuth()
  const [stations, setStations] = useState<Station[]>([])
  const [zones, setZones] = useState<StudyZone[]>([])
  const [history, setHistory] = useState<StationHistoryData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    location: '',
    latitude: '16.7520',
    longitude: '-93.1150',
    elevation_msnm: '530',
  })

  async function loadAll() {
    const [st, zn] = await Promise.all([
      apiRequest<Station[]>('/stations'),
      apiRequest<StudyZone[]>('/geography/zones'),
    ])
    setStations(st)
    setZones(zn)
  }

  useEffect(() => {
    loadAll()
  }, [])

  async function openHistory(stationId: number) {
    const h = await apiRequest<StationHistoryData>(`/stations/${stationId}/history?limit=40`)
    setHistory(h)
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setMsg(null)
    try {
      await apiRequest('/stations', {
        method: 'POST',
        body: JSON.stringify({
          code: form.code,
          name: form.name,
          description: form.description || null,
          location: form.location,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          elevation_msnm: Number(form.elevation_msnm),
        }),
      })
      setMsg(`Estación ${form.code.toUpperCase()} registrada.`)
      setForm({
        code: '',
        name: '',
        description: '',
        location: '',
        latitude: '16.7520',
        longitude: '-93.1150',
        elevation_msnm: '530',
      })
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar estación.')
    }
  }

  async function toggleStation(id: number) {
    await apiRequest(`/stations/${id}/toggle`, { method: 'PATCH' })
    await loadAll()
  }

  async function deleteStation(id: number) {
    if (!confirm('¿Eliminar esta estación y su historial asociado?')) return
    await apiRequest(`/stations/${id}`, { method: 'DELETE' })
    if (history?.station.id === id) setHistory(null)
    await loadAll()
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">
          Estaciones de Monitoreo Atmosférico (RF-03)
        </h1>
        <p className="text-sm text-slate-600">
          Administración de estaciones, coordenadas, elevación, estado operativo e historial detallado.
        </p>
      </div>

      {/* Mapa de todas las estaciones (RF-03.7) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0F2942]">
              Red geográfica de estaciones ({stations.length})
            </h2>
            <span className="text-xs text-slate-500">
              Haz clic en un marcador para consultar su historial
            </span>
          </div>
          <Map2DView
            stations={stations}
            zones={zones}
            heightClass="h-[400px]"
            onStationClick={(id) => openHistory(id)}
          />
        </div>

        {/* Formulario nueva estación (solo Admin) */}
        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-4">
          <div className="flex items-center gap-2 text-[#0F2942]">
            <Radio className="h-4 w-4 text-[#0E7490]" />
            <h2 className="font-display text-base font-bold">Registrar nueva estación</h2>
          </div>

          {!hasRole('admin') ? (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              Solo el rol <strong>Administrador</strong> puede crear, editar o desactivar estaciones.
              Puedes consultar la tabla y el historial de cada estación abajo.
            </p>
          ) : (
            <form onSubmit={handleCreate} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Código (ej. EST-TGZ-11)"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  step="0.1"
                  placeholder="Elevación m.s.n.m."
                  value={form.elevation_msnm}
                  onChange={(e) => setForm({ ...form, elevation_msnm: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <input
                required
                placeholder="Nombre de la estación"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                required
                placeholder="Ubicación / dirección"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  step="0.0001"
                  placeholder="Latitud"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                <input
                  required
                  type="number"
                  step="0.0001"
                  placeholder="Longitud"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Descripción de la estación"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              {error && <p className="text-xs text-red-600">{error}</p>}
              {msg && <p className="text-xs text-emerald-700">{msg}</p>}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
              >
                <Plus className="h-3.5 w-3.5" />
                Guardar estación
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Tabla de estaciones */}
      <div className="overflow-x-auto rounded-xl border border-[#DCE4ED] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Código</th>
              <th className="px-4 py-3 font-semibold">Estación / Ubicación</th>
              <th className="px-4 py-3 font-semibold">Coordenadas</th>
              <th className="px-4 py-3 font-semibold">Elevación</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stations.map((st) => (
              <tr key={st.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5 font-mono-num font-bold text-[#0F2942]">{st.code}</td>
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-slate-900">{st.name}</p>
                  <p className="text-[11px] text-slate-500">{st.location}</p>
                </td>
                <td className="px-4 py-2.5 font-mono-num text-slate-600">
                  {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                </td>
                <td className="px-4 py-2.5 font-mono-num font-medium">
                  {st.elevation_msnm} m.s.n.m.
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      st.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {st.is_active ? 'Activa' : 'Inactiva'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      onClick={() => openHistory(st.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-[#0E7490] hover:bg-cyan-50"
                    >
                      <History className="h-3 w-3" />
                      Historial
                    </button>
                    {hasRole('admin') && (
                      <>
                        <button
                          onClick={() => toggleStation(st.id)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title={st.is_active ? 'Desactivar estación' : 'Activar estación'}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => deleteStation(st.id)}
                          className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Eliminar estación"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Historial de estación seleccionada (RF-03.5) */}
      {history && (
        <div className="rounded-xl border border-cyan-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F2942]">
                Historial de estación: {history.station.name} ({history.station.code})
              </h2>
              <p className="text-xs text-slate-500">
                {history.station.description || history.station.location}
              </p>
            </div>
            <button
              onClick={() => setHistory(null)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600"
            >
              Cerrar historial
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-bold text-slate-700">
                Últimas mediciones de contaminantes ({history.measurements.length})
              </h3>
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr>
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Contaminante</th>
                      <th className="px-3 py-2">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.measurements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-1.5 font-mono-num text-[11px]">
                          {m.measured_at.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-3 py-1.5 font-semibold">{m.pollutant}</td>
                        <td className="px-3 py-1.5 font-mono-num">
                          {m.value} {formatUnit(m.unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold text-slate-700">
                Últimas observaciones meteorológicas ({history.meteorology.length})
              </h3>
              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr>
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Temp.</th>
                      <th className="px-3 py-2">Viento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.meteorology.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-1.5 font-mono-num text-[11px]">
                          {r.observed_at.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="px-3 py-1.5 font-mono-num">{r.temperature_c} °C</td>
                        <td className="px-3 py-1.5 font-mono-num">
                          {r.wind_speed_ms} m/s · {r.wind_direction_deg}° ({r.wind_cardinal})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
