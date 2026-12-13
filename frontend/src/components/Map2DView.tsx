import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { GeoPoint, SpatialMapResult, Station, StudyZone } from '../types'
import { type ColorScaleId, formatUnit, valueToRGB } from '../lib/colors'

interface Map2DViewProps {
  spatial?: SpatialMapResult | null
  stations?: Station[]
  geoPoints?: GeoPoint[]
  zones?: StudyZone[]
  colorScale?: ColorScaleId
  showInterpolation?: boolean
  showHeatmap?: boolean
  showVariance?: boolean
  showContours?: boolean
  showGradient?: boolean
  showHotspots?: boolean
  overlayOpacity?: number
  heightClass?: string
  drawMode?: boolean
  draftPolygon?: [number, number][]
  onMapClick?: (lat: number, lon: number) => void
  onStationClick?: (stationId: number) => void
}

function renderGridToDataURL(
  grid: number[][],
  spatial: SpatialMapResult,
  colorScale: ColorScaleId,
  mode: 'concentration' | 'heatmap' | 'variance',
  showContours: boolean
): string {
  const rows = grid.length
  const cols = grid[0].length
  const scaleFactor = 8
  const w = (cols - 1) * scaleFactor
  const h = (rows - 1) * scaleFactor

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)

  let minV = Infinity
  let maxV = -Infinity
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = grid[r][c]
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
  }
  const span = Math.max(maxV - minV, 1e-6)

  // Bilinear upsampling for smooth scientific contours
  const sample = (fx: number, fy: number) => {
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const x1 = Math.min(cols - 1, x0 + 1)
    const y1 = Math.min(rows - 1, y0 + 1)
    const tx = fx - x0
    const ty = fy - y0
    const v00 = grid[y0][x0]
    const v10 = grid[y0][x1]
    const v01 = grid[y1][x0]
    const v11 = grid[y1][x1]
    return (
      v00 * (1 - tx) * (1 - ty) +
      v10 * tx * (1 - ty) +
      v01 * (1 - tx) * ty +
      v11 * tx * ty
    )
  }

  // Contour levels (8 isolines across span)
  const contourStep = span / 8

  for (let py = 0; py < h; py++) {
    const fy = (py / (h - 1)) * (rows - 1)
    for (let px = 0; px < w; px++) {
      const fx = (px / (w - 1)) * (cols - 1)
      const val = sample(fx, fy)
      const idx = (py * w + px) * 4

      if (mode === 'variance') {
        const t = (val - minV) / span
        img.data[idx] = Math.round(30 + 190 * t)
        img.data[idx + 1] = Math.round(64 + 80 * (1 - t))
        img.data[idx + 2] = Math.round(175 - 40 * t)
        img.data[idx + 3] = Math.round(70 + 150 * t)
      } else if (mode === 'heatmap') {
        const norm = (val - minV) / span
        // Heatmap enfatiza zonas críticas / altas concentraciones
        const [r, g, b] = valueToRGB(val, spatial.threshold, 'thermal', minV, maxV)
        img.data[idx] = r
        img.data[idx + 1] = g
        img.data[idx + 2] = b
        img.data[idx + 3] = norm < 0.25 ? Math.round(norm * 180) : Math.round(80 + norm * 165)
      } else {
        const [r, g, b] = valueToRGB(val, spatial.threshold, colorScale, minV, maxV)
        img.data[idx] = r
        img.data[idx + 1] = g
        img.data[idx + 2] = b
        img.data[idx + 3] = 215
      }
    }
  }
  ctx.putImageData(img, 0, 0)

  // Curvas de nivel (isoconcentración) nítidas sobre la superficie estimada
  if (showContours && mode === 'concentration' && contourStep > 1e-4) {
    ctx.fillStyle = 'rgba(15, 41, 66, 0.42)'
    for (let py = 1; py < h - 1; py++) {
      const fy = (py / (h - 1)) * (rows - 1)
      const fyNext = ((py + 1) / (h - 1)) * (rows - 1)
      for (let px = 1; px < w - 1; px++) {
        const fx = (px / (w - 1)) * (cols - 1)
        const fxNext = ((px + 1) / (w - 1)) * (cols - 1)
        const b0 = Math.floor((sample(fx, fy) - minV) / contourStep)
        const bx = Math.floor((sample(fxNext, fy) - minV) / contourStep)
        const by = Math.floor((sample(fx, fyNext) - minV) / contourStep)
        if (b0 !== bx || b0 !== by) {
          ctx.fillRect(px, py, 1.2, 1.2)
        }
      }
    }
  }

  return canvas.toDataURL('image/png')
}

