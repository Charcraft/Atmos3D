import React, { useEffect, useRef, useState } from 'react'
import { jsPDF } from 'jspdf'
import { Box, Download, FileDown, Mountain, RotateCcw, Upload } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { type ColorScaleId, formatUnit, POLLUTANTS, scaleCssGradient } from '../lib/colors'
import { useAuth } from '../context/AuthContext'
import type { DemDetail, DemSummary, PollutantCode, SpatialMapResult } from '../types'
import {
  type StationOverlay3D,
  Terrain3DCanvas,
  type Terrain3DHandle,
} from '../components/Terrain3DCanvas'

interface DemResponsePayload {
  dem: DemDetail
  terrain_stats: {
    min_elevation: number
    max_elevation: number
    avg_elevation: number
    max_slope_deg: number
    avg_slope_deg: number
    relief_amplitude_m: number
  }
  stations_overlay: StationOverlay3D[]
}

export function Terrain3DPage() {
  const { hasRole } = useAuth()
  const [dems, setDems] = useState<DemSummary[]>([])
  const [selectedDemId, setSelectedDemId] = useState<number | null>(null)
  const [demData, setDemData] = useState<DemResponsePayload | null>(null)
  const [spatial, setSpatial] = useState<SpatialMapResult | null>(null)

  const [overlayMode, setOverlayMode] = useState<'terrain' | 'pollution' | 'hybrid'>('hybrid')
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [method, setMethod] = useState<'kriging' | 'idw'>('kriging')
  const [colorScale, setColorScale] = useState<ColorScaleId>('ica')
  const [exaggeration, setExaggeration] = useState(2.6)
  const [showWireframe, setShowWireframe] = useState(false)
  const [showStations, setShowStations] = useState(true)
  const [showGradient, setShowGradient] = useState(false)

  // Importación DEM (RF-02.1)
  const [demName, setDemName] = useState('')
  const [demDesc, setDemDesc] = useState('')
  const [demFile, setDemFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState<string | null>(null)

  const canvasRef = useRef<Terrain3DHandle | null>(null)

  async function fetchDemList() {
    const list = await apiRequest<DemSummary[]>('/dem')
    setDems(list)
    if (list.length > 0 && !selectedDemId) {
      setSelectedDemId(list[0].id)
    }
  }

  useEffect(() => {
    fetchDemList()
  }, [])

  useEffect(() => {
    if (!selectedDemId) return
    Promise.all([
      apiRequest<DemResponsePayload>(`/dem/${selectedDemId}?include_stations=true`),
      apiRequest<SpatialMapResult>(
        `/interpolation/map?pollutant=${encodeURIComponent(pollutant)}&method=${method}&dem_id=${selectedDemId}&grid_size=40`
      ).catch(() => null),
    ]).then(([d, sp]) => {
      setDemData(d)
      setSpatial(sp)
    })
  }, [selectedDemId, pollutant, method])

  // Combinar estaciones 3D con valor real de contaminación del mapa
  const mergedStations: StationOverlay3D[] = (demData?.stations_overlay || []).map((st) => {
    const match = spatial?.measured_stations.find((m) => m.station_id === st.id)
    return {
      ...st,
      value: match?.value,
      color: match?.classification.color,
    }
  })

  async function handleDemUpload(e: React.FormEvent) {
    e.preventDefault()
    if (!demFile || !demName.trim()) return
    setUploading(true)
    setUploadMsg(null)
    try {
      const fd = new FormData()
      fd.append('file', demFile)
      fd.append('name', demName.trim())
      if (demDesc.trim()) fd.append('description', demDesc.trim())

      const created = await apiRequest<DemSummary>('/dem/import', {
        method: 'POST',
        body: fd,
      })
      setUploadMsg(`DEM "${created.name}" procesado (${created.rows}×${created.cols}).`)
      setDemName('')
      setDemDesc('')
      setDemFile(null)
      await fetchDemList()
      setSelectedDemId(created.id)
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : 'Error al importar DEM.')
    } finally {
      setUploading(false)
    }
  }

  function export3DPNG() {
    const url = canvasRef.current?.capturePNG()
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `terreno_3d_${pollutant}_${overlayMode}.png`
    a.click()
  }

  function export3DPDF() {
    const url = canvasRef.current?.capturePNG()
    if (!url || !demData) return
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(15)
    pdf.setTextColor(15, 41, 66)
    pdf.text(`Atmos3D · Modelo 3D del Terreno y Contaminación (${pollutant})`, 14, 15)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9.5)
    pdf.text(
      `DEM: ${demData.dem.name} (${demData.dem.rows}×${demData.dem.cols}) · Elevación: ${demData.terrain_stats.min_elevation}–${demData.terrain_stats.max_elevation} m.s.n.m. · Modo: ${overlayMode}`,
      14,
      22
    )
    pdf.addImage(url, 'PNG', 14, 28, 268, 142)
    pdf.setFontSize(8.5)
    pdf.text(
      'UPChiapas · Cálculo de Varias Variables 4C · Carlos de Jesús Martínez Pineda (253432) y Carlos Alarcón Valencia',
      14,
      180
    )
    pdf.save(`modelo_3d_${pollutant}.pdf`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Modelo Tridimensional del Terreno (DEM) y Superposición 3D
          </h1>
          <p className="text-sm text-slate-600">
            Superficie topográfica z = h(x,y) en WebGL con estaciones de monitoreo y mapa de contaminación superpuesto.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => canvasRef.current?.resetCamera()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Centrar cámara
          </button>
          <button
            onClick={export3DPNG}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0F2942] hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar 3D PNG
          </button>
          <button
            onClick={export3DPDF}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
          >
            <FileDown className="h-3.5 w-3.5" />
            Exportar 3D PDF
          </button>
        </div>
      </div>

      {/* Controles 3D */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DCE4ED] bg-white p-4 md:grid-cols-2 lg:grid-cols-6">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Modelo DEM</label>
          <select
            value={selectedDemId ?? ''}
            onChange={(e) => setSelectedDemId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            {dems.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Superposición 3D (RF-06.8)
          </label>
          <select
            value={overlayMode}
            onChange={(e) => setOverlayMode(e.target.value as 'terrain' | 'pollution' | 'hybrid')}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="hybrid">Híbrido (Relieve + Contaminante)</option>
            <option value="pollution">Mapa de contaminación puro</option>
            <option value="terrain">Solo relieve topográfico</option>
          </select>
        </div>

        <div>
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

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Interpolación</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'kriging' | 'idw')}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="kriging">Kriging Ordinario</option>
            <option value="idw">IDW</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Escala de color
          </label>
          <select
            value={colorScale}
            onChange={(e) => setColorScale(e.target.value as ColorScaleId)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="ica">Semáforo ICA</option>
            <option value="viridis">Viridis</option>
            <option value="magma">Magma</option>
            <option value="thermal">Térmica</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Exageración vertical ({exaggeration.toFixed(1)}×)
          </label>
          <input
            type="range"
            min={1.0}
            max={4.5}
            step={0.2}
            value={exaggeration}
            onChange={(e) => setExaggeration(Number(e.target.value))}
            className="mt-2 w-full accent-[#0E7490]"
          />
        </div>
      </div>

      {/* Visor 3D + Panel lateral */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
              <Box className="h-4 w-4 text-[#0E7490]" />
              <span>{demData?.dem.name ?? 'Cargando modelo DEM...'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showStations}
                  onChange={(e) => setShowStations(e.target.checked)}
                />
                Estaciones 3D
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showGradient}
                  onChange={(e) => setShowGradient(e.target.checked)}
                />
                Vectores gradiente ∇C
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showWireframe}
                  onChange={(e) => setShowWireframe(e.target.checked)}
                />
                Malla topográfica
              </label>
            </div>
          </div>

          {demData ? (
            <Terrain3DCanvas
              ref={canvasRef}
              dem={demData.dem}
              stations={mergedStations}
              spatialOverlay={spatial}
              overlayMode={overlayMode}
              colorScale={colorScale}
              exaggeration={exaggeration}
              showWireframe={showWireframe}
              showStations={showStations}
              showGradient={showGradient}
              heightClass="h-[550px]"
            />
          ) : (
            <div className="flex h-[550px] items-center justify-center rounded-xl bg-slate-900 text-sm text-slate-300">
              Construyendo geometría 3D del terreno...
            </div>
          )}

          {overlayMode !== 'terrain' && spatial && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="font-semibold text-[#0F2942]">
                Superposición estimada de {pollutant} ({spatial.math_details.method})
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-[11px]">{spatial.estimated_stats.min}</span>
                <div
                  className="h-2.5 w-44 rounded-full"
                  style={{ background: scaleCssGradient(colorScale) }}
                />
                <span className="font-mono-num text-[11px]">
                  {spatial.estimated_stats.max} {formatUnit(spatial.unit)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Estadísticas topográficas + Importador DEM */}
        <div className="space-y-4 xl:col-span-3">
          {demData && (
            <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
              <div className="flex items-center gap-2 text-[#0F2942]">
                <Mountain className="h-4 w-4 text-[#0E7490]" />
                <h2 className="font-display text-sm font-bold">Métricas del terreno z = h(x,y)</h2>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">Resolución malla</dt>
                  <dd className="font-mono-num font-semibold">
                    {demData.dem.rows} × {demData.dem.cols} nodos
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">Elevación mínima</dt>
                  <dd className="font-mono-num font-semibold">
                    {demData.terrain_stats.min_elevation} m.s.n.m.
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">Elevación máxima</dt>
                  <dd className="font-mono-num font-semibold">
                    {demData.terrain_stats.max_elevation} m.s.n.m.
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">Amplitud relieve (Δz)</dt>
                  <dd className="font-mono-num font-semibold">
                    {demData.terrain_stats.relief_amplitude_m} m
                  </dd>
                </div>
                <div className="flex justify-between border-b border-slate-100 pb-1.5">
                  <dt className="text-slate-500">Pendiente máx. ||∇h||</dt>
                  <dd className="font-mono-num font-semibold text-[#0E7490]">
                    {demData.terrain_stats.max_slope_deg}°
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Estaciones en relieve</dt>
                  <dd className="font-mono-num font-semibold">
                    {mergedStations.filter((s) => s.in_bounds).length} activas
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {hasRole('admin', 'tecnico', 'analista') && (
            <form
              onSubmit={handleDemUpload}
              className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4"
            >
              <div className="flex items-center gap-2 text-[#0F2942]">
                <Upload className="h-4 w-4 text-[#0E7490]" />
                <h2 className="font-display text-sm font-bold">Importar nuevo DEM (RF-02.1)</h2>
              </div>
              <p className="text-[11px] text-slate-500">
                Soporta ESRI ASCII Grid (<code>.asc</code>), puntos <code>.csv</code> /{' '}
                <code>.xlsx</code> o <code>.json</code>.
              </p>
              <input
                type="text"
                required
                placeholder="Nombre del modelo DEM"
                value={demName}
                onChange={(e) => setDemName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Descripción opcional"
                value={demDesc}
                onChange={(e) => setDemDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="file"
                accept=".asc,.csv,.xlsx,.xls,.json"
                required
                onChange={(e) => setDemFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold"
              />
              <button
                type="submit"
                disabled={uploading}
                className="w-full rounded-lg bg-[#0E7490] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c6077] disabled:opacity-60"
              >
                {uploading ? 'Procesando topografía...' : 'Importar y generar 3D'}
              </button>
              {uploadMsg && (
                <p className="rounded bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-700">
                  {uploadMsg}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
