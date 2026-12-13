from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import DemModel, GeoPoint, Station, User
from app.schemas.schemas import DemDetailResponse, DemSummaryResponse
from app.services.import_service import parse_dem_upload
from app.services.math_engine import compute_dem_terrain_stats

router = APIRouter(prefix="/dem", tags=["Modelos 3D del Terreno / DEM (RF-02)"])


@router.get("", response_model=List[DemSummaryResponse])
def list_dems(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(DemModel).order_by(DemModel.id.desc()).all()


@router.post("/import", response_model=DemSummaryResponse, status_code=status.HTTP_201_CREATED)
async def import_dem(
    file: UploadFile = File(...),
    name: str = Form(...),
    description: Optional[str] = Form(None),
    zone_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico", "analista"])),
):
    """RF-02.1 & RF-02.2: Importar y procesar DEM (.asc, .csv, .xlsx o .json)."""
    content = await file.read()
    try:
        parsed = parse_dem_upload(content, file.filename or "terrain.asc")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error al importar DEM: {exc}")

    dem = DemModel(
        name=name.strip(),
        description=description,
        zone_id=zone_id,
        created_by=current_user.id,
        **parsed,
    )
    db.add(dem)
    db.commit()
    db.refresh(dem)
    return dem


@router.get("/{dem_id}")
def get_dem_3d_model(
    dem_id: int,
    include_stations: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """RF-02.3..RF-02.6: Retorna malla 3D procesada, estadísticas de pendiente y estaciones superpuestas."""
    dem = db.query(DemModel).filter(DemModel.id == dem_id).first()
    if not dem:
        raise HTTPException(status_code=404, detail="Modelo DEM no encontrado.")

    bounds = {
        "min_lat": dem.min_lat,
        "max_lat": dem.max_lat,
        "min_lon": dem.min_lon,
        "max_lon": dem.max_lon,
    }
    terrain_stats = compute_dem_terrain_stats(dem.elevation_grid, bounds)

    stations_overlay = []
    if include_stations:
        stations = db.query(Station).filter(Station.is_active == True).all()
        lat_span = max(dem.max_lat - dem.min_lat, 1e-6)
        lon_span = max(dem.max_lon - dem.min_lon, 1e-6)
        for st in stations:
            # Coordenadas normalizadas u, v en [0, 1] sobre el DEM (u=Oeste->Este, v=Norte->Sur)
            u = (st.longitude - dem.min_lon) / lon_span
            v = (dem.max_lat - st.latitude) / lat_span
            stations_overlay.append(
                {
                    "id": st.id,
                    "code": st.code,
                    "name": st.name,
                    "latitude": st.latitude,
                    "longitude": st.longitude,
                    "elevation_msnm": st.elevation_msnm,
                    "u": round(float(u), 4),
                    "v": round(float(v), 4),
                    "in_bounds": 0.0 <= u <= 1.0 and 0.0 <= v <= 1.0,
                }
            )

    geo_points_count = db.query(GeoPoint).count()

    return {
        "dem": DemDetailResponse.model_validate(dem),
        "terrain_stats": terrain_stats,
        "stations_overlay": stations_overlay,
        "geo_points_count": geo_points_count,
    }


@router.delete("/{dem_id}")
def delete_dem(
    dem_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    dem = db.query(DemModel).filter(DemModel.id == dem_id).first()
    if not dem:
        raise HTTPException(status_code=404, detail="Modelo DEM no encontrado.")
    db.delete(dem)
    db.commit()
    return {"message": f"Modelo DEM '{dem.name}' eliminado."}