export function Map2DView({
  spatial,
  stations = [],
  geoPoints = [],
  zones = [],
  colorScale = 'ica',
  showInterpolation = true,
  showHeatmap = false,
  showVariance = false,
  showContours = true,
  showGradient = false,
  showHotspots = true,
  overlayOpacity = 0.68,
  heightClass = 'h-[520px]',
  drawMode = false,
  draftPolygon = [],
  onMapClick,
  onStationClick,
}: Map2DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layersRef = useRef<L.LayerGroup | null>(null)
  const clickHandlerRef = useRef(onMapClick)
  clickHandlerRef.current = onMapClick

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [16.735, -93.11],
      zoom: 12,
      zoomControl: true,
    })

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      crossOrigin: true,
      maxZoom: 18,
    }).addTo(map)

    const layerGroup = L.layerGroup().addTo(map)
    mapRef.current = map
    layersRef.current = layerGroup

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (clickHandlerRef.current) {
        clickHandlerRef.current(
          Number(e.latlng.lat.toFixed(5)),
          Number(e.latlng.lng.toFixed(5))
        )
      }
    })

    return () => {
      map.remove()
      mapRef.current = null
      layersRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const group = layersRef.current
    if (!map || !group) return
    group.clearLayers()

    // 1. Polígonos de zonas de estudio (RF-01.5)
    zones.forEach((z) => {
      const ring = z.polygon_geojson?.coordinates?.[0]
      if (!ring) return
      const latlngs = ring.map(([lon, lat]) => [lat, lon] as [number, number])
      L.polygon(latlngs, {
        color: '#0E7490',
        weight: 2,
        dashArray: '6 5',
        fillColor: '#0E7490',
        fillOpacity: 0.05,
      })
        .bindPopup(
          `<div class="text-xs"><strong>${z.name}</strong><br/>Área aprox.: ${z.area_km2 ?? '-'} km²</div>`
        )
        .addTo(group)
    })

    // 2. Polígono en construcción (modo dibujo RF-01.5)
    if (draftPolygon.length > 0) {
      draftPolygon.forEach(([lat, lon], idx) => {
        L.circleMarker([lat, lon], {
          radius: 5,
          color: '#0F2942',
          fillColor: '#0E7490',
          fillOpacity: 1,
        })
          .bindTooltip(`V${idx + 1}`, { permanent: true, direction: 'top' })
          .addTo(group)
      })
      if (draftPolygon.length >= 2) {
        L.polyline(draftPolygon, { color: '#0E7490', weight: 2.5, dashArray: '4 4' }).addTo(group)
      }
      if (draftPolygon.length >= 3) {
        L.polygon(draftPolygon, { color: '#0E7490', fillColor: '#0E7490', fillOpacity: 0.14 }).addTo(
          group
        )
      }
    }

    // 3. Superficie interpolada / Heatmap / Varianza Kriging (RF-06 & RF-07.4)
    if (spatial) {
      const b = spatial.bounds
      const imgBounds: L.LatLngBoundsExpression = [
        [b.min_lat, b.min_lon],
        [b.max_lat, b.max_lon],
      ]

      if (showVariance && spatial.variance_grid) {
        const url = renderGridToDataURL(
          spatial.variance_grid,
          spatial,
          colorScale,
          'variance',
          false
        )
        L.imageOverlay(url, imgBounds, { opacity: overlayOpacity }).addTo(group)
      } else if (showHeatmap) {
        const url = renderGridToDataURL(
          spatial.estimated_grid,
          spatial,
          colorScale,
          'heatmap',
          false
        )
        L.imageOverlay(url, imgBounds, { opacity: Math.min(0.85, overlayOpacity + 0.1) }).addTo(
          group
        )
      } else if (showInterpolation) {
        const url = renderGridToDataURL(
          spatial.estimated_grid,
          spatial,
          colorScale,
          'concentration',
          showContours
        )
        L.imageOverlay(url, imgBounds, { opacity: overlayOpacity }).addTo(group)
      }

      // 4. Campo gradiente ∇C(x,y) (Cálculo de Varias Variables)
      if (showGradient && spatial.gradient_vectors.length > 0) {
        const maxMag = Math.max(...spatial.gradient_vectors.map((v) => v.magnitude), 1e-4)
        spatial.gradient_vectors.forEach((vec) => {
          if (vec.magnitude < maxMag * 0.08) return
          const scale = 0.012 / maxMag
          const lat2 = vec.lat + vec.dy * scale
          const lon2 = vec.lon + vec.dx * scale
          L.polyline(
            [
              [vec.lat, vec.lon],
              [lat2, lon2],
            ],
            { color: '#0F2942', weight: 1.8, opacity: 0.78 }
          ).addTo(group)
          L.circleMarker([lat2, lon2], {
            radius: 2.3,
            color: '#0F2942',
            fillColor: '#0F2942',
            fillOpacity: 0.9,
          })
            .bindTooltip(
              `∇C = (${vec.dx.toFixed(2)}, ${vec.dy.toFixed(2)}) | ||∇C|| = ${vec.magnitude.toFixed(2)} /km`,
              { sticky: true }
            )
            .addTo(group)
        })
      }

      // 5. Puntos críticos estimados (Hotspots RF-07.3)
      if (showHotspots) {
        spatial.hotspots.slice(0, 5).forEach((hp, idx) => {
          const icon = L.divIcon({
            className: '',
            html: `<div class="hotspot-pulse" style="background:${hp.color}" title="Zona crítica estimada #${idx + 1}"></div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          })
          L.marker([hp.latitude, hp.longitude], { icon, zIndexOffset: 250 })
            .bindPopup(
              `<div class="text-xs space-y-1">
                <div class="font-bold text-red-700">ZONA CRÍTICA ESTIMADA #${idx + 1}</div>
                <div>Valor estimado: <strong>${hp.estimated_value} ${formatUnit(spatial.unit)}</strong></div>
                <div>Nivel: <span style="color:${hp.color};font-weight:700">${hp.risk_level}</span></div>
                <div>||∇C(x,y)||: ${hp.gradient_magnitude} /km</div>
                <div>Cerca de: ${hp.nearest_station} (${hp.distance_to_nearest_station_km} km)</div>
                <div class="text-[10px] text-slate-500 pt-1 border-t">Estimación espacial (${spatial.math_details.method})</div>
              </div>`
            )
            .addTo(group)
        })
      }

      // 6. Estaciones con MEDICIONES REALES (borde sólido oscuro para diferenciar claramente de la estimación)
      spatial.measured_stations.forEach((st) => {
        const icon = L.divIcon({
          className: '',
          html: `<div class="station-pin-badge">
            <span style="width:9px;height:9px;border-radius:9999px;background:${st.classification.color};margin-right:5px;border:1px solid #0f2942"></span>
            <span>${st.value}</span>
          </div>`,
          iconSize: [64, 24],
          iconAnchor: [32, 12],
        })
        const marker = L.marker([st.latitude, st.longitude], { icon, zIndexOffset: 650 }).addTo(group)
        marker.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="inline-block rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">MEDICIÓN REAL EN ESTACIÓN</div>
            <div class="font-bold text-sm text-slate-900">${st.station_name} (${st.station_code})</div>
            <div>Concentración: <strong>${st.value} ${formatUnit(st.unit)}</strong> (${spatial.pollutant})</div>
            <div>Clasificación: <strong style="color:${st.classification.color}">${st.classification.level}</strong></div>
            <div>Coordenadas: ${st.latitude.toFixed(4)}°, ${st.longitude.toFixed(4)}° · ${st.elevation_msnm} m.s.n.m.</div>
            <div class="text-[11px] text-slate-500">Última lectura: ${st.measured_at.slice(0, 16).replace('T', ' ')}</div>
          </div>`
        )
        if (onStationClick) {
          marker.on('click', () => onStationClick(st.station_id))
        }
      })
    } else if (stations.length > 0) {
      // Modo catálogo de estaciones (RF-03.7)
      stations.forEach((st) => {
        const dotColor = st.is_active ? '#0E7490' : '#94A3B8'
        const icon = L.divIcon({
          className: '',
          html: `<div class="station-pin-badge">
            <span style="width:8px;height:8px;border-radius:9999px;background:${dotColor};margin-right:5px"></span>
            <span>${st.code}</span>
          </div>`,
          iconSize: [86, 24],
          iconAnchor: [43, 12],
        })
        const marker = L.marker([st.latitude, st.longitude], { icon, zIndexOffset: 650 }).addTo(group)
        marker.bindPopup(
          `<div class="text-xs space-y-1">
            <div class="font-bold text-slate-900">${st.name} (${st.code})</div>
            <div>${st.location}</div>
            <div>Lat: ${st.latitude.toFixed(5)} · Lon: ${st.longitude.toFixed(5)}</div>
            <div>Elevación: <strong>${st.elevation_msnm} m.s.n.m.</strong></div>
            <div>Estado: <strong>${st.is_active ? 'Activa' : 'Inactiva'}</strong></div>
          </div>`
        )
        if (onStationClick) {
          marker.on('click', () => onStationClick(st.id))
        }
      })
    }

    // 7. Puntos geográficos topográficos (RF-01.4)
    geoPoints.forEach((pt) => {
      L.circleMarker([pt.latitude, pt.longitude], {
        radius: 6,
        color: '#0F2942',
        weight: 1.5,
        fillColor: '#F59E0B',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div class="text-xs">
            <strong>${pt.name}</strong><br/>
            Categoría: ${pt.category}<br/>
            Lat/Lon: ${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}<br/>
            Elevación: <strong>${pt.elevation_msnm} m.s.n.m.</strong>
          </div>`
        )
        .addTo(group)
    })
  }, [
    spatial,
    stations,
    geoPoints,
    zones,
    colorScale,
    showInterpolation,
    showHeatmap,
    showVariance,
    showContours,
    showGradient,
    showHotspots,
    overlayOpacity,
    draftPolygon,
    onStationClick,
  ])

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-[#DCE4ED] ${heightClass} ${
        drawMode ? 'cursor-crosshair' : ''
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {drawMode && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-[450] -translate-x-1/2 rounded-full bg-[#0F2942] px-3.5 py-1.5 text-xs font-medium text-white shadow-lg">
          Haz clic en el mapa para agregar vértices del polígono ({draftPolygon.length} puntos)
        </div>
      )}
    </div>
  )
}
