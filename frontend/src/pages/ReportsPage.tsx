import { useEffect, useState } from 'react'
import { AlertTriangle, Download, FileSpreadsheet, FileText, Radio } from 'lucide-react'
import { apiDownloadFile, apiRequest } from '../lib/api'
import { POLLUTANTS } from '../lib/colors'
import type { PollutantCode, Station } from '../types'

export function ReportsPage() {
  const [stations, setStations] = useState<Station[]>([])
  const [pollutant, setPollutant] = useState<PollutantCode>('PM2.5')
  const [stationId, setStationId] = useState<string>('')
  const [method, setMethod] = useState<'kriging' | 'idw'>('kriging')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiRequest<Station[]>('/stations').then((st) => {
      setStations(st)
      if (st.length > 0) setStationId(String(st[0].id))
    })
  }, [])

  async function runDownload(key: string, path: string, filename: string) {
    setDownloading(key)
    setError(null)
    try {
      await apiDownloadFile(path, filename)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el reporte.')
    } finally {
      setDownloading(null)
    }
  }

  const dateQuery = [
    startDate ? `start_date=${encodeURIComponent(`${startDate}T00:00:00Z`)}` : '',
    endDate ? `end_date=${encodeURIComponent(`${endDate}T23:59:59Z`)}` : '',
  ]
    .filter(Boolean)
    .join('&')

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">
          Generación de Reportes Técnicos (RF-09 y RF-07.7)
        </h1>
        <p className="text-sm text-slate-600">
          Descarga reportes ejecutivos en PDF (con gráficas vectoriales y estadísticas) o datos crudos en CSV.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* RF-09.1 Reporte por contaminante */}
        <div className="flex flex-col justify-between rounded-xl border border-[#DCE4ED] bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#0E7490]">
              <FileText className="h-5 w-5" />
              <span className="text-xs font-bold">RF-09.1</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[#0F2942]">
              Reporte por contaminante
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Incluye resumen estadístico (mín, máx, promedio), gráfica comparativa y ranking de todas las estaciones.
            </p>

            <div className="mt-4 space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Contaminante
                </label>
                <select
                  value={pollutant}
                  onChange={(e) => setPollutant(e.target.value as PollutantCode)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {POLLUTANTS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.label} ({p.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Desde</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">Hasta</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              disabled={downloading !== null}
              onClick={() =>
                runDownload(
                  'pol-pdf',
                  `/reports/pollutant?pollutant=${encodeURIComponent(pollutant)}&format=pdf${dateQuery ? `&${dateQuery}` : ''}`,
                  `reporte_${pollutant}.pdf`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading === 'pol-pdf' ? 'Generando...' : 'Descargar PDF'}
            </button>
            <button
              disabled={downloading !== null}
              onClick={() =>
                runDownload(
                  'pol-csv',
                  `/reports/pollutant?pollutant=${encodeURIComponent(pollutant)}&format=csv${dateQuery ? `&${dateQuery}` : ''}`,
                  `reporte_${pollutant}.csv`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* RF-09.2 Reporte por estación */}
        <div className="flex flex-col justify-between rounded-xl border border-[#DCE4ED] bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-[#0E7490]">
              <Radio className="h-5 w-5" />
              <span className="text-xs font-bold">RF-09.2</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[#0F2942]">
              Reporte por estación de monitoreo
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Ficha técnica de la estación, coordenadas, elevación, resumen meteorológico y todos sus contaminantes.
            </p>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Estación</label>
              <select
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              disabled={!stationId || downloading !== null}
              onClick={() =>
                runDownload(
                  'st-pdf',
                  `/reports/station/${stationId}?format=pdf`,
                  `reporte_estacion_${stationId}.pdf`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163a5c]"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading === 'st-pdf' ? 'Generando...' : 'Descargar PDF'}
            </button>
            <button
              disabled={!stationId || downloading !== null}
              onClick={() =>
                runDownload(
                  'st-csv',
                  `/reports/station/${stationId}?format=csv`,
                  `reporte_estacion_${stationId}.csv`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* RF-07.7 Reporte de zonas críticas */}
        <div className="flex flex-col justify-between rounded-xl border border-[#DCE4ED] bg-white p-5">
          <div>
            <div className="flex items-center gap-2 text-orange-600">
              <AlertTriangle className="h-5 w-5" />
              <span className="text-xs font-bold">RF-07.7</span>
            </div>
            <h2 className="mt-2 font-display text-lg font-bold text-[#0F2942]">
              Reporte de zonas críticas e interpolación
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Documenta los puntos críticos estimados, parámetros del variograma, multiplicador de Lagrange μ y contraste real vs estimado.
            </p>

            <div className="mt-4 space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Método matemático
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as 'kriging' | 'idw')}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="kriging">Kriging Ordinario (Lagrange μ)</option>
                  <option value="idw">IDW (Distancia inversa)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              disabled={downloading !== null}
              onClick={() =>
                runDownload(
                  'cz-pdf',
                  `/reports/critical-zones?pollutant=${encodeURIComponent(pollutant)}&method=${method}&format=pdf`,
                  `zonas_criticas_${pollutant}.pdf`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0E7490] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c6077]"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading === 'cz-pdf' ? 'Generando...' : 'Descargar PDF'}
            </button>
            <button
              disabled={downloading !== null}
              onClick={() =>
                runDownload(
                  'cz-csv',
                  `/reports/critical-zones?pollutant=${encodeURIComponent(pollutant)}&method=${method}&format=csv`,
                  `zonas_criticas_${pollutant}.csv`
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
