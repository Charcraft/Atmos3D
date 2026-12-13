from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

RoleLiteral = Literal["admin", "tecnico", "analista", "consulta"]
PollutantLiteral = Literal["PM2.5", "PM10", "NO2", "SO2", "CO", "O3"]
UnitLiteral = Literal["ug/m3", "ppm"]


# ---------- AUTH & USERS (RF-10) ----------
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=4, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    username: str
    role: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
    permissions: List[str]


class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=6, max_length=128)
    role: RoleLiteral = "consulta"
    is_active: bool = True


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    email: Optional[EmailStr] = None
    role: Optional[RoleLiteral] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(None, min_length=6, max_length=128)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=4)
    new_password: str = Field(..., min_length=6, max_length=128)


# ---------- GEOGRAPHY (RF-01) ----------
class GeoPointCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    elevation_msnm: float = Field(..., ge=-500.0, le=9000.0)
    category: str = Field("topografia", max_length=60)
    notes: Optional[str] = None
    zone_id: Optional[int] = None


class GeoPointUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    elevation_msnm: Optional[float] = Field(None, ge=-500.0, le=9000.0)
    category: Optional[str] = Field(None, max_length=60)
    notes: Optional[str] = None
    zone_id: Optional[int] = None


class GeoPointResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    latitude: float
    longitude: float
    elevation_msnm: float
    category: str
    notes: Optional[str]
    zone_id: Optional[int]
    created_at: datetime


class StudyZoneCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = None
    polygon_geojson: Dict[str, Any]

    @field_validator("polygon_geojson")
    @classmethod
    def validate_polygon(cls, v: Dict[str, Any]) -> Dict[str, Any]:
        geom = v.get("geometry", v)
        if geom.get("type") != "Polygon":
            raise ValueError("El polígono debe ser un GeoJSON de tipo Polygon.")
        coords = geom.get("coordinates", [])
        if not coords or not coords[0] or len(coords[0]) < 4:
            raise ValueError("El polígono debe contener al menos 3 vértices (4 puntos cerrados).")
        for lon, lat in coords[0]:
            if not (-90.0 <= float(lat) <= 90.0) or not (-180.0 <= float(lon) <= 180.0):
                raise ValueError(f"Coordenada inválida en polígono: ({lat}, {lon}).")
        return geom


class StudyZoneResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    polygon_geojson: Dict[str, Any]
    min_lat: float
    max_lat: float
    min_lon: float
    max_lon: float
    area_km2: Optional[float]
    created_at: datetime


# ---------- DEM / 3D TERRAIN (RF-02) ----------
class DemSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    source_format: str
    rows: int
    cols: int
    min_lat: float
    max_lat: float
    min_lon: float
    max_lon: float
    min_elevation: float
    max_elevation: float
    avg_elevation: float
    zone_id: Optional[int]
    created_at: datetime


class DemDetailResponse(DemSummaryResponse):
    elevation_grid: List[List[float]]


# ---------- STATIONS (RF-03) ----------
class StationCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = None
    location: str = Field(..., min_length=2, max_length=220)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    elevation_msnm: float = Field(..., ge=-500.0, le=9000.0)
    is_active: bool = True
    zone_id: Optional[int] = None


class StationUpdate(BaseModel):
    code: Optional[str] = Field(None, min_length=2, max_length=40)
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    description: Optional[str] = None
    location: Optional[str] = Field(None, min_length=2, max_length=220)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    elevation_msnm: Optional[float] = Field(None, ge=-500.0, le=9000.0)
    is_active: Optional[bool] = None
    zone_id: Optional[int] = None


class StationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    description: Optional[str]
    location: str
    latitude: float
    longitude: float
    elevation_msnm: float
    is_active: bool
    zone_id: Optional[int]
    created_at: datetime
    updated_at: datetime


# ---------- THRESHOLDS (RF-04.10, RF-07.2) ----------
class ThresholdResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    pollutant: str
    display_name: str
    default_unit: str
    min_valid_value: float
    max_valid_value: float
    good_max: float
    moderate_max: float
    sensitive_max: float
    unhealthy_max: float


class ThresholdUpdate(BaseModel):
    min_valid_value: Optional[float] = Field(None, ge=0.0)
    max_valid_value: Optional[float] = Field(None, gt=0.0)
    good_max: Optional[float] = Field(None, gt=0.0)
    moderate_max: Optional[float] = Field(None, gt=0.0)
    sensitive_max: Optional[float] = Field(None, gt=0.0)
    unhealthy_max: Optional[float] = Field(None, gt=0.0)


# ---------- MEASUREMENTS (RF-04) ----------
class MeasurementCreate(BaseModel):
    station_id: int
    pollutant: PollutantLiteral
    value: float = Field(..., ge=0.0)
    unit: UnitLiteral = "ug/m3"
    measured_at: datetime
    notes: Optional[str] = None


class MeasurementUpdate(BaseModel):
    station_id: Optional[int] = None
    pollutant: Optional[PollutantLiteral] = None
    value: Optional[float] = Field(None, ge=0.0)
    unit: Optional[UnitLiteral] = None
    measured_at: Optional[datetime] = None
    notes: Optional[str] = None


class MeasurementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    station_id: int
    station_code: Optional[str] = None
    station_name: Optional[str] = None
    pollutant: str
    value: float
    unit: str
    measured_at: datetime
    source: str
    notes: Optional[str]
    created_at: datetime


# ---------- METEOROLOGY (RF-05) ----------
class MeteorologyCreate(BaseModel):
    station_id: int
    temperature_c: float = Field(..., ge=-60.0, le=65.0)
    wind_speed: float = Field(..., ge=0.0, le=540.0)
    wind_speed_unit: Literal["m/s", "km/h"] = "m/s"
    wind_direction_deg: float = Field(..., ge=0.0, le=360.0)
    observed_at: datetime
    notes: Optional[str] = None


class MeteorologyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    station_id: int
    station_code: Optional[str] = None
    station_name: Optional[str] = None
    temperature_c: float
    wind_speed_ms: float
    wind_speed_kmh: float = 0.0
    wind_direction_deg: float
    wind_cardinal: str
    observed_at: datetime
    notes: Optional[str]
    created_at: datetime
