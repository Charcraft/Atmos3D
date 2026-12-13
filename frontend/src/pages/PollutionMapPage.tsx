import { useEffect, useRef, useState } from 'react'
import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'
import {
  AlertTriangle,
  Calculator,
  Download,
  FileDown,
  Flame,
  Info,
  Layers,
  RefreshCw,
} from 'lucide-react'
import { apiDownloadFile, apiRequest } from '../lib/api'
import { type ColorScaleId, formatUnit, POLLUTANTS, scaleCssGradient } from '../lib/colors'
import type { PollutantCode, SpatialMapResult, StudyZone } from '../types'
import { Map2DView } from '../components/Map2DView'

export function PollutionMapPage() {
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [method, setMethod] = useState<'kriging' | 'idw'>('kriging')
  const [power, setPower] = useState(2.0)
  const [variogramModel, setVariogramModel] = useState<'spherical' | 'exponential' | 'gaussian'>(
    'spherical'
  )
  const [aggregation, setAggregation] = useState<'latest' | 'avg' | 'max'>('latest')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [colorScale, setColorScale] = useState<ColorScaleId>('ica')

  const [layerMode, setLayerMode] = useState<'interpolation' | 'heatmap' | 'variance'>(
    'interpolation'
  )
  const [showContours, setShowContours] = useState(true)
  const [showGradient, setShowGradient] = useState(true)
  const [showHotspots, setShowHotspots] = useState(true)
  const [opacity, setOpacity] = useState(0.68)

  const [spatial, setSpatial] = useState<SpatialMapResult | null>(null)
  const [zones, setZones] = useState<StudyZone[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const mapExportRef = useRef<HTMLDivElement | null>(null)

  async function loadMap() {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        pollutant,
        method,
        power: String(power),
        variogram_model: variogramModel,
        aggregation,
        grid_size: '42',
      })
      if (startDate) params.set('start_date', `${startDate}T00:00:00Z`)
      if (endDate) params.set('end_date', `${endDate}T23:59:59Z`)

      const [sp, zn] = await Promise.all([
        apiRequest<SpatialMapResult>(`/interpolation/map?${params.toString()}`),
        apiRequest<StudyZone[]>('/geography/zones'),
      ])
      setSpatial(sp)
      setZones(zn)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar mapa.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMap()
  }, [pollutant, method, power, variogramModel, aggregation])

  async function exportMapPNG() {
    if (!mapExportRef.current) return
    setExporting(true)
    try {
      const canvas = await html2canvas(mapExportRef.current, {
        useCORS: true,
        allowTaint: false,
        scale: 2,
      })
      const a = document.createElement('a')
      a.href = canvas.toDataURL('image/png')
      a.download = `mapa_${pollutant}_${method}.png`
      a.click()
    } finally {
      setExporting(false)
    }
  }

  async function exportMapPDF() {
    if (!mapExportRef.current || !spatial) return
    setExporting(true)
    try {
      const canvas = await html2canvas(mapExportRef.current, {
        useCORS: true,
        allowTaint: false,
        scale: 2,
      })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(15)
      pdf.setTextColor(15, 41, 66)
      pdf.text(`Atmos3D · Mapa de Contaminación (${pollutant}) — ${spatial.math_details.method}`, 14, 15)
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(9)
      pdf.setTextColor(71, 85, 105)
      pdf.text(spatial.estimation_disclaimer, 14, 21, { maxWidth: 268 })
      pdf.addImage(imgData, 'PNG', 14, 30, 268, 138)
      pdf.setFontSize(8.5)
      pdf.text(
        `Real Máx: ${spatial.real_stats.max} ${formatUnit(spatial.unit)} | Prom: ${spatial.real_stats.avg} | Estimado Máx: ${spatial.estimated_stats.max} | ||∇C|| máx: ${spatial.estimated_stats.max_gradient_per_km} /km`,
        14,
        176
      )
      pdf.text(
        'UPChiapas · Cálculo de Varias Variables 4C · Carlos de Jesús Martínez Pineda (253432) y Carlos Alarcón Valencia',
        14,
        184
      )
      pdf.save(`mapa_contaminacion_${pollutant}_${method}.pdf`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Mapas de Contaminación e Identificación de Zonas Críticas
          </h1>
          <p className="text-sm text-slate-600">
            Interpolación espacial IDW y Kriging Ordinario, curvas de nivel, gradiente ∇C(x,y) y mapa de calor.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportMapPNG}
            disabled={exporting || !spatial}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar PNG
          </button>
          <button
            onClick={exportMapPDF}
            disabled={exporting || !spatial}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c] disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            Exportar Mapa PDF
          </button>
          <button
            onClick={() =>
              apiDownloadFile(
                `/reports/critical-zones?pollutant=${encodeURIComponent(pollutant)}&method=${method}&format=pdf`,
                `zonas_criticas_${pollutant}.pdf`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c6077]"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Reporte Zonas Críticas PDF
          </button>
        </div>
      </div>

      {/* Barra de controles */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Contaminante</label>
          <select
            value={pollutant}
            onChange={(e) => setPollutant(e.target.value as PollutantCode)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            {POLLUTANTS.map((p) => (
              <option key={p.code} value={p.code}>
                {p.label} ({p.unit})
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Método de interpolación
          </label>
          <select
            value={method}
            onChange={(e) => {
              const m = e.target.value as 'kriging' | 'idw'
              setMethod(m)
              if (m === 'idw' && layerMode === 'variance') setLayerMode('interpolation')
            }}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="kriging">Kriging Ordinario (Lagrange μ)</option>
            <option value="idw">IDW (Distancia Inversa)</option>
          </select>
        </div>

        {method === 'idw' ? (
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Potencia IDW (p = {power})
            </label>
            <input
              type="range"
              min={1}
              max={4}
              step={0.5}
              value={power}
              onChange={(e) => setPower(Number(e.target.value))}
              className="mt-2 w-full accent-[#0E7490]"
            />
          </div>
        ) : (
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Modelo de variograma
            </label>
            <select
              value={variogramModel}
              onChange={(e) =>
                setVariogramModel(e.target.value as 'spherical' | 'exponential' | 'gaussian')
              }
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            >
              <option value="spherical">Esférico</option>
              <option value="exponential">Exponencial</option>
              <option value="gaussian">Gaussiano</option>
            </select>
          </div>
        )}

        <div className="lg:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Escala de color</label>
          <select
            value={colorScale}
            onChange={(e) => setColorScale(e.target.value as ColorScaleId)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="ica">Semáforo ICA (Umbrales)</option>
            <option value="viridis">Viridis (Científica)</option>
            <option value="magma">Magma (Alta intensidad)</option>
            <option value="thermal">Térmica ambiental</option>
          </select>
        </div>

        <div className="lg:col-span-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Vista</label>
          <select
            value={aggregation}
            onChange={(e) => setAggregation(e.target.value as 'latest' | 'avg' | 'max')}
            className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
          >
            <option value="latest">Última</option>
            <option value="avg">Promedio</option>
            <option value="max">Máximo</option>
          </select>
        </div>

        <div className="flex min-w-0 items-end gap-1.5 lg:col-span-3">
          <div className="min-w-0 flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Filtro fechas</label>
            <div className="grid grid-cols-2 gap-1">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-w-0 w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs"
                title="Fecha inicio"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-w-0 w-full rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs"
                title="Fecha fin"
              />
            </div>
          </div>
          <button
            onClick={loadMap}
            className="shrink-0 rounded-lg bg-[#0E7490] p-2 text-white hover:bg-[#0c6077]"
            title="Aplicar filtro de fechas"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Aviso obligatorio RF-06: Mediciones reales vs Estimación interpolada */}
      {spatial && (
        <div className="flex items-start gap-3 rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-xs text-cyan-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7490]" />
          <div>
            <strong>Distinción metodológica (RF-06):</strong> {spatial.estimation_disclaimer}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Mapa + Panel lateral científico */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-8">
          {/* Selector de capas */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Layers className="mr-1 h-4 w-4 text-slate-500" />
              <button
                onClick={() => setLayerMode('interpolation')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  layerMode === 'interpolation'
                    ? 'bg-[#0F2942] text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                Superficie estimada
              </button>
              <button
                onClick={() => setLayerMode('heatmap')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  layerMode === 'heatmap'
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                Mapa de calor
              </button>
              {method === 'kriging' && (
                <button
                  onClick={() => setLayerMode('variance')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    layerMode === 'variance'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  Varianza Kriging σ²
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showContours}
                  onChange={(e) => setShowContours(e.target.checked)}
                />
                Curvas de nivel
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showGradient}
                  onChange={(e) => setShowGradient(e.target.checked)}
                />
                Gradiente ∇C
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showHotspots}
                  onChange={(e) => setShowHotspots(e.target.checked)}
                />
                Puntos críticos
              </label>
              <label className="flex items-center gap-1.5">
                Opacidad
                <input
                  type="range"
                  min={0.25}
                  max={0.92}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-16 accent-[#0E7490]"
                />
              </label>
            </div>
          </div>

          <div ref={mapExportRef} className="space-y-2.5 bg-white">
            {loading ? (
              <div className="flex h-[520px] items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
                Resolviendo sistema de interpolación espacial...
              </div>
            ) : (
              <Map2DView
                spatial={spatial}
                zones={zones}
                colorScale={colorScale}
                showInterpolation={layerMode === 'interpolation'}
                showHeatmap={layerMode === 'heatmap'}
                showVariance={layerMode === 'variance'}
                showContours={showContours}
                showGradient={showGradient}
                showHotspots={showHotspots}
                overlayOpacity={opacity}
                heightClass="h-[520px]"
              />
            )}

            {/* Leyenda cartográfica clara */}
            {spatial && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-[#0F2942]">
                    Escala de concentración estimada ({pollutant}, {formatUnit(spatial.unit)})
                  </p>
                  <div
                    className="mt-1.5 h-3 w-full rounded-full border border-slate-300"
                    style={{ background: scaleCssGradient(colorScale) }}
                  />
                  <div className="mt-1 flex justify-between font-mono-num text-[10px] text-slate-600">
                    <span>0 (Bueno ≤{spatial.threshold.good_max})</span>
                    <span>Mod. ≤{spatial.threshold.moderate_max}</span>
                    <span>Sens. ≤{spatial.threshold.sensitive_max}</span>
                    <span>Crítico &gt;{spatial.threshold.unhealthy_max}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-5 items-center rounded-full border-2 border-[#0F2942] bg-white px-2 font-mono-num text-[10px] font-bold">
                      45.2
                    </span>
                    <span>Medición REAL en estación</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-4 w-4 rounded-full border-2 border-white bg-red-600 ring-2 ring-red-300" />
                    <span>Punto crítico ESTIMADO</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Columna derecha: Cálculo de Varias Variables + Zonas Críticas */}
        <div className="space-y-4 xl:col-span-4">
          {spatial && (
            <>
              {/* Estadísticas Real vs Estimado */}
              <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
                <h2 className="font-display text-base font-bold text-[#0F2942]">
                  Estadísticas: Real vs Estimado
                </h2>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Máximo real</p>
                    <p className="font-mono-num text-base font-bold text-red-700">
                      {spatial.real_stats.max}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Promedio real</p>
                    <p className="font-mono-num text-base font-bold text-[#0F2942]">
                      {spatial.real_stats.avg}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[11px] text-slate-500">Mínimo real</p>
                    <p className="font-mono-num text-base font-bold text-emerald-700">
                      {spatial.real_stats.min}
                    </p>
                  </div>
                </div>

                {/* Distribución por nivel de riesgo */}
                <div className="mt-4 space-y-1.5 text-xs">
                  <p className="font-semibold text-slate-700">
                    Cobertura espacial por nivel de riesgo (%)
                  </p>
                  {[
                    { label: 'Bueno', val: spatial.risk_breakdown_pct.good, color: '#15803D' },
                    { label: 'Moderado', val: spatial.risk_breakdown_pct.moderate, color: '#CA8A04' },
                    { label: 'Sensibles', val: spatial.risk_breakdown_pct.sensitive, color: '#EA580C' },
                    { label: 'Dañino', val: spatial.risk_breakdown_pct.unhealthy, color: '#DC2626' },
                    { label: 'Crítico', val: spatial.risk_breakdown_pct.critical, color: '#7E22CE' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <span className="w-20 text-slate-600">{item.label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.val}%`, backgroundColor: item.color }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono-num font-semibold">
                        {item.val}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Panel Matemático: Cálculo de Varias Variables */}
              <div className="rounded-xl border border-[#DCE4ED] bg-[#0F2942] p-4 text-slate-100">
                <div className="flex items-center gap-2 text-cyan-300">
                  <Calculator className="h-4 w-4" />
                  <h2 className="font-display text-sm font-bold">
                    Motor Matemático (Cálculo de Varias Variables)
                  </h2>
                </div>
                <p className="mt-2 rounded-lg bg-white/8 p-2.5 font-mono-num text-[11px] text-cyan-100">
                  {String(spatial.math_details.formula)}
                </p>
                <dl className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-300">Método activo:</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      {spatial.math_details.method}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-300">Gradiente máx. ||∇C||:</dt>
                    <dd className="font-mono-num font-semibold text-amber-300">
                      {spatial.estimated_stats.max_gradient_per_km} {formatUnit(spatial.unit)}/km
                    </dd>
                  </div>
                  {method === 'kriging' && (
                    <>
                      <div className="flex justify-between">
                        <dt className="text-slate-300">Multiplicador Lagrange μ (pico):</dt>
                        <dd className="font-mono-num font-semibold text-emerald-300">
                          {spatial.math_details.lagrange_multiplier_at_peak}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-300">Restricción Σ λᵢ = 1:</dt>
                        <dd className="font-mono-num font-semibold text-emerald-300">
                          {spatial.math_details.unbiasedness_sum_lambda_check}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-300">Variograma (c₀ / sill / rango):</dt>
                        <dd className="font-mono-num text-slate-200">
                          {spatial.math_details.nugget_c0} / {spatial.math_details.sill_total} /{' '}
                          {spatial.math_details.range_km} km
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>

              {/* Lista de Zonas Críticas (RF-07) */}
              <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
                <h2 className="font-display text-base font-bold text-[#0F2942]">
                  Zonas críticas detectadas ({spatial.hotspots.length})
                </h2>
                <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                  {spatial.hotspots.slice(0, 6).map((h, i) => (
                    <div
                      key={`${h.latitude}-${h.longitude}-${i}`}
                      className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F2942]">Foco #{i + 1}</span>
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: h.color }}
                        >
                          {h.estimated_value} {formatUnit(spatial.unit)} · {h.risk_level}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-num text-[11px] text-slate-500">
                        {h.latitude.toFixed(4)}°, {h.longitude.toFixed(4)}° · Cerca de{' '}
                        {h.nearest_station} ({h.distance_to_nearest_station_km} km)
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
