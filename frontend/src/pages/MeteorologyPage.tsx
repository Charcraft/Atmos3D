import React, { useEffect, useState } from 'react'
import { Plus, Thermometer, Wind } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../lib/api'
import { POLLUTANTS } from '../lib/colors'
import { useAuth } from '../context/AuthContext'
import type { MeteorologyRecord, PollutantCode, Station } from '../types'

interface CorrelationData {
  pollutant: string
  paired_count: number
  pearson_temperature: number | null
  pearson_wind_speed: number | null
  interpretation: string[]
  wind_rose: {
    direction: string
    count: number
    avg_wind_ms: number
    avg_pollutant: number
  }[]
  points: {
    station_code: string
    pollutant_value: number
    temperature_c: number
    wind_speed_ms: number
    wind_cardinal: string
  }[]
}

export function MeteorologyPage() {
  const { hasRole } = useAuth()
  const [records, setRecords] = useState<MeteorologyRecord[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [correlation, setCorrelation] = useState<CorrelationData | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const [form, setForm] = useState({
    station_id: '',
    temperature_c: '28.5',
    wind_speed: '2.4',
    wind_speed_unit: 'm/s' as 'm/s' | 'km/h',
    wind_direction_deg: '45',
    observed_at: '2026-11-29T14:00',
    notes: '',
  })

  async function loadAll() {
    const [recs, st, corr] = await Promise.all([
      apiRequest<MeteorologyRecord[]>('/meteorology?limit=80'),
      apiRequest<Station[]>('/stations'),
      apiRequest<CorrelationData>(`/meteorology/correlation?pollutant=${encodeURIComponent(pollutant)}`),
    ])
    setRecords(recs)
    setStations(st)
    setCorrelation(corr)
    if (!form.station_id && st.length > 0) {
      setForm((prev) => ({ ...prev, station_id: String(st[0].id) }))
    }
  }

  useEffect(() => {
    loadAll()
  }, [pollutant])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setErr(null)
    try {
      await apiRequest('/meteorology', {
        method: 'POST',
        body: JSON.stringify({
          station_id: Number(form.station_id),
          temperature_c: Number(form.temperature_c),
          wind_speed: Number(form.wind_speed),
          wind_speed_unit: form.wind_speed_unit,
          wind_direction_deg: Number(form.wind_direction_deg),
          observed_at: new Date(form.observed_at).toISOString(),
          notes: form.notes || null,
        }),
      })
      setMsg('Observación meteorológica registrada.')
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al registrar datos.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Variables Meteorológicas y Relación con Contaminantes (RF-05)
          </h1>
          <p className="text-sm text-slate-600">
            Registro de temperatura (°C), velocidad y dirección del viento, historial y correlación estadística.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Correlacionar con:</span>
          <select
            value={pollutant}
            onChange={(e) => setPollutant(e.target.value as PollutantCode)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
          >
            {POLLUTANTS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Correlación RF-05.7 */}
      {correlation && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F2942]">
                Dispersión: Velocidad del viento (m/s) vs {pollutant}
              </h2>
              <span className="rounded bg-cyan-50 px-2 py-0.5 font-mono-num text-xs font-bold text-[#0E7490]">
                r = {correlation.pearson_wind_speed ?? 'N/D'}
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="wind_speed_ms"
                    name="Viento"
                    unit=" m/s"
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="pollutant_value"
                    name={pollutant}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter isAnimationActive={false} data={correlation.points} fill="#0E7490" fillOpacity={0.65} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1 text-xs text-slate-600">
              {correlation.interpretation.map((line, i) => (
                <p key={i}>• {line}</p>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:col-span-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#0F2942]">
                Dirección del viento (Rosa cardinal) vs {pollutant} promedio
              </h2>
              <span className="rounded bg-amber-50 px-2 py-0.5 font-mono-num text-xs font-bold text-amber-800">
                r(Temp) = {correlation.pearson_temperature ?? 'N/D'}
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={correlation.wind_rose}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="direction" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    isAnimationActive={false}
                    dataKey="avg_pollutant"
                    name={`${pollutant} prom.`}
                    fill="#0F2942"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500">
              Basado en {correlation.paired_count} observaciones emparejadas estación-hora.
            </p>
          </div>
        </div>
      )}

      {/* Formulario registro meteorológico */}
      {hasRole('admin', 'tecnico') && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4"
        >
          <div className="flex items-center gap-2 text-[#0F2942]">
            <Wind className="h-4 w-4 text-[#0E7490]" />
            <h2 className="font-display text-sm font-bold">
              Registrar observación meteorológica (RF-05.1 a RF-05.5)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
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

            <div className="relative">
              <Thermometer className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="number"
                step="0.1"
                required
                placeholder="Temp. °C"
                value={form.temperature_c}
                onChange={(e) => setForm({ ...form, temperature_c: e.target.value })}
                className="w-full rounded-lg border border-slate-300 py-2 pr-2 pl-7 text-xs"
              />
            </div>

            <div className="flex gap-1">
              <input
                type="number"
                step="0.1"
                required
                placeholder="Velocidad"
                value={form.wind_speed}
                onChange={(e) => setForm({ ...form, wind_speed: e.target.value })}
                className="w-2/3 rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
              <select
                value={form.wind_speed_unit}
                onChange={(e) =>
                  setForm({ ...form, wind_speed_unit: e.target.value as 'm/s' | 'km/h' })
                }
                className="w-1/3 rounded-lg border border-slate-300 px-1 py-2 text-xs"
              >
                <option value="m/s">m/s</option>
                <option value="km/h">km/h</option>
              </select>
            </div>

            <input
              type="number"
              min={0}
              max={360}
              step="1"
              required
              placeholder="Dirección (° 0-360)"
              value={form.wind_direction_deg}
              onChange={(e) => setForm({ ...form, wind_direction_deg: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />

            <input
              type="datetime-local"
              required
              value={form.observed_at}
              onChange={(e) => setForm({ ...form, observed_at: e.target.value })}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
            >
              <Plus className="h-3.5 w-3.5" />
              Guardar
            </button>
          </div>

          {msg && <p className="text-xs text-emerald-700">{msg}</p>}
          {err && <p className="text-xs text-red-600">{err}</p>}
        </form>
      )}

      {/* Historial meteorológico (RF-05.6) */}
      <div className="overflow-x-auto rounded-xl border border-[#DCE4ED] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Fecha / Hora</th>
              <th className="px-4 py-2.5 font-semibold">Estación</th>
              <th className="px-4 py-2.5 font-semibold">Temperatura</th>
              <th className="px-4 py-2.5 font-semibold">Velocidad viento</th>
              <th className="px-4 py-2.5 font-semibold">Dirección</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2 font-mono-num text-[11px]">
                  {r.observed_at.slice(0, 16).replace('T', ' ')}
                </td>
                <td className="px-4 py-2">
                  <span className="font-mono-num font-bold text-[#0F2942]">{r.station_code}</span>{' '}
                  {r.station_name}
                </td>
                <td className="px-4 py-2 font-mono-num font-semibold">{r.temperature_c} °C</td>
                <td className="px-4 py-2 font-mono-num">
                  {r.wind_speed_ms} m/s ({r.wind_speed_kmh} km/h)
                </td>
                <td className="px-4 py-2 font-mono-num">
                  {r.wind_direction_deg}° ·{' '}
                  <span className="rounded bg-cyan-50 px-1.5 py-0.5 font-bold text-[#0E7490]">
                    {r.wind_cardinal}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
