-- ============================================================================
-- Atmos3D - Sistema de Monitoreo de Contaminación del Aire
-- Esquema relacional PostgreSQL 15+ (compatible con AWS RDS y PostgreSQL local)
-- Universidad Politécnica de Chiapas · Cálculo de Varias Variables 4C
-- Equipo: Carlos de Jesús Martínez Pineda (253432), Carlos Alarcón Valencia
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    username VARCHAR(80) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'tecnico', 'analista', 'consulta')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    polygon_geojson JSONB NOT NULL,
    min_lat DOUBLE PRECISION NOT NULL CHECK (min_lat BETWEEN -90 AND 90),
    max_lat DOUBLE PRECISION NOT NULL CHECK (max_lat BETWEEN -90 AND 90),
    min_lon DOUBLE PRECISION NOT NULL CHECK (min_lon BETWEEN -180 AND 180),
    max_lon DOUBLE PRECISION NOT NULL CHECK (max_lon BETWEEN -180 AND 180),
    area_km2 DOUBLE PRECISION,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS geo_points (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    elevation_msnm DOUBLE PRECISION NOT NULL CHECK (elevation_msnm BETWEEN -500 AND 9000),
    category VARCHAR(60) NOT NULL DEFAULT 'topografia',
    notes TEXT,
    zone_id INTEGER REFERENCES study_zones(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS dem_models (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    source_format VARCHAR(40) NOT NULL DEFAULT 'asc',
    rows INTEGER NOT NULL CHECK (rows >= 2),
    cols INTEGER NOT NULL CHECK (cols >= 2),
    min_lat DOUBLE PRECISION NOT NULL,
    max_lat DOUBLE PRECISION NOT NULL,
    min_lon DOUBLE PRECISION NOT NULL,
    max_lon DOUBLE PRECISION NOT NULL,
    min_elevation DOUBLE PRECISION NOT NULL,
    max_elevation DOUBLE PRECISION NOT NULL,
    avg_elevation DOUBLE PRECISION NOT NULL,
    elevation_grid JSONB NOT NULL,
    zone_id INTEGER REFERENCES study_zones(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stations (
    id SERIAL PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    location VARCHAR(220) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    elevation_msnm DOUBLE PRECISION NOT NULL CHECK (elevation_msnm BETWEEN -500 AND 9000),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    zone_id INTEGER REFERENCES study_zones(id) ON DELETE SET NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pollutant_thresholds (
    id SERIAL PRIMARY KEY,
    pollutant VARCHAR(20) NOT NULL UNIQUE CHECK (pollutant IN ('PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'O3')),
    display_name VARCHAR(100) NOT NULL,
    default_unit VARCHAR(20) NOT NULL CHECK (default_unit IN ('ug/m3', 'ppm')),
    min_valid_value DOUBLE PRECISION NOT NULL DEFAULT 0,
    max_valid_value DOUBLE PRECISION NOT NULL,
    good_max DOUBLE PRECISION NOT NULL,
    moderate_max DOUBLE PRECISION NOT NULL,
    sensitive_max DOUBLE PRECISION NOT NULL,
    unhealthy_max DOUBLE PRECISION NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS measurements (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    pollutant VARCHAR(20) NOT NULL CHECK (pollutant IN ('PM2.5', 'PM10', 'NO2', 'SO2', 'CO', 'O3')),
    value DOUBLE PRECISION NOT NULL CHECK (value >= 0),
    unit VARCHAR(20) NOT NULL CHECK (unit IN ('ug/m3', 'ppm')),
    measured_at TIMESTAMP WITH TIME ZONE NOT NULL,
    source VARCHAR(40) NOT NULL DEFAULT 'manual',
    notes TEXT,
    recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meteorology_records (
    id SERIAL PRIMARY KEY,
    station_id INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    temperature_c DOUBLE PRECISION NOT NULL CHECK (temperature_c BETWEEN -60 AND 65),
    wind_speed_ms DOUBLE PRECISION NOT NULL CHECK (wind_speed_ms >= 0 AND wind_speed_ms <= 150),
    wind_direction_deg DOUBLE PRECISION NOT NULL CHECK (wind_direction_deg >= 0 AND wind_direction_deg <= 360),
    wind_cardinal VARCHAR(4) NOT NULL,
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    notes TEXT,
    recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_measurements_station_time ON measurements (station_id, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_measurements_pollutant_time ON measurements (pollutant, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_meteo_station_time ON meteorology_records (station_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_geo_points_zone ON geo_points (zone_id);
CREATE INDEX IF NOT EXISTS idx_stations_active ON stations (is_active);
