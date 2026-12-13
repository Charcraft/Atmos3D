from datetime import datetime
from typing import List, Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Measurement, PollutantThreshold, Station, User
from app.schemas.schemas import MeasurementCreate, MeasurementResponse, MeasurementUpdate
from app.services.import_service import parse_tabular_upload, parse_timestamp

router = APIRouter(prefix="/measurements", tags=["Concentraciones de Contaminantes (RF-04)"])

VALID_POLLUTANTS = {"PM2.5", "PM10", "NO2", "SO2", "CO", "O3"}
VALID_UNITS = {"ug/m3", "ppm"}


def _validate_value_range(db: Session, pollutant: str, value: float) -> None:
    th = db.query(PollutantThreshold).filter(PollutantThreshold.pollutant == pollutant).first()
    if th:
        if not (th.min_valid_value <= value <= th.max_valid_value):
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Valor fuera de rango configurable para {pollutant}: {value}. "
                    f"Rango permitido: [{th.min_valid_value}, {th.max_valid_value}] {th.default_unit}."
                ),
            )


def _to_response(m: Measurement, station_map: dict) -> MeasurementResponse:
    st = station_map.get(m.station_id)
    return MeasurementResponse(
        id=m.id,
        station_id=m.station_id,
        station_code=st.code if st else None,
        station_name=st.name if st else None,
        pollutant=m.pollutant,
        value=m.value,
        unit=m.unit,
        measured_at=m.measured_at,
        source=m.source,
        notes=m.notes,
        created_at=m.created_at,
    )


@router.get("", response_model=List[MeasurementResponse])
def list_measurements(
    station_id: Optional[int] = Query(None),
    pollutant: Optional[str] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    limit: int = Query(150, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Measurement)
    if station_id is not None:
        q = q.filter(Measurement.station_id == station_id)
    if pollutant:
        q = q.filter(Measurement.pollutant == pollutant)
    if start_date:
        q = q.filter(Measurement.measured_at >= start_date)
    if end_date:
        q = q.filter(Measurement.measured_at <= end_date)

    rows = q.order_by(desc(Measurement.measured_at), desc(Measurement.id)).limit(limit).all()
    stations = {s.id: s for s in db.query(Station).all()}
    return [_to_response(m, stations) for m in rows]


@router.post("", response_model=MeasurementResponse, status_code=status.HTTP_201_CREATED)
def create_measurement(
    payload: MeasurementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    st = db.query(Station).filter(Station.id == payload.station_id).first()
    if not st:
        raise HTTPException(status_code=404, detail="Estación de monitoreo no encontrada.")
    _validate_value_range(db, payload.pollutant, payload.value)

    m = Measurement(
        station_id=payload.station_id,
        pollutant=payload.pollutant,
        value=payload.value,
        unit=payload.unit,
        measured_at=payload.measured_at,
        source="manual",
        notes=payload.notes,
        recorded_by=current_user.id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return _to_response(m, {st.id: st})


@router.put("/{measurement_id}", response_model=MeasurementResponse)
def update_measurement(
    measurement_id: int,
    payload: MeasurementUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    """RF-04.9: Editar y corregir registros de mediciones."""
    m = db.query(Measurement).filter(Measurement.id == measurement_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Medición no encontrada.")

    updates = payload.model_dump(exclude_unset=True)
    target_pol = updates.get("pollutant", m.pollutant)
    target_val = updates.get("value", m.value)
    _validate_value_range(db, target_pol, float(target_val))

    if "station_id" in updates:
        st_exists = db.query(Station).filter(Station.id == updates["station_id"]).first()
        if not st_exists:
            raise HTTPException(status_code=404, detail="Estación de destino no encontrada.")

    for k, v in updates.items():
        setattr(m, k, v)
    db.commit()
    db.refresh(m)
    st = db.query(Station).filter(Station.id == m.station_id).first()
    return _to_response(m, {st.id: st} if st else {})


@router.delete("/{measurement_id}")
def delete_measurement(
    measurement_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    m = db.query(Measurement).filter(Measurement.id == measurement_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Medición no encontrada.")
    db.delete(m)
    db.commit()
    return {"message": f"Medición #{measurement_id} eliminada."}


@router.post("/import")
async def import_measurements_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    """RF-04.8 & RF-04.10: Importar mediciones masivamente desde CSV o Excel con validación de rangos."""
    content = await file.read()
    filename = file.filename or "mediciones.csv"
    try:
        df = parse_tabular_upload(content, filename)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error al leer archivo: {exc}")

    station_col = next((c for c in ("station_code", "codigo_estacion", "estacion", "station_id") if c in df.columns), None)
    pol_col = next((c for c in ("pollutant", "contaminante") if c in df.columns), None)
    val_col = next((c for c in ("value", "valor", "concentracion") if c in df.columns), None)
    unit_col = next((c for c in ("unit", "unidad") if c in df.columns), None)
    date_col = next((c for c in ("measured_at", "fecha", "fecha_hora", "timestamp") if c in df.columns), None)
    notes_col = next((c for c in ("notes", "notas") if c in df.columns), None)

    if not (station_col and pol_col and val_col and date_col):
        raise HTTPException(
            status_code=400,
            detail="Columnas requeridas: station_code (o codigo_estacion), pollutant (contaminante), value (valor) y measured_at (fecha).",
        )

    stations_by_code = {s.code.upper(): s for s in db.query(Station).all()}
    stations_by_id = {str(s.id): s for s in stations_by_code.values()}
    thresholds = {t.pollutant: t for t in db.query(PollutantThreshold).all()}

    source_tag = "excel" if filename.lower().endswith((".xlsx", ".xls")) else "csv"
    inserted = 0
    rejected = []

    for idx, row in df.iterrows():
        row_num = int(idx) + 2
        try:
            raw_st = str(row[station_col]).strip()
            st = stations_by_code.get(raw_st.upper()) or stations_by_id.get(raw_st)
            if not st:
                rejected.append({"row": row_num, "reason": f"Estación desconocida: '{raw_st}'"})
                continue

            pol = str(row[pol_col]).strip().upper().replace("₂", "2").replace("₃", "3")
            if pol not in VALID_POLLUTANTS:
                rejected.append({"row": row_num, "reason": f"Contaminante inválido: '{pol}'"})
                continue

            val = float(row[val_col])
            th = thresholds.get(pol)
            if th and not (th.min_valid_value <= val <= th.max_valid_value):
                rejected.append(
                    {
                        "row": row_num,
                        "reason": f"Valor {val} fuera de rango [{th.min_valid_value}, {th.max_valid_value}] para {pol}",
                    }
                )
                continue

            raw_unit = str(row[unit_col]).strip() if unit_col and pd.notna(row[unit_col]) else (th.default_unit if th else "ug/m3")
            unit = raw_unit.replace("µg/m³", "ug/m3").replace("μg/m³", "ug/m3")
            if unit not in VALID_UNITS:
                unit = th.default_unit if th else "ug/m3"

            ts = parse_timestamp(row[date_col])
            notes = str(row[notes_col]).strip() if notes_col and pd.notna(row[notes_col]) else None

            db.add(
                Measurement(
                    station_id=st.id,
                    pollutant=pol,
                    value=round(val, 3),
                    unit=unit,
                    measured_at=ts,
                    source=source_tag,
                    notes=notes,
                    recorded_by=current_user.id,
                )
            )
            inserted += 1
        except Exception as exc:
            rejected.append({"row": row_num, "reason": str(exc)})

    db.commit()
    return {"imported": inserted, "rejected_count": len(rejected), "rejected": rejected[:30]}
