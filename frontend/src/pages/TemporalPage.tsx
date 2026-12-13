import { useEffect, useState } from 'react'
import { Calendar, GitCompare } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../lib/api'
import { formatUnit, POLLUTANTS } from '../lib/colors'
import type { PollutantCode, Station } from '../types'

interface TemporalPayload {
  pollutant: string
  unit: string
  granularity: string
  summary: { count: number; avg: number; max: number; min: number }
  series: { period: string; avg: number; max: number; min: number; count: number; risk_level: string }[]
}

interface ComparePayload {
  pollutant: string
  unit: string
  dates: string[]
  date_summaries: { date: string; count: number; avg: number | null; max: number | null; min: number | null; risk_level: string }[]
  by_station: {
    station_code: string
    station_name: string
    values: Record<string, number | null>
    delta: number | null
    delta_pct: number | null
  }[]
}

const COMPARE_COLORS = ['#0F2942', '#0E7490', '#EA580C', '#7E22CE']

export function TemporalPage() {
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month' | 'year'>('day')
  const [stationId, setStationId] = useState<string>('')
  const [stations, setStations] = useState<Station[]>([])
  const [temporal, setTemporal] = useState<TemporalPayload | null>(null)

  const [availableDates, setAvailableDates] = useState<string[]>([])
  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [comparison, setComparison] = useState<ComparePayload | null>(null)

  useEffect(() => {
    apiRequest<Station[]>('/stations').then(setStations)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams({ pollutant, granularity })
    if (stationId) params.set('station_id', stationId)
    apiRequest<TemporalPayload>(`/analysis/temporal?${params.toString()}`).then(setTemporal)
  }, [pollutant, granularity, stationId])

  useEffect(() => {
    apiRequest<{ dates: string[] }>(
      `/analysis/available-dates?pollutant=${encodeURIComponent(pollutant)}`
    ).then((res) => {
      setAvailableDates(res.dates)
      if (res.dates.length >= 3) {
        // Por defecto compara 3 fechas representativas (hoy, hace ~7 días y hace ~15 días)
        const picks = [res.dates[Math.min(14, res.dates.length - 1)], res.dates[Math.min(7, res.dates.length - 1)], res.dates[0]]
        setSelectedDates(Array.from(new Set(picks)))
      } else if (res.dates.length >= 2) {
        setSelectedDates([res.dates[1], res.dates[0]])
      }
    })
  }, [pollutant])

  useEffect(() => {
    if (selectedDates.length < 2) {
      setComparison(null)
      return
    }
    const q = new URLSearchParams({
      pollutant,
      dates: selectedDates.join(','),
    })
    apiRequest<ComparePayload>(`/analysis/compare?${q.toString()}`).then(setComparison)
  }, [pollutant, selectedDates])

  function toggleDate(d: string) {
    setSelectedDates((prev) => {
      if (prev.includes(d)) {
        return prev.length > 2 ? prev.filter((x) => x !== d) : prev
      }
      if (prev.length >= 4) return [...prev.slice(1), d]
      return [...prev, d].sort()
    })
  }

  const barData =
    comparison?.by_station.map((row) => {
      const obj: Record<string, string | number | null> = { station: row.station_code }
      comparison.dates.forEach((d) => {
        obj[d] = row.values[d] ?? 0
      })
      return obj
    }) || []

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Análisis y Comparación Temporal (RF-08)
          </h1>
          <p className="text-sm text-slate-600">
            Consulta evolutiva por día, semana, mes o año, y comparación directa entre dos o más fechas.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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

          <select
            value={stationId}
            onChange={(e) => setStationId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">Todas las estaciones</option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
            {(
              [
                ['day', 'Día'],
                ['week', 'Semana'],
                ['month', 'Mes'],
                ['year', 'Año'],
              ] as const
            ).map(([g, label]) => (
              <button
                key={g}
                onClick={() => setGranularity(g)}
                className={`rounded-md px-2.5 py-1 font-semibold ${
                  granularity === g ? 'bg-[#0F2942] text-white' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Serie temporal RF-08.1 */}
      {temporal && (
        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#0F2942]">
              <Calendar className="h-4 w-4 text-[#0E7490]" />
              <h2 className="font-display text-base font-bold">
                Evolución de {temporal.pollutant} ({formatUnit(temporal.unit)}) por{' '}
                {({ day: 'día', week: 'semana', month: 'mes', year: 'año' } as Record<string, string>)[
                  temporal.granularity
                ] ?? temporal.granularity}
              </h2>
            </div>
            <div className="flex gap-4 font-mono-num text-xs text-slate-600">
              <span>Prom: <strong>{temporal.summary.avg}</strong></span>
              <span>Máx: <strong className="text-red-700">{temporal.summary.max}</strong></span>
              <span>Mín: <strong className="text-emerald-700">{temporal.summary.min}</strong></span>
              <span>Registros: <strong>{temporal.summary.count}</strong></span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={temporal.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line isAnimationActive={false} type="monotone" dataKey="max" name="Máximo" stroke="#DC2626" strokeWidth={2} dot={false} />
                <Line isAnimationActive={false} type="monotone" dataKey="avg" name="Promedio" stroke="#0E7490" strokeWidth={2.5} />
                <Line isAnimationActive={false} type="monotone" dataKey="min" name="Mínimo" stroke="#15803D" strokeWidth={1.8} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Comparación entre 2 o más fechas (RF-08.2) */}
      <div className="space-y-4 rounded-xl border border-[#DCE4ED] bg-white p-4">
        <div className="flex items-center gap-2 text-[#0F2942]">
          <GitCompare className="h-4 w-4 text-[#0E7490]" />
          <h2 className="font-display text-base font-bold">
            Comparación entre dos o más fechas (selecciona de 2 a 4 fechas)
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {availableDates.slice(0, 20).map((d) => {
            const active = selectedDates.includes(d)
            return (
              <button
                key={d}
                onClick={() => toggleDate(d)}
                className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-medium transition ${
                  active
                    ? 'bg-[#0E7490] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0E7490]'
                }`}
              >
                {d}
              </button>
            )
          })}
        </div>

        {comparison && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {comparison.date_summaries.map((ds, idx) => (
                <div
                  key={ds.date}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-[#0F2942]">{ds.date}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: COMPARE_COLORS[idx % COMPARE_COLORS.length] }}
                    />
                  </div>
                  <p className="mt-2 font-mono-num text-lg font-bold text-[#0F2942]">
                    {ds.avg ?? 'N/D'} {formatUnit(comparison.unit)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Máx: {ds.max ?? '-'} · Mín: {ds.min ?? '-'} · {ds.risk_level}
                  </p>
                </div>
              ))}
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="station" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  {comparison.dates.map((d, idx) => (
                    <Bar
                      key={d}
                      isAnimationActive={false}
                      dataKey={d}
                      name={d}
                      fill={COMPARE_COLORS[idx % COMPARE_COLORS.length]}
                      radius={[3, 3, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Estación</th>
                    {comparison.dates.map((d) => (
                      <th key={d} className="px-3 py-2 font-mono-num font-semibold">
                        {d}
                      </th>
                    ))}
                    <th className="px-3 py-2 font-semibold">Variación ({comparison.dates[0]} → {comparison.dates[comparison.dates.length - 1]})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comparison.by_station.map((row) => (
                    <tr key={row.station_code}>
                      <td className="px-3 py-2 font-semibold text-[#0F2942]">
                        {row.station_code} · <span className="font-normal text-slate-600">{row.station_name}</span>
                      </td>
                      {comparison.dates.map((d) => (
                        <td key={d} className="px-3 py-2 font-mono-num">
                          {row.values[d] ?? '—'}
                        </td>
                      ))}
                      <td className="px-3 py-2 font-mono-num font-bold">
                        {row.delta !== null ? (
                          <span className={row.delta > 0 ? 'text-red-600' : 'text-emerald-700'}>
                            {row.delta > 0 ? '+' : ''}
                            {row.delta} ({row.delta_pct !== null ? `${row.delta_pct > 0 ? '+' : ''}${row.delta_pct}%` : '—'})
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
