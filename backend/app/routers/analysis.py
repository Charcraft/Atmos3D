from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.database import get_db
from app.db.models import DemModel, GeoPoint, Measurement, MeteorologyRecord, Station, StudyZone, User
from app.routers.interpolation import get_threshold_dict
from app.services.math_engine import classify_value

router = APIRouter(prefix="/analysis", tags=["Análisis Temporal y Dashboard (RF-08)"])


@router.get("/dashboard")
def get_dashboard_overview(
    pollutant: str = Query("PM2.5"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Panorama ejecutivo para la pantalla principal de Atmos3D."""
    total_stations = db.query(Station).count()
    active_stations = db.query(Station).filter(Station.is_active == True).count()
    total_measurements = db.query(Measurement).count()
    total_meteo = db.query(MeteorologyRecord).count()
    total_zones = db.query(StudyZone).count()
    total_points = db.query(GeoPoint).count()
    total_dems = db.query(DemModel).count()

    threshold = get_threshold_dict(db, pollutant)
    stations = {s.id: s for s in db.query(Station).all()}

    # Últimas mediciones por estación del contaminante seleccionado
    rows = (
        db.query(Measurement)
        .filter(Measurement.pollutant == pollutant)
        .order_by(desc(Measurement.measured_at))
        .all()
    )
    latest_per_station = {}
    daily_buckets = defaultdict(list)
    for m in rows:
        if m.station_id not in latest_per_station:
            latest_per_station[m.station_id] = m
        day_key = m.measured_at.strftime("%Y-%m-%d")
        daily_buckets[day_key].append(m.value)

    latest_list = []
    for st_id, m in latest_per_station.items():
        st = stations.get(st_id)
        if not st:
            continue
        cls = classify_value(m.value, threshold)
        latest_list.append(
            {
                "station_id": st.id,
                "station_code": st.code,
                "station_name": st.name,
                "latitude": st.latitude,
                "longitude": st.longitude,
                "elevation_msnm": st.elevation_msnm,
                "value": m.value,
                "unit": m.unit,
                "measured_at": m.measured_at.isoformat(),
                "classification": cls,
            }
        )
    latest_list.sort(key=lambda x: x["value"], reverse=True)

    vals = [x["value"] for x in latest_list]
    trend = []
    for d in sorted(daily_buckets.keys())[-14:]:
        b = daily_buckets[d]
        trend.append(
            {
                "date": d,
                "avg": round(sum(b) / len(b), 2),
                "max": round(max(b), 2),
                "min": round(min(b), 2),
            }
        )

    critical_count = sum(
        1 for x in latest_list if x["classification"]["code"] in ("sensitive", "unhealthy", "critical")
    )

    return {
        "pollutant": pollutant,
        "unit": threshold["default_unit"],
        "threshold": threshold,
        "counts": {
            "total_stations": total_stations,
            "active_stations": active_stations,
            "total_measurements": total_measurements,
            "total_meteorology": total_meteo,
            "total_zones": total_zones,
            "total_geo_points": total_points,
            "total_dems": total_dems,
        },
        "current_kpis": {
            "avg": round(sum(vals) / len(vals), 2) if vals else 0.0,
            "max": round(max(vals), 2) if vals else 0.0,
            "min": round(min(vals), 2) if vals else 0.0,
            "critical_stations": critical_count,
            "worst_station": latest_list[0] if latest_list else None,
        },
        "latest_by_station": latest_list,
        "trend_14d": trend,
    }


@router.get("/temporal")
def temporal_series(
    pollutant: str = Query("PM2.5"),
    granularity: str = Query("day", pattern="^(day|week|month|year)$"),
    station_id: Optional[int] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-08.1: Consultar mediciones agrupadas por día, semana, mes o año."""
    q = db.query(Measurement).filter(Measurement.pollutant == pollutant)
    if station_id is not None:
        q = q.filter(Measurement.station_id == station_id)
    if start_date:
        q = q.filter(Measurement.measured_at >= start_date)
    if end_date:
        q = q.filter(Measurement.measured_at <= end_date)

    rows = q.order_by(Measurement.measured_at.asc()).all()
    threshold = get_threshold_dict(db, pollutant)

    buckets = defaultdict(list)
    for m in rows:
        dt = m.measured_at
        if granularity == "day":
            key = dt.strftime("%Y-%m-%d")
        elif granularity == "week":
            iso = dt.isocalendar()
            key = f"{iso.year}-S{iso.week:02d}"
        elif granularity == "month":
            key = dt.strftime("%Y-%m")
        else:
            key = dt.strftime("%Y")
        buckets[key].append(m.value)

    series = []
    for k in sorted(buckets.keys()):
        v = buckets[k]
        avg_v = round(sum(v) / len(v), 2)
        series.append(
            {
                "period": k,
                "avg": avg_v,
                "max": round(max(v), 2),
                "min": round(min(v), 2),
                "count": len(v),
                "risk_level": classify_value(avg_v, threshold)["level"],
            }
        )

    all_vals = [m.value for m in rows]
    return {
        "pollutant": pollutant,
        "unit": threshold["default_unit"],
        "granularity": granularity,
        "threshold": threshold,
        "summary": {
            "count": len(all_vals),
            "avg": round(sum(all_vals) / len(all_vals), 2) if all_vals else 0.0,
            "max": round(max(all_vals), 2) if all_vals else 0.0,
            "min": round(min(all_vals), 2) if all_vals else 0.0,
        },
        "series": series,
    }


@router.get("/compare")
def compare_dates(
    pollutant: str = Query("PM2.5"),
    dates: str = Query(..., description="Fechas YYYY-MM-DD separadas por coma (mínimo 2)"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-08.2: Comparar las concentraciones de contaminantes entre dos o más fechas."""
    date_list = [d.strip() for d in dates.split(",") if d.strip()]
    if len(date_list) < 2:
        raise HTTPException(status_code=400, detail="Indica al menos dos fechas separadas por coma (YYYY-MM-DD).")

    parsed_dates: List[datetime] = []
    for d in date_list[:6]:
        try:
            parsed_dates.append(datetime.strptime(d, "%Y-%m-%d"))
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Formato de fecha inválido: '{d}'. Usa YYYY-MM-DD.")

    stations = db.query(Station).order_by(Station.code.asc()).all()
    threshold = get_threshold_dict(db, pollutant)

    date_summaries = []
    station_matrix = {
        s.id: {"station_code": s.code, "station_name": s.name, "values": {}} for s in stations
    }

    for raw_str, dt in zip(date_list, parsed_dates):
        day_start = dt.replace(tzinfo=timezone.utc)
        day_end = day_start + timedelta(days=1)
        rows = (
            db.query(Measurement)
            .filter(
                Measurement.pollutant == pollutant,
                Measurement.measured_at >= day_start,
                Measurement.measured_at < day_end,
            )
            .all()
        )
        by_st = defaultdict(list)
        for m in rows:
            by_st[m.station_id].append(m.value)

        all_day = [m.value for m in rows]
        date_summaries.append(
            {
                "date": raw_str,
                "count": len(all_day),
                "avg": round(sum(all_day) / len(all_day), 2) if all_day else None,
                "max": round(max(all_day), 2) if all_day else None,
                "min": round(min(all_day), 2) if all_day else None,
                "risk_level": (
                    classify_value(sum(all_day) / len(all_day), threshold)["level"] if all_day else "Sin datos"
                ),
            }
        )

        for s in stations:
            vals = by_st.get(s.id, [])
            station_matrix[s.id]["values"][raw_str] = round(sum(vals) / len(vals), 2) if vals else None

    # Calcular variación entre primera y última fecha seleccionada
    first_d, last_d = date_list[0], date_list[-1]
    comparison_rows = []
    for s in stations:
        row = station_matrix[s.id]
        v0 = row["values"].get(first_d)
        v1 = row["values"].get(last_d)
        delta = round(v1 - v0, 2) if (v0 is not None and v1 is not None) else None
        pct = round((v1 - v0) / v0 * 100.0, 1) if (v0 is not None and v1 is not None and v0 > 0) else None
        comparison_rows.append(
            {
                "station_code": row["station_code"],
                "station_name": row["station_name"],
                "values": row["values"],
                "delta": delta,
                "delta_pct": pct,
            }
        )

    return {
        "pollutant": pollutant,
        "unit": threshold["default_unit"],
        "dates": date_list[:6],
        "threshold": threshold,
        "date_summaries": date_summaries,
        "by_station": comparison_rows,
    }


@router.get("/available-dates")
def get_available_dates(
    pollutant: str = Query("PM2.5"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(Measurement.measured_at)
        .filter(Measurement.pollutant == pollutant)
        .order_by(desc(Measurement.measured_at))
        .all()
    )
    unique_dates = sorted({r[0].strftime("%Y-%m-%d") for r in rows}, reverse=True)
    return {"pollutant": pollutant, "dates": unique_dates}
