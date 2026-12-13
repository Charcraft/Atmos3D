from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Measurement, MeteorologyRecord, Station, User
from app.schemas.schemas import StationCreate, StationResponse, StationUpdate

router = APIRouter(prefix="/stations", tags=["Estaciones de Monitoreo (RF-03)"])


@router.get("", response_model=List[StationResponse])
def list_stations(
    active_only: bool = Query(False),
    zone_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Station)
    if active_only:
        q = q.filter(Station.is_active == True)
    if zone_id is not None:
        q = q.filter(Station.zone_id == zone_id)
    return q.order_by(Station.code.asc()).all()


@router.post("", response_model=StationResponse, status_code=status.HTTP_201_CREATED)
def create_station(
    payload: StationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    dup = db.query(Station).filter(Station.code == payload.code.strip().upper()).first()
    if dup:
        raise HTTPException(status_code=409, detail=f"Ya existe una estación con el código {payload.code}.")
    data = payload.model_dump()
    data["code"] = data["code"].strip().upper()
    station = Station(**data, created_by=current_user.id)
    db.add(station)
    db.commit()
    db.refresh(station)
    return station


@router.put("/{station_id}", response_model=StationResponse)
def update_station(
    station_id: int,
    payload: StationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")
    updates = payload.model_dump(exclude_unset=True)
    if "code" in updates and updates["code"]:
        updates["code"] = updates["code"].strip().upper()
        dup = db.query(Station).filter(Station.code == updates["code"], Station.id != station_id).first()
        if dup:
            raise HTTPException(status_code=409, detail="Ese código de estación ya está en uso.")
    for k, v in updates.items():
        setattr(station, k, v)
    db.commit()
    db.refresh(station)
    return station


@router.patch("/{station_id}/toggle", response_model=StationResponse)
def toggle_station_active(
    station_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    """RF-03.6: Activar o desactivar estación de monitoreo."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")
    station.is_active = not station.is_active
    db.commit()
    db.refresh(station)
    return station


@router.get("/{station_id}/history")
def get_station_history(
    station_id: int,
    pollutant: Optional[str] = Query(None),
    limit: int = Query(120, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-03.5: Consultar el historial completo (contaminantes + meteorología) de una estación."""
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")

    mq = db.query(Measurement).filter(Measurement.station_id == station_id)
    if pollutant:
        mq = mq.filter(Measurement.pollutant == pollutant)
    measurements = mq.order_by(desc(Measurement.measured_at)).limit(limit).all()

    meteo = (
        db.query(MeteorologyRecord)
        .filter(MeteorologyRecord.station_id == station_id)
        .order_by(desc(MeteorologyRecord.observed_at))
        .limit(limit)
        .all()
    )

    return {
        "station": StationResponse.model_validate(station),
        "measurements": [
            {
                "id": m.id,
                "pollutant": m.pollutant,
                "value": m.value,
                "unit": m.unit,
                "measured_at": m.measured_at.isoformat(),
                "source": m.source,
                "notes": m.notes,
            }
            for m in measurements
        ],
        "meteorology": [
            {
                "id": r.id,
                "temperature_c": r.temperature_c,
                "wind_speed_ms": r.wind_speed_ms,
                "wind_speed_kmh": round(r.wind_speed_ms * 3.6, 2),
                "wind_direction_deg": r.wind_direction_deg,
                "wind_cardinal": r.wind_cardinal,
                "observed_at": r.observed_at.isoformat(),
                "notes": r.notes,
            }
            for r in meteo
        ],
    }


@router.delete("/{station_id}")
def delete_station(
    station_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin"])),
):
    station = db.query(Station).filter(Station.id == station_id).first()
    if not station:
        raise HTTPException(status_code=404, detail="Estación no encontrada.")
    db.delete(station)
    db.commit()
    return {"message": f"Estación '{station.code}' eliminada."}
