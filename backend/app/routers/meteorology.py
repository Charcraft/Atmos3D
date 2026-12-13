from collections import defaultdict
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Measurement, MeteorologyRecord, Station, User
from app.db.seed import degrees_to_cardinal
from app.schemas.schemas import MeteorologyCreate, MeteorologyResponse
from app.services.math_engine import compute_pearson

router = APIRouter(prefix="/meteorology", tags=["Variables Meteorológicas (RF-05)"])


def _to_response(r: MeteorologyRecord, station_map: dict) -> MeteorologyResponse:
    st = station_map.get(r.station_id)
    return MeteorologyResponse(
        id=r.id,
        station_id=r.station_id,
        station_code=st.code if st else None,
        station_name=st.name if st else None,
        temperature_c=r.temperature_c,
        wind_speed_ms=r.wind_speed_ms,
        wind_speed_kmh=round(r.wind_speed_ms * 3.6, 2),
        wind_direction_deg=r.wind_direction_deg,
        wind_cardinal=r.wind_cardinal,
        observed_at=r.observed_at,
        notes=r.notes,
        created_at=r.created_at,
    )


@router.get("", response_model=List[MeteorologyResponse])
def list_meteorology(
    station_id: Optional[int] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    limit: int = Query(150, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-05.6: Consultar historial meteorológico."""
    q = db.query(MeteorologyRecord)
    if station_id is not None:
        q = q.filter(MeteorologyRecord.station_id == station_id)
    if start_date:
        q = q.filter(MeteorologyRecord.observed_at >= start_date)
    if end_date:
        q = q.filter(MeteorologyRecord.observed_at <= end_date)
    rows = q.order_by(desc(MeteorologyRecord.observed_at), desc(MeteorologyRecord.id)).limit(limit).all()
    stations = {s.id: s for s in db.query(Station).all()}
    return [_to_response(r, stations) for r in rows]


@router.post("", response_model=MeteorologyResponse, status_code=status.HTTP_201_CREATED)
def create_meteorology(
    payload: MeteorologyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    """RF-05.1..RF-05.5: Registrar temperatura, velocidad del viento (m/s o km/h) y dirección."""
    st = db.query(Station).filter(Station.id == payload.station_id).first()
    if not st:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")

    speed_ms = payload.wind_speed / 3.6 if payload.wind_speed_unit == "km/h" else payload.wind_speed
    rec = MeteorologyRecord(
        station_id=payload.station_id,
        temperature_c=round(payload.temperature_c, 2),
        wind_speed_ms=round(speed_ms, 2),
        wind_direction_deg=round(payload.wind_direction_deg % 360.0, 1),
        wind_cardinal=degrees_to_cardinal(payload.wind_direction_deg),
        observed_at=payload.observed_at,
        notes=payload.notes,
        recorded_by=current_user.id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _to_response(rec, {st.id: st})


@router.delete("/{record_id}")
def delete_meteorology(
    record_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    rec = db.query(MeteorologyRecord).filter(MeteorologyRecord.id == record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Registro meteorológico no encontrado.")
    db.delete(rec)
    db.commit()
    return {"message": f"Registro meteorológico #{record_id} eliminado."}


@router.get("/correlation")
def correlate_meteorology_with_pollutant(
    pollutant: str = Query("PM2.5"),
    station_id: Optional[int] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-05.7: Relacionar variables meteorológicas (temperatura y viento) con concentraciones de contaminantes."""
    mq = db.query(Measurement).filter(Measurement.pollutant == pollutant)
    meq = db.query(MeteorologyRecord)
    if station_id is not None:
        mq = mq.filter(Measurement.station_id == station_id)
        meq = meq.filter(MeteorologyRecord.station_id == station_id)
    if start_date:
        mq = mq.filter(Measurement.measured_at >= start_date)
        meq = meq.filter(MeteorologyRecord.observed_at >= start_date)
    if end_date:
        mq = mq.filter(Measurement.measured_at <= end_date)
        meq = meq.filter(MeteorologyRecord.observed_at <= end_date)

    measurements = mq.all()
    meteos = meq.all()
    stations = {s.id: s for s in db.query(Station).all()}

    # Emparejar por (station_id, hora redondeada)
    meteo_index = {}
    for r in meteos:
        key = (r.station_id, r.observed_at.strftime("%Y-%m-%d %H"))
        meteo_index[key] = r

    paired = []
    temps, winds, vals = [], [], []
    wind_sectors = defaultdict(list)

    for m in measurements:
        key = (m.station_id, m.measured_at.strftime("%Y-%m-%d %H"))
        mr = meteo_index.get(key)
        if not mr:
            continue
        st = stations.get(m.station_id)
        temps.append(mr.temperature_c)
        winds.append(mr.wind_speed_ms)
        vals.append(m.value)
        wind_sectors[mr.wind_cardinal].append((mr.wind_speed_ms, m.value))
        paired.append(
            {
                "station_code": st.code if st else str(m.station_id),
                "station_name": st.name if st else "",
                "timestamp": m.measured_at.isoformat(),
                "pollutant_value": m.value,
                "unit": m.unit,
                "temperature_c": mr.temperature_c,
                "wind_speed_ms": mr.wind_speed_ms,
                "wind_speed_kmh": round(mr.wind_speed_ms * 3.6, 1),
                "wind_direction_deg": mr.wind_direction_deg,
                "wind_cardinal": mr.wind_cardinal,
            }
        )

    r_temp = compute_pearson(temps, vals)
    r_wind = compute_pearson(winds, vals)

    cardinal_order = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
    wind_rose = []
    for c in cardinal_order:
        items = wind_sectors.get(c, [])
        wind_rose.append(
            {
                "direction": c,
                "count": len(items),
                "avg_wind_ms": round(sum(i[0] for i in items) / len(items), 2) if items else 0.0,
                "avg_pollutant": round(sum(i[1] for i in items) / len(items), 2) if items else 0.0,
            }
        )

    interpretation = []
    if r_wind is not None:
        if r_wind <= -0.25:
            interpretation.append(
                f"Correlación negativa con la velocidad del viento (r = {r_wind}): vientos más fuertes favorecen la dispersión de {pollutant}."
            )
        elif r_wind >= 0.25:
            interpretation.append(
                f"Correlación positiva con el viento (r = {r_wind}): posible transporte o resuspensión de {pollutant}."
            )
        else:
            interpretation.append(f"Relación débil entre viento y {pollutant} (r = {r_wind}).")
    if r_temp is not None:
        if r_temp >= 0.25:
            interpretation.append(
                f"Correlación positiva con temperatura (r = {r_temp}): temperaturas elevadas incrementan la concentración de {pollutant}."
            )
        elif r_temp <= -0.25:
            interpretation.append(
                f"Correlación negativa con temperatura (r = {r_temp}): mayor acumulación en horas más frías (inversión térmica)."
            )
        else:
            interpretation.append(f"Relación moderada/débil con temperatura (r = {r_temp}).")

    return {
        "pollutant": pollutant,
        "paired_count": len(paired),
        "pearson_temperature": r_temp,
        "pearson_wind_speed": r_wind,
        "interpretation": interpretation,
        "wind_rose": wind_rose,
        "points": paired[:250],
    }
