import React, { useEffect, useState } from 'react'
import { MapPin, Pentagon, Plus, Trash2, Upload } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import type { GeoPoint, StudyZone } from '../types'
import { Map2DView } from '../components/Map2DView'

export function GeographyPage() {
  const { hasRole } = useAuth()
  const [points, setPoints] = useState<GeoPoint[]>([])
  const [zones, setZones] = useState<StudyZone[]>([])

  // Dibujo interactivo de polígonos (RF-01.5)
  const [drawMode, setDrawMode] = useState(false)
  const [draftPolygon, setDraftPolygon] = useState<[number, number][]>([])
  const [zoneName, setZoneName] = useState('')
  const [zoneDesc, setZoneDesc] = useState('')

  // Nuevo punto (RF-01.1, RF-01.2)
  const [ptForm, setPtForm] = useState({
    name: '',
    latitude: '16.7500',
    longitude: '-93.1200',
    elevation_msnm: '540',
    category: 'topografia',
  })
  const [geoFile, setGeoFile] = useState<File | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  async function loadAll() {
    const [pts, zn] = await Promise.all([
      apiRequest<GeoPoint[]>('/geography/points'),
      apiRequest<StudyZone[]>('/geography/zones'),
    ])
    setPoints(pts)
    setZones(zn)
  }

  useEffect(() => {
    loadAll()
  }, [])

  function handleMapClick(lat: number, lon: number) {
    if (drawMode) {
      setDraftPolygon((prev) => [...prev, [lat, lon]])
    } else {
      setPtForm((prev) => ({ ...prev, latitude: String(lat), longitude: String(lon) }))
    }
  }

  async function handleSavePolygon(e: React.FormEvent) {
    e.preventDefault()
    if (draftPolygon.length < 3) {
      setErr('Marca al menos 3 vértices en el mapa para cerrar el polígono.')
      return
    }
    setErr(null)
    setMsg(null)
    try {
      const ring = [...draftPolygon, draftPolygon[0]].map(([lat, lon]) => [lon, lat])
      await apiRequest('/geography/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName || 'Nueva zona de estudio',
          description: zoneDesc || null,
          polygon_geojson: { type: 'Polygon', coordinates: [ring] },
        }),
      })
      setMsg('Polígono de zona de estudio guardado correctamente.')
      setDraftPolygon([])
      setZoneName('')
      setZoneDesc('')
      setDrawMode(false)
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al guardar polígono.')
    }
  }

  async function handleCreatePoint(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setMsg(null)
    try {
      await apiRequest('/geography/points', {
        method: 'POST',
        body: JSON.stringify({
          name: ptForm.name,
          latitude: Number(ptForm.latitude),
          longitude: Number(ptForm.longitude),
          elevation_msnm: Number(ptForm.elevation_msnm),
          category: ptForm.category,
        }),
      })
      setMsg(`Punto "${ptForm.name}" registrado con coordenadas validadas.`)
      setPtForm((p) => ({ ...p, name: '' }))
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Coordenadas inválidas.')
    }
  }

  async function handleImportGeo(e: React.FormEvent) {
    e.preventDefault()
    if (!geoFile) return
    setErr(null)
    setMsg(null)
    try {
      const fd = new FormData()
      fd.append('file', geoFile)
      const res = await apiRequest<{
        imported_points: number
        imported_zones: number
        rejected: unknown[]
      }>('/geography/import', { method: 'POST', body: fd })
      setMsg(
        `Importación geográfica: ${res.imported_points} puntos, ${res.imported_zones} polígonos (${res.rejected.length} rechazados).`
      )
      setGeoFile(null)
      await loadAll()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Error al importar archivo geográfico.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
        <h1 className="font-display text-2xl font-bold text-[#0F2942]">
          Gestión de Información Geográfica y Zonas de Estudio (RF-01)
        </h1>
        <p className="text-sm text-slate-600">
          Coordenadas (latitud, longitud), elevaciones (m.s.n.m.), delimitación de polígonos e importación CSV / Excel / GeoJSON.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 rounded-xl border border-[#DCE4ED] bg-white p-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#0F2942]">
              Mapa interactivo ({points.length} puntos · {zones.length} zonas)
            </h2>
            {hasRole('admin', 'tecnico', 'analista') && (
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setDrawMode(!drawMode)
                    setDraftPolygon([])
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    drawMode
                      ? 'bg-amber-600 text-white'
                      : 'border border-[#0E7490] text-[#0E7490] hover:bg-cyan-50'
                  }`}
                >
                  <Pentagon className="h-3.5 w-3.5" />
                  {drawMode ? 'Cancelar dibujo' : 'Delimitar polígono'}
                </button>
              </div>
            )}
          </div>

          <Map2DView
            geoPoints={points}
            zones={zones}
            drawMode={drawMode}
            draftPolygon={draftPolygon}
            onMapClick={handleMapClick}
            heightClass="h-[460px]"
          />

          {drawMode && (
            <form
              onSubmit={handleSavePolygon}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50/70 p-3"
            >
              <input
                required
                placeholder="Nombre de la zona de estudio"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                placeholder="Descripción"
                value={zoneDesc}
                onChange={(e) => setZoneDesc(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Guardar polígono ({draftPolygon.length} vértices)
              </button>
            </form>
          )}
        </div>

        <div className="space-y-4 xl:col-span-4">
          {hasRole('admin', 'tecnico') && (
            <>
              <form
                onSubmit={handleCreatePoint}
                className="space-y-2.5 rounded-xl border border-[#DCE4ED] bg-white p-4"
              >
                <div className="flex items-center gap-2 text-[#0F2942]">
                  <MapPin className="h-4 w-4 text-[#0E7490]" />
                  <h2 className="font-display text-sm font-bold">Registrar coordenada y elevación</h2>
                </div>
                <p className="text-[11px] text-slate-500">
                  Haz clic en el mapa para autocompletar latitud y longitud.
                </p>
                <input
                  required
                  placeholder="Nombre del punto geográfico"
                  value={ptForm.name}
                  onChange={(e) => setPtForm({ ...ptForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="number"
                    step="0.0001"
                    placeholder="Latitud (-90..90)"
                    value={ptForm.latitude}
                    onChange={(e) => setPtForm({ ...ptForm, latitude: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    required
                    type="number"
                    step="0.0001"
                    placeholder="Longitud (-180..180)"
                    value={ptForm.longitude}
                    onChange={(e) => setPtForm({ ...ptForm, longitude: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="number"
                    step="0.1"
                    placeholder="Elevación (m.s.n.m.)"
                    value={ptForm.elevation_msnm}
                    onChange={(e) => setPtForm({ ...ptForm, elevation_msnm: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    placeholder="Categoría"
                    value={ptForm.category}
                    onChange={(e) => setPtForm({ ...ptForm, category: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Guardar punto
                </button>
              </form>

              <form
                onSubmit={handleImportGeo}
                className="space-y-2.5 rounded-xl border border-[#DCE4ED] bg-white p-4"
              >
                <div className="flex items-center gap-2 text-[#0F2942]">
                  <Upload className="h-4 w-4 text-[#0E7490]" />
                  <h2 className="font-display text-sm font-bold">
                    Importar CSV / Excel / GeoJSON (RF-01.3)
                  </h2>
                </div>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.geojson,.json"
                  required
                  onChange={(e) => setGeoFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#0E7490] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0c6077]"
                >
                  Importar archivo geoespacial
                </button>
              </form>
            </>
          )}

          {msg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {err}
            </div>
          )}
        </div>
      </div>

      {/* Tablas de zonas y puntos */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
          <h2 className="mb-3 font-display text-sm font-bold text-[#0F2942]">
            Polígonos / Zonas de estudio ({zones.length})
          </h2>
          <div className="space-y-2">
            {zones.map((z) => (
              <div
                key={z.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#0F2942]">{z.name}</p>
                  <p className="font-mono-num text-[11px] text-slate-500">
                    Área: {z.area_km2 ?? '-'} km² · Lat [{z.min_lat.toFixed(3)}, {z.max_lat.toFixed(3)}]
                  </p>
                </div>
                {hasRole('admin', 'tecnico') && (
                  <button
                    onClick={async () => {
                      await apiRequest(`/geography/zones/${z.id}`, { method: 'DELETE' })
                      await loadAll()
                    }}
                    className="rounded p-1 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#DCE4ED] bg-white p-4">
          <h2 className="mb-3 font-display text-sm font-bold text-[#0F2942]">
            Puntos geográficos registrados ({points.length})
          </h2>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">Nombre</th>
                  <th className="px-2 py-1.5">Lat / Lon</th>
                  <th className="px-2 py-1.5">Elev.</th>
                  {hasRole('admin', 'tecnico') && <th className="px-2 py-1.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {points.map((p) => (
                  <tr key={p.id}>
                    <td className="px-2 py-1.5 font-medium">{p.name}</td>
                    <td className="px-2 py-1.5 font-mono-num text-[11px]">
                      {p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}
                    </td>
                    <td className="px-2 py-1.5 font-mono-num">{p.elevation_msnm} m</td>
                    {hasRole('admin', 'tecnico') && (
                      <td className="px-2 py-1.5 text-right">
                        <button
                          onClick={async () => {
                            await apiRequest(`/geography/points/${p.id}`, { method: 'DELETE' })
                            await loadAll()
                          }}
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
