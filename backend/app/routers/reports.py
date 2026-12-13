from collections import Counter, defaultdict
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.database import get_db
from app.db.models import Measurement, MeteorologyRecord, Station, User
from app.routers.interpolation import collect_station_values, get_threshold_dict, resolve_bounds
from app.services.math_engine import classify_value, compute_spatial_analysis
from app.services.report_service import (
    generate_critical_zones_report_pdf,
    generate_pollutant_report_pdf,
    generate_station_report_pdf,
    rows_to_csv_bytes,
)

router = APIRouter(prefix="/reports", tags=["Generación de Reportes (RF-09, RF-07.7, RF-06.9)"])


@router.get("/pollutant")
def report_by_pollutant(
    pollutant: str = Query("PM2.5"),
    format: str = Query("pdf", pattern="^(pdf|csv)$"),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-09.1: Generar reportes de concentraciones por contaminante (PDF o CSV)."""
    q = db.query(Measurement).filter(Measurement.pollutant == pollutant)
    if start_date:
        q = q.filter(Measurement.measured_at >= start_date)
    if end_date:
        q = q.filter(Measurement.measured_at <= end_date)
    rows = q.order_by(desc(Measurement.measured_at)).all()
    if not rows:
        raise HTTPException(status_code=404, detail=f"No hay mediciones disponibles para {pollutant}.")

    stations = {s.id: s for s in db.query(Station).all()}
    threshold = get_threshold_dict(db, pollutant)
    unit = rows[0].unit

    if format == "csv":
        headers = ["ID", "Codigo Estacion", "Estacion", "Contaminante", "Valor", "Unidad", "Fecha Hora", "Origen"]
        data = [
            [
                m.id,
                stations[m.station_id].code if m.station_id in stations else "",
                stations[m.station_id].name if m.station_id in stations else "",
                m.pollutant,
                m.value,
                m.unit,
                m.measured_at.isoformat(),
                m.source,
            ]
            for m in rows
        ]
        csv_bytes = rows_to_csv_bytes(headers, data)
        return Response(
            content=csv_bytes,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="reporte_{pollutant}.csv"'},
        )

    vals = [m.value for m in rows]
    stats = {
        "max": round(max(vals), 2),
        "min": round(min(vals), 2),
        "avg": round(sum(vals) / len(vals), 2),
        "count": len(vals),
    }
    by_st = defaultdict(list)
    for m in rows:
        by_st[m.station_id].append(m.value)

    ranking = []
    for st_id, sv in by_st.items():
        st = stations.get(st_id)
        if not st:
            continue
        avg_v = round(sum(sv) / len(sv), 2)
        ranking.append(
            {
                "station_code": st.code,
                "station_name": st.name,
                "avg": avg_v,
                "max": round(max(sv), 2),
                "min": round(min(sv), 2),
                "risk_level": classify_value(avg_v, threshold)["level"],
            }
        )
    ranking.sort(key=lambda r: r["avg"], reverse=True)

    recent_rows = [
        {
            "measured_at": m.measured_at.isoformat(),
            "station_name": stations[m.station_id].name if m.station_id in stations else str(m.station_id),
            "value": m.value,
            "unit": m.unit,
            "source": m.source,
        }
        for m in rows[:30]
    ]
    period_label = (
        f"{start_date.strftime('%Y-%m-%d')} a {end_date.strftime('%Y-%m-%d')}"
        if (start_date and end_date)
        else "Histórico completo"
    )
    pdf_bytes = generate_pollutant_report_pdf(pollutant, unit, stats, ranking, recent_rows, period_label)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="reporte_contaminante_{pollutant}.pdf"'},
    )


@router.get("/station/{station_id}")
def report_by_station(
    station_id: int,
    format: str = Query("pdf", pattern="^(pdf|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-09.2: Generar reportes por estación de monitoreo (PDF o CSV)."""
    st = db.query(Station).filter(Station.id == station_id).first()
    if not st:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")

    measurements = (
        db.query(Measurement)
        .filter(Measurement.station_id == station_id)
        .order_by(desc(Measurement.measured_at))
        .all()
    )
    meteos = db.query(MeteorologyRecord).filter(MeteorologyRecord.station_id == station_id).all()

    if format == "csv":
        headers = ["ID", "Estacion", "Contaminante", "Valor", "Unidad", "Fecha Hora", "Origen"]
        data = [
            [m.id, st.code, m.pollutant, m.value, m.unit, m.measured_at.isoformat(), m.source]
            for m in measurements
        ]
        csv_bytes = rows_to_csv_bytes(headers, data)
        return Response(
            content=csv_bytes,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="reporte_estacion_{st.code}.csv"'},
        )

    by_pol = defaultdict(list)
    units = {}
    for m in measurements:
        by_pol[m.pollutant].append(m.value)
        units[m.pollutant] = m.unit

    pol_summary = []
    for pol, vals in sorted(by_pol.items()):
        th = get_threshold_dict(db, pol)
        avg_v = round(sum(vals) / len(vals), 2)
        pol_summary.append(
            {
                "pollutant": pol,
                "unit": units[pol],
                "avg": avg_v,
                "max": round(max(vals), 2),
                "min": round(min(vals), 2),
                "count": len(vals),
                "risk_level": classify_value(avg_v, th)["level"],
            }
        )

    meteo_summary = {}
    if meteos:
        meteo_summary = {
            "avg_temp_c": round(sum(r.temperature_c for r in meteos) / len(meteos), 1),
            "avg_wind_ms": round(sum(r.wind_speed_ms for r in meteos) / len(meteos), 2),
            "dominant_cardinal": Counter(r.wind_cardinal for r in meteos).most_common(1)[0][0],
        }

    station_dict = {
        "code": st.code,
        "name": st.name,
        "location": st.location,
        "description": st.description,
        "latitude": st.latitude,
        "longitude": st.longitude,
        "elevation_msnm": st.elevation_msnm,
        "is_active": st.is_active,
    }
    recent = [
        {
            "measured_at": m.measured_at.isoformat(),
            "pollutant": m.pollutant,
            "value": m.value,
            "unit": m.unit,
            "source": m.source,
        }
        for m in measurements[:30]
    ]
    pdf_bytes = generate_station_report_pdf(station_dict, pol_summary, meteo_summary, recent)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="reporte_estacion_{st.code}.pdf"'},
    )


