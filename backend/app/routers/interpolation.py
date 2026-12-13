from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.database import get_db
from app.db.models import DemModel, Measurement, PollutantThreshold, Station, StudyZone, User
from app.services.math_engine import classify_value, compute_spatial_analysis

router = APIRouter(prefix="/interpolation", tags=["Mapas de Contaminación y Zonas Críticas (RF-06, RF-07)"])


def get_threshold_dict(db: Session, pollutant: str) -> Dict[str, Any]:
    th = db.query(PollutantThreshold).filter(PollutantThreshold.pollutant == pollutant).first()
    if not th:
        return {
            "pollutant": pollutant,
            "display_name": pollutant,
            "default_unit": "ug/m3",
            "min_valid_value": 0.0,
            "max_valid_value": 500.0,
            "good_max": 15.0,
            "moderate_max": 35.0,
            "sensitive_max": 55.0,
            "unhealthy_max": 110.0,
        }
    return {
        "pollutant": th.pollutant,
        "display_name": th.display_name,
        "default_unit": th.default_unit,
        "min_valid_value": th.min_valid_value,
        "max_valid_value": th.max_valid_value,
        "good_max": th.good_max,
        "moderate_max": th.moderate_max,
        "sensitive_max": th.sensitive_max,
        "unhealthy_max": th.unhealthy_max,
    }


def collect_station_values(
    db: Session,
    pollutant: str,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    aggregation: str = "latest",
) -> List[Dict[str, Any]]:
    stations = db.query(Station).filter(Station.is_active == True).all()
    if not stations:
        return []
    station_map = {s.id: s for s in stations}

    q = db.query(Measurement).filter(
        Measurement.pollutant == pollutant,
        Measurement.station_id.in_(list(station_map.keys())),
    )
    if start_date:
        q = q.filter(Measurement.measured_at >= start_date)
    if end_date:
        q = q.filter(Measurement.measured_at <= end_date)
    rows = q.order_by(desc(Measurement.measured_at)).all()

    by_station = defaultdict(list)
    for m in rows:
        by_station[m.station_id].append(m)

    result = []
    for st_id, items in by_station.items():
        st = station_map[st_id]
        if aggregation == "avg":
            val = sum(x.value for x in items) / len(items)
            ts = items[0].measured_at
        elif aggregation == "max":
            best = max(items, key=lambda x: x.value)
            val = best.value
            ts = best.measured_at
        else:  # latest
            val = items[0].value
            ts = items[0].measured_at

        result.append(
            {
                "station_id": st.id,
                "station_code": st.code,
                "station_name": st.name,
                "location": st.location,
                "latitude": st.latitude,
                "longitude": st.longitude,
                "elevation_msnm": st.elevation_msnm,
                "value": round(float(val), 2),
                "unit": items[0].unit,
                "measured_at": ts.isoformat(),
                "sample_count": len(items),
            }
        )
    return result


def resolve_bounds(
    db: Session,
    stations_data: List[Dict[str, Any]],
    dem_id: Optional[int] = None,
    zone_id: Optional[int] = None,
) -> Dict[str, float]:
    if dem_id is not None:
        dem = db.query(DemModel).filter(DemModel.id == dem_id).first()
        if dem:
            return {
                "min_lat": dem.min_lat,
                "max_lat": dem.max_lat,
                "min_lon": dem.min_lon,
                "max_lon": dem.max_lon,
            }
    if zone_id is not None:
        zone = db.query(StudyZone).filter(StudyZone.id == zone_id).first()
        if zone:
            return {
                "min_lat": zone.min_lat,
                "max_lat": zone.max_lat,
                "min_lon": zone.min_lon,
                "max_lon": zone.max_lon,
            }
    # Usar bounds del DEM más reciente si existe para alineación perfecta 2D <-> 3D
    latest_dem = db.query(DemModel).order_by(desc(DemModel.id)).first()
    if latest_dem:
        return {
            "min_lat": latest_dem.min_lat,
            "max_lat": latest_dem.max_lat,
            "min_lon": latest_dem.min_lon,
            "max_lon": latest_dem.max_lon,
        }
    lats = [s["latitude"] for s in stations_data]
    lons = [s["longitude"] for s in stations_data]
    pad_lat = max(0.02, (max(lats) - min(lats)) * 0.15)
    pad_lon = max(0.02, (max(lons) - min(lons)) * 0.15)
    return {
        "min_lat": min(lats) - pad_lat,
        "max_lat": max(lats) + pad_lat,
        "min_lon": min(lons) - pad_lon,
        "max_lon": max(lons) + pad_lon,
    }


