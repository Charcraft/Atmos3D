import type { PollutantCode, Threshold } from '../types'

export type ColorScaleId = 'ica' | 'viridis' | 'magma' | 'thermal'

export const POLLUTANTS: { code: PollutantCode; label: string; unit: string }[] = [
  { code: 'PM2.5', label: 'PM2.5', unit: 'µg/m³' },
  { code: 'PM10', label: 'PM10', unit: 'µg/m³' },
  { code: 'NO2', label: 'NO₂', unit: 'µg/m³' },
  { code: 'SO2', label: 'SO₂', unit: 'µg/m³' },
  { code: 'CO', label: 'CO', unit: 'ppm' },
  { code: 'O3', label: 'O₃', unit: 'µg/m³' },
]

export function formatUnit(u: string): string {
  return u === 'ug/m3' ? 'µg/m³' : u
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t))
}

function interpolateStops(t: number, stops: [number, [number, number, number]][]): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t))
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i]
    const [t1, c1] = stops[i + 1]
    if (clamped >= t0 && clamped <= t1) {
      const local = (clamped - t0) / Math.max(t1 - t0, 1e-6)
      return [
        Math.round(lerp(c0[0], c1[0], local)),
        Math.round(lerp(c0[1], c1[1], local)),
        Math.round(lerp(c0[2], c1[2], local)),
      ]
    }
  }
  return stops[stops.length - 1][1]
}

const SCALE_STOPS: Record<ColorScaleId, [number, [number, number, number]][]> = {
  ica: [
    [0.0, [21, 128, 61]],    // Bueno (verde)
    [0.28, [132, 204, 22]],  // Lima
    [0.48, [234, 179, 8]],   // Moderado (ámbar)
    [0.68, [234, 88, 12]],   // Sensibles (naranja)
    [0.85, [220, 38, 38]],   // Dañino (rojo)
    [1.0, [126, 34, 206]],   // Crítico (púrpura)
  ],
  viridis: [
    [0.0, [68, 1, 84]],
    [0.25, [59, 82, 139]],
    [0.5, [33, 145, 140]],
    [0.75, [94, 201, 98]],
    [1.0, [253, 231, 37]],
  ],
  magma: [
    [0.0, [15, 12, 41]],
    [0.3, [114, 31, 129]],
    [0.6, [215, 69, 108]],
    [0.85, [251, 155, 6]],
    [1.0, [252, 253, 191]],
  ],
  thermal: [
    [0.0, [14, 116, 144]],
    [0.35, [34, 197, 94]],
    [0.62, [250, 204, 21]],
    [0.82, [249, 115, 22]],
    [1.0, [185, 28, 28]],
  ],
}

export function valueToRGB(
  value: number,
  threshold: Threshold,
  scale: ColorScaleId = 'ica',
  minOverride?: number,
  maxOverride?: number
): [number, number, number] {
  if (scale === 'ica') {
    // Mapeo calibrado a los umbrales reales configurados (RF-06.3, RF-07.2)
    let t = 0
    if (value <= threshold.good_max) {
      t = (value / Math.max(threshold.good_max, 1e-6)) * 0.28
    } else if (value <= threshold.moderate_max) {
      t = 0.28 + ((value - threshold.good_max) / Math.max(threshold.moderate_max - threshold.good_max, 1e-6)) * 0.2
    } else if (value <= threshold.sensitive_max) {
      t = 0.48 + ((value - threshold.moderate_max) / Math.max(threshold.sensitive_max - threshold.moderate_max, 1e-6)) * 0.2
    } else if (value <= threshold.unhealthy_max) {
      t = 0.68 + ((value - threshold.sensitive_max) / Math.max(threshold.unhealthy_max - threshold.sensitive_max, 1e-6)) * 0.17
    } else {
      t = 0.85 + Math.min(0.15, ((value - threshold.unhealthy_max) / Math.max(threshold.unhealthy_max * 0.5, 1e-6)) * 0.15)
    }
    return interpolateStops(t, SCALE_STOPS.ica)
  }

  const lo = minOverride ?? 0
  const hi = maxOverride ?? threshold.unhealthy_max * 1.15
  const norm = (value - lo) / Math.max(hi - lo, 1e-6)
  return interpolateStops(norm, SCALE_STOPS[scale])
}

export function terrainElevationToRGB(elev: number, minE: number, maxE: number): [number, number, number] {
  const t = (elev - minE) / Math.max(maxE - minE, 1e-6)
  return interpolateStops(t, [
    [0.0, [45, 106, 79]],    // Valle bajo / ribera
    [0.32, [116, 165, 114]], // Planicie del valle
    [0.58, [186, 174, 128]], // Laderas medias
    [0.82, [145, 119, 98]],  // Sierra / escarpas
    [1.0, [222, 226, 230]],  // Cumbres altas
  ])
}

export function scaleCssGradient(scale: ColorScaleId): string {
  const stops = SCALE_STOPS[scale]
    .map(([pos, [r, g, b]]) => `rgb(${r},${g},${b}) ${Math.round(pos * 100)}%`)
    .join(', ')
  return `linear-gradient(90deg, ${stops})`
}