@router.get("/critical-zones")
def report_critical_zones(
    pollutant: str = Query("PM2.5"),
    method: str = Query("kriging", pattern="^(idw|kriging)$"),
    format: str = Query("pdf", pattern="^(pdf|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-07.7 & RF-06.9: Reporte PDF/CSV de zonas críticas e interpolación espacial."""
    stations_data = collect_station_values(db, pollutant, aggregation="latest")
    if not stations_data:
        raise HTTPException(status_code=404, detail=f"No hay mediciones para {pollutant}.")
    threshold = get_threshold_dict(db, pollutant)
    bounds = resolve_bounds(db, stations_data)
    spatial = compute_spatial_analysis(
        stations_data=stations_data,
        bounds=bounds,
        threshold=threshold,
        method=method,
        grid_size=36,
    )

    if format == "csv":
        headers = ["Latitud", "Longitud", "Estimado", "Nivel Riesgo", "Gradiente", "Estacion Cercana", "Dist km"]
        data = [
            [
                h["latitude"],
                h["longitude"],
                h["estimated_value"],
                h["risk_level"],
                h["gradient_magnitude"],
                h["nearest_station"],
                h["distance_to_nearest_station_km"],
            ]
            for h in spatial["hotspots"]
        ]
        csv_bytes = rows_to_csv_bytes(headers, data)
        return Response(
            content=csv_bytes,
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="zonas_criticas_{pollutant}.csv"'},
        )

    pdf_bytes = generate_critical_zones_report_pdf(pollutant, stations_data[0]["unit"], spatial)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="reporte_zonas_criticas_{pollutant}.pdf"'},
    )