@router.get("/map")
def generate_pollution_map(
    pollutant: str = Query("PM2.5"),
    method: str = Query("kriging", pattern="^(idw|kriging)$"),
    power: float = Query(2.0, ge=0.5, le=6.0),
    variogram_model: str = Query("spherical", pattern="^(spherical|exponential|gaussian)$"),
    grid_size: int = Query(40, ge=15, le=70),
    aggregation: str = Query("latest", pattern="^(latest|avg|max)$"),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    dem_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    RF-06 & RF-07: Genera mapa espacial de contaminación con IDW o Kriging Ordinario,
    superficie estimada, varianza de Kriging, gradiente ∇C(x,y), hotspots y mapa de calor.
    """
    stations_data = collect_station_values(db, pollutant, start_date, end_date, aggregation)
    if not stations_data:
        raise HTTPException(
            status_code=404,
            detail=f"No se encontraron mediciones de {pollutant} para el periodo indicado.",
        )
    threshold = get_threshold_dict(db, pollutant)
    bounds = resolve_bounds(db, stations_data, dem_id=dem_id, zone_id=zone_id)

    result = compute_spatial_analysis(
        stations_data=stations_data,
        bounds=bounds,
        threshold=threshold,
        method=method,
        grid_size=grid_size,
        power=power,
        variogram_model=variogram_model,
    )
    result["pollutant"] = pollutant
    result["unit"] = stations_data[0]["unit"]
    result["aggregation"] = aggregation
    return result


@router.get("/critical-zones")
def get_critical_zones(
    pollutant: str = Query("PM2.5"),
    method: str = Query("kriging", pattern="^(idw|kriging)$"),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-07: Zonas críticas, ranking de estaciones, estadísticas y clasificación por umbrales."""
    stations_data = collect_station_values(db, pollutant, start_date, end_date, aggregation="avg")
    if not stations_data:
        raise HTTPException(status_code=404, detail=f"No hay registros para {pollutant}.")
    threshold = get_threshold_dict(db, pollutant)
    bounds = resolve_bounds(db, stations_data)
    spatial = compute_spatial_analysis(
        stations_data=stations_data,
        bounds=bounds,
        threshold=threshold,
        method=method,
        grid_size=36,
    )

    # Ranking completo con mín/máx/prom reales por estación
    q = db.query(Measurement).filter(Measurement.pollutant == pollutant)
    if start_date:
        q = q.filter(Measurement.measured_at >= start_date)
    if end_date:
        q = q.filter(Measurement.measured_at <= end_date)
    rows = q.all()
    stations_map = {s.id: s for s in db.query(Station).all()}

    grouped = defaultdict(list)
    for m in rows:
        grouped[m.station_id].append(m.value)

    ranking = []
    for st_id, vals in grouped.items():
        st = stations_map.get(st_id)
        if not st:
            continue
        avg_v = round(sum(vals) / len(vals), 2)
        cls = classify_value(avg_v, threshold)
        ranking.append(
            {
                "station_id": st.id,
                "station_code": st.code,
                "station_name": st.name,
                "elevation_msnm": st.elevation_msnm,
                "avg": avg_v,
                "max": round(max(vals), 2),
                "min": round(min(vals), 2),
                "count": len(vals),
                "risk_level": cls["level"],
                "risk_code": cls["code"],
                "color": cls["color"],
            }
        )
    ranking.sort(key=lambda r: r["avg"], reverse=True)

    return {
        "pollutant": pollutant,
        "unit": threshold["default_unit"],
        "threshold": threshold,
        "real_stats": spatial["real_stats"],
        "estimated_stats": spatial["estimated_stats"],
        "risk_breakdown_pct": spatial["risk_breakdown_pct"],
        "hotspots": spatial["hotspots"],
        "heatmap_points": spatial["heatmap_points"],
        "station_ranking": ranking,
        "math_details": spatial["math_details"],
    }
