export type RoleCode = 'admin' | 'tecnico' | 'analista' | 'consulta'
export type PollutantCode = 'PM2.5' | 'PM10' | 'NO2' | 'SO2' | 'CO' | 'O3'

export interface User {
  id: number
  full_name: string
  email: string
  username: string
  role: RoleCode
  is_active: boolean
  created_at: string
}

export interface Threshold {
  id?: number
  pollutant: PollutantCode
  display_name: string
  default_unit: 'ug/m3' | 'ppm'
  min_valid_value: number
  max_valid_value: number
  good_max: number
  moderate_max: number
  sensitive_max: number
  unhealthy_max: number
}

export interface StudyZone {
  id: number
  name: string
  description?: string | null
  polygon_geojson: {
    type: 'Polygon'
    coordinates: number[][][]
  }
  min_lat: number
  max_lat: number
  min_lon: number
  max_lon: number
  area_km2?: number | null
  created_at: string
}

export interface GeoPoint {
  id: number
  name: string
  latitude: number
  longitude: number
  elevation_msnm: number
  category: string
  notes?: string | null
  zone_id?: number | null
  created_at: string
}

export interface DemSummary {
  id: number
  name: string
  description?: string | null
  source_format: string
  rows: number
  cols: number
  min_lat: number
  max_lat: number
  min_lon: number
  max_lon: number
  min_elevation: number
  max_elevation: number
  avg_elevation: number
  zone_id?: number | null
  created_at: string
}

export interface DemDetail extends DemSummary {
  elevation_grid: number[][]
}

export interface Station {
  id: number
  code: string
  name: string
  description?: string | null
  location: string
  latitude: number
  longitude: number
  elevation_msnm: number
  is_active: boolean
  zone_id?: number | null
  created_at: string
  updated_at: string
}

export interface Measurement {
  id: number
  station_id: number
  station_code?: string
  station_name?: string
  pollutant: PollutantCode
  value: number
  unit: string
  measured_at: string
  source: string
  notes?: string | null
  created_at: string
}

export interface MeteorologyRecord {
  id: number
  station_id: number
  station_code?: string
  station_name?: string
  temperature_c: number
  wind_speed_ms: number
  wind_speed_kmh: number
  wind_direction_deg: number
  wind_cardinal: string
  observed_at: string
  notes?: string | null
  created_at: string
}

export interface RiskClassification {
  level: string
  code: 'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'critical'
  color: string
}

export interface MeasuredStationPoint {
  station_id: number
  station_code: string
  station_name: string
  location: string
  latitude: number
  longitude: number
  elevation_msnm: number
  value: number
  unit: string
  measured_at: string
  sample_count: number
  is_real_measurement: boolean
  classification: RiskClassification
}

export interface Hotspot {
  latitude: number
  longitude: number
  estimated_value: number
  risk_level: string
  risk_code: string
  color: string
  gradient_magnitude: number
  nearest_station: string
  distance_to_nearest_station_km: number
  is_estimated: boolean
}

export interface GradientVector {
  lat: number
  lon: number
  dx: number
  dy: number
  magnitude: number
  value: number
}

export interface SpatialMapResult {
  pollutant: PollutantCode
  unit: string
  aggregation: string
  bounds: {
    min_lat: number
    max_lat: number
    min_lon: number
    max_lon: number
  }
  grid_rows: number
  grid_cols: number
  grid_lats: number[]
  grid_lons: number[]
  estimated_grid: number[][]
  variance_grid: number[][] | null
  measured_stations: MeasuredStationPoint[]
  hotspots: Hotspot[]
  heatmap_points: [number, number, number][]
  gradient_vectors: GradientVector[]
  risk_breakdown_pct: {
    good: number
    moderate: number
    sensitive: number
    unhealthy: number
    critical: number
  }
  real_stats: {
    max: number
    min: number
    avg: number
    std: number
    count: number
  }
  estimated_stats: {
    max: number
    min: number
    avg: number
    std: number
    max_gradient_per_km: number
  }
  threshold: Threshold
  math_details: Record<string, string | number>
  estimation_disclaimer: string
}
