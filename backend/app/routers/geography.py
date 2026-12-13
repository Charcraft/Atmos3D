from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import GeoPoint, StudyZone, User
from app.schemas.schemas import (
    GeoPointCreate,
    GeoPointResponse,
    GeoPointUpdate,
    StudyZoneCreate,
    StudyZoneResponse,
)
from app.services.import_service import parse_geo_upload
from app.services.math_engine import compute_polygon_area_km2

router = APIRouter(prefix="/geography", tags=["Información Geográfica (RF-01)"])


@router.get("/points", response_model=List[GeoPointResponse])
def list_geo_points(
    zone_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(GeoPoint)
    if zone_id is not None:
        q = q.filter(GeoPoint.zone_id == zone_id)
    if category:
        q = q.filter(GeoPoint.category == category)
    return q.order_by(GeoPoint.id.desc()).all()


@router.post("/points", response_model=GeoPointResponse, status_code=status.HTTP_201_CREATED)
def create_geo_point(
    payload: GeoPointCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    pt = GeoPoint(**payload.model_dump(), created_by=current_user.id)
    db.add(pt)
    db.commit()
    db.refresh(pt)
    return pt


@router.put("/points/{point_id}", response_model=GeoPointResponse)
def update_geo_point(
    point_id: int,
    payload: GeoPointUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    pt = db.query(GeoPoint).filter(GeoPoint.id == point_id).first()
    if not pt:
        raise HTTPException(status_code=404, detail="Punto geográfico no encontrado.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(pt, k, v)
    db.commit()
    db.refresh(pt)
    return pt


@router.delete("/points/{point_id}")
def delete_geo_point(
    point_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    pt = db.query(GeoPoint).filter(GeoPoint.id == point_id).first()
    if not pt:
        raise HTTPException(status_code=404, detail="Punto geográfico no encontrado.")
    db.delete(pt)
    db.commit()
    return {"message": f"Punto '{pt.name}' eliminado."}


@router.post("/import")
async def import_geography_file(
    file: UploadFile = File(...),
    zone_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    """RF-01.3 & RF-01.6: Importar coordenadas y polígonos desde CSV, Excel o GeoJSON con validación."""
    content = await file.read()
    try:
        points_data, polygons_data = parse_geo_upload(content, file.filename or "upload.csv")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Error al procesar el archivo: {exc}")

    created_points = 0
    created_zones = 0
    rejected = []

    for idx, p in enumerate(points_data, start=1):
        lat, lon, elev = p["latitude"], p["longitude"], p["elevation_msnm"]
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0 and -500.0 <= elev <= 9000.0):
            rejected.append({"row": idx, "reason": f"Coordenadas o elevación fuera de rango ({lat}, {lon}, {elev})"})
            continue
        db.add(GeoPoint(**p, zone_id=zone_id, created_by=current_user.id))
        created_points += 1

    for poly in polygons_data:
        geom = poly["polygon_geojson"]
        ring = geom["coordinates"][0]
        lons = [float(c[0]) for c in ring]
        lats = [float(c[1]) for c in ring]
        if any(not (-90 <= la <= 90) for la in lats) or any(not (-180 <= lo <= 180) for lo in lons):
            rejected.append({"row": poly["name"], "reason": "Polígono contiene coordenadas inválidas."})
            continue
        db.add(
            StudyZone(
                name=poly["name"],
                description=poly.get("description"),
                polygon_geojson=geom,
                min_lat=min(lats),
                max_lat=max(lats),
                min_lon=min(lons),
                max_lon=max(lons),
                area_km2=compute_polygon_area_km2(ring),
                created_by=current_user.id,
            )
        )
        created_zones += 1

    db.commit()
    return {
        "imported_points": created_points,
        "imported_zones": created_zones,
        "rejected": rejected,
    }


# ---------- ZONAS DE ESTUDIO (POLÍGONOS RF-01.5) ----------
@router.get("/zones", response_model=List[StudyZoneResponse])
def list_study_zones(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return db.query(StudyZone).order_by(StudyZone.id.asc()).all()


@router.post("/zones", response_model=StudyZoneResponse, status_code=status.HTTP_201_CREATED)
def create_study_zone(
    payload: StudyZoneCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico", "analista"])),
):
    ring = payload.polygon_geojson["coordinates"][0]
    lons = [float(c[0]) for c in ring]
    lats = [float(c[1]) for c in ring]
    zone = StudyZone(
        name=payload.name.strip(),
        description=payload.description,
        polygon_geojson=payload.polygon_geojson,
        min_lat=min(lats),
        max_lat=max(lats),
        min_lon=min(lons),
        max_lon=max(lons),
        area_km2=compute_polygon_area_km2(ring),
        created_by=current_user.id,
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return zone


@router.delete("/zones/{zone_id}")
def delete_study_zone(
    zone_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["admin", "tecnico"])),
):
    zone = db.query(StudyZone).filter(StudyZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zona de estudio no encontrada.")
    db.delete(zone)
    db.commit()
    return {"message": f"Zona '{zone.name}' eliminada."}
