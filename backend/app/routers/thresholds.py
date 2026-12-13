from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import PollutantThreshold, User
from app.schemas.schemas import ThresholdResponse, ThresholdUpdate

router = APIRouter(prefix="/thresholds", tags=["Umbrales y Validación (RF-04.10, RF-07.2)"])


@router.get("", response_model=List[ThresholdResponse])
def list_thresholds(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(PollutantThreshold).order_by(PollutantThreshold.id.asc()).all()


@router.put("/{pollutant}", response_model=ThresholdResponse)
def update_threshold(
    pollutant: str,
    payload: ThresholdUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "analista"])),
):
    th = db.query(PollutantThreshold).filter(PollutantThreshold.pollutant == pollutant).first()
    if not th:
        raise HTTPException(status_code=404, detail=f"Contaminante '{pollutant}' no encontrado.")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(th, field, val)

    if not (th.good_max < th.moderate_max < th.sensitive_max < th.unhealthy_max <= th.max_valid_value):
        raise HTTPException(
            status_code=400,
            detail="Los umbrales deben cumplir: Bueno < Moderado < Sensibles < Dañino <= Valor máximo válido.",
        )
    if th.min_valid_value >= th.max_valid_value:
        raise HTTPException(status_code=400, detail="El valor mínimo válido debe ser menor que el máximo.")

    db.commit()
    db.refresh(th)
    return th
