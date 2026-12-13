from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    username = Column(String(80), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    # Roles: admin | tecnico | analista | consulta
    role = Column(String(30), nullable=False, default="consulta")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class StudyZone(Base):
    __tablename__ = "study_zones"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    # GeoJSON Polygon or Feature
    polygon_geojson = Column(JSON, nullable=False)
    min_lat = Column(Float, nullable=False)
    max_lat = Column(Float, nullable=False)
    min_lon = Column(Float, nullable=False)
    max_lon = Column(Float, nullable=False)
    area_km2 = Column(Float, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    geo_points = relationship("GeoPoint", back_populates="zone")
    stations = relationship("Station", back_populates="zone")
    dem_models = relationship("DemModel", back_populates="zone")


class GeoPoint(Base):
    __tablename__ = "geo_points"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation_msnm = Column(Float, nullable=False)
    category = Column(String(60), nullable=False, default="topografia")
    notes = Column(Text, nullable=True)
    zone_id = Column(Integer, ForeignKey("study_zones.id", ondelete="SET NULL"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    zone = relationship("StudyZone", back_populates="geo_points")


class DemModel(Base):
    __tablename__ = "dem_models"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    source_format = Column(String(40), nullable=False, default="asc")
    rows = Column(Integer, nullable=False)
    cols = Column(Integer, nullable=False)
    min_lat = Column(Float, nullable=False)
    max_lat = Column(Float, nullable=False)
    min_lon = Column(Float, nullable=False)
    max_lon = Column(Float, nullable=False)
    min_elevation = Column(Float, nullable=False)
    max_elevation = Column(Float, nullable=False)
    avg_elevation = Column(Float, nullable=False)
    # Matriz 2D [rows][cols] con elevaciones en m.s.n.m. (fila 0 = max_lat norte -> fila N-1 = min_lat sur)
    elevation_grid = Column(JSON, nullable=False)
    zone_id = Column(Integer, ForeignKey("study_zones.id", ondelete="SET NULL"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    zone = relationship("StudyZone", back_populates="dem_models")


class Station(Base):
    __tablename__ = "stations"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(40), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    location = Column(String(220), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation_msnm = Column(Float, nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    zone_id = Column(Integer, ForeignKey("study_zones.id", ondelete="SET NULL"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    zone = relationship("StudyZone", back_populates="stations")
    measurements = relationship("Measurement", back_populates="station", cascade="all, delete-orphan")
    meteorology_records = relationship(
        "MeteorologyRecord", back_populates="station", cascade="all, delete-orphan"
    )


class PollutantThreshold(Base):
    __tablename__ = "pollutant_thresholds"

    id = Column(Integer, primary_key=True, index=True)
    pollutant = Column(String(20), unique=True, nullable=False, index=True)
    display_name = Column(String(100), nullable=False)
    default_unit = Column(String(20), nullable=False)
    min_valid_value = Column(Float, nullable=False, default=0.0)
    max_valid_value = Column(Float, nullable=False)
    good_max = Column(Float, nullable=False)
    moderate_max = Column(Float, nullable=False)
    sensitive_max = Column(Float, nullable=False)
    unhealthy_max = Column(Float, nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class Measurement(Base):
    __tablename__ = "measurements"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(
        Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    pollutant = Column(String(20), nullable=False, index=True)  # PM2.5, PM10, NO2, SO2, CO, O3
    value = Column(Float, nullable=False)
    unit = Column(String(20), nullable=False)  # ug/m3 | ppm
    measured_at = Column(DateTime(timezone=True), nullable=False, index=True)
    source = Column(String(40), nullable=False, default="manual")  # manual | csv | excel | seed
    notes = Column(Text, nullable=True)
    recorded_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    station = relationship("Station", back_populates="measurements")


class MeteorologyRecord(Base):
    __tablename__ = "meteorology_records"

    id = Column(Integer, primary_key=True, index=True)
    station_id = Column(
        Integer, ForeignKey("stations.id", ondelete="CASCADE"), nullable=False, index=True
    )
    temperature_c = Column(Float, nullable=False)
    wind_speed_ms = Column(Float, nullable=False)
    wind_direction_deg = Column(Float, nullable=False)
    wind_cardinal = Column(String(4), nullable=False)
    observed_at = Column(DateTime(timezone=True), nullable=False, index=True)
    notes = Column(Text, nullable=True)
    recorded_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    station = relationship("Station", back_populates="meteorology_records")
