import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  Map as MapIcon,
  Radio,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { apiRequest } from '../lib/api'
import { formatUnit, POLLUTANTS } from '../lib/colors'
import type { PollutantCode, SpatialMapResult, StudyZone } from '../types'
import { Map2DView } from '../components/Map2DView'

interface DashboardData {
  pollutant: PollutantCode
  unit: string
  counts: {
    total_stations: number
    active_stations: number
    total_measurements: number
    total_meteorology: number
    total_zones: number
    total_geo_points: number
    total_dems: number
  }
  current_kpis: {
    avg: number
    max: number
    min: number
    critical_stations: number
    worst_station: {
      station_code: string
      station_name: string
      value: number
      unit: string
      classification: { level: string; color: string }
    } | null
  }
  latest_by_station: {
    station_id: number
    station_code: string
    station_name: string
    elevation_msnm: number
    value: number
    unit: string
    measured_at: string
    classification: { level: string; color: string; code: string }
  }[]
  trend_14d: { date: string; avg: number; max: number; min: number }[]
}

export function DashboardPage() {
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [overview, setOverview] = useState<DashboardData | null>(null)
  const [spatial, setSpatial] = useState<SpatialMapResult | null>(null)
  const [zones, setZones] = useState<StudyZone[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      apiRequest<DashboardData>(`/analysis/dashboard?pollutant=${encodeURIComponent(pollutant)}`),
      apiRequest<SpatialMapResult>(
        `/interpolation/map?pollutant=${encodeURIComponent(pollutant)}&method=kriging&grid_size=32`
      ),
      apiRequest<StudyZone[]>('/geography/zones'),
    ])
      .then(([ov, sp, zn]) => {
        setOverview(ov)
        setSpatial(sp)
        setZones(zn)
      })
      .finally(() => setLoading(false))
  }, [pollutant])

  return (
    <div className="space-y-5">
      {/* Barra superior con selector de contaminante y acciones clave */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Observatorio Atmosférico Regional
          </h1>
          <p className="text-sm text-slate-600">
            Superficie interpolada (Kriging Ordinario) y lecturas reales en tiempo de monitoreo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {POLLUTANTS.map((p) => (
            <button
              key={p.code}
              onClick={() => setPollutant(p.code)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                pollutant === p.code
                  ? 'bg-[#0F2942] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#0E7490]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs clave */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Promedio regional ({overview.pollutant})</span>
              <Activity className="h-4 w-4 text-[#0E7490]" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-bold text-[#0F2942]">
              {overview.current_kpis.avg}{' '}
              <span className="text-sm font-normal text-slate-500">{formatUnit(overview.unit)}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mín: {overview.current_kpis.min} · Máx: {overview.current_kpis.max}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Estación más crítica</span>
              <AlertTriangle className="h-4 w-4 text-orange-600" />
            </div>
            <p className="mt-2 truncate font-display text-lg font-bold text-[#0F2942]">
              {overview.current_kpis.worst_station?.station_name ?? 'Sin datos'}
            </p>
            {overview.current_kpis.worst_station && (
              <p
                className="mt-1 font-mono-num text-xs font-semibold"
                style={{ color: overview.current_kpis.worst_station.classification.color }}
              >
                {overview.current_kpis.worst_station.value}{' '}
                {formatUnit(overview.current_kpis.worst_station.unit)} ·{' '}
                {overview.current_kpis.worst_station.classification.level}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Estaciones activas</span>
              <Radio className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-bold text-[#0F2942]">
              {overview.counts.active_stations}
              <span className="text-sm font-normal text-slate-400">
                {' '}
                / {overview.counts.total_stations}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {overview.counts.total_zones} zonas · {overview.counts.total_dems} DEM 3D
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Registros en BD</span>
              <TrendingUp className="h-4 w-4 text-[#0E7490]" />
            </div>
            <p className="mt-2 font-mono-num text-2xl font-bold text-[#0F2942]">
              {overview.counts.total_measurements.toLocaleString('es-MX')}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              +{overview.counts.total_meteorology} observaciones meteorológicas
            </p>
          </div>
        </div>
      )}

      {/* Mapa principal + Ranking lateral */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F2942]">
                Mapa rápido de {pollutant} (Kriging Ordinario)
              </h2>
              <p className="text-xs text-slate-500">
                Pines con borde oscuro = medición real · Superficie continua = estimación espacial
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to="/mapa"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c6077]"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Abrir mapa completo
              </Link>
              <Link
                to="/terreno-3d"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F2942] px-3 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
              >
                <Box className="h-3.5 w-3.5" />
                Ver en 3D
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="flex h-[430px] items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
              Calculando interpolación espacial...
            </div>
          ) : (
            <Map2DView spatial={spatial} zones={zones} heightClass="h-[430px]" showContours />
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F2942]">
              Estaciones con mayor {pollutant}
            </h2>
            <p className="text-xs text-slate-500">Última lectura real registrada por estación</p>

            <div className="mt-3 max-h-[370px] space-y-2 overflow-y-auto pr-1">
              {overview?.latest_by_station.map((st, idx) => (
                <div
                  key={st.station_id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-semibold text-[#0F2942]">
                      {idx + 1}. {st.station_name}
                    </p>
                    <p className="font-mono-num text-[11px] text-slate-500">
                      {st.station_code} · {st.elevation_msnm} m.s.n.m.
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono-num text-sm font-bold text-[#0F2942]">
                      {st.value} {formatUnit(st.unit)}
                    </p>
                    <span
                      className="inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: st.classification.color }}
                    >
                      {st.classification.level}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Link
            to="/comparacion"
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
          >
            Comparar fechas y evolución histórica
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Gráfica de tendencia 14 días */}
      {overview && overview.trend_14d.length > 0 && (
        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F2942]">
                Tendencia reciente de {pollutant} (últimos 14 días)
              </h2>
              <p className="text-xs text-slate-500">
                Promedio diario vs pico máximo registrado en la red de estaciones
              </p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.trend_14d}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="max"
                  name="Máximo"
                  stroke="#DC2626"
                  fill="#FEE2E2"
                  strokeWidth={2}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="avg"
                  name="Promedio"
                  stroke="#0E7490"
                  fill="#CFFAFE"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
