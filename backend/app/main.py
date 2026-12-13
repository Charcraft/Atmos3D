from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.db.database import Base, SessionLocal, engine
from app.db.seed import seed_database
from app.routers import (
    analysis,
    auth,
    dem,
    geography,
    interpolation,
    measurements,
    meteorology,
    reports,
    stations,
    thresholds,
    users,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.AUTO_SEED:
        db = SessionLocal()
        try:
            seed_database(db)
        except Exception:
            db.rollback()
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Plataforma web para análisis de contaminación atmosférica, modelos 3D del terreno (DEM) "
        "e interpolación espacial (IDW y Kriging Ordinario con Multiplicadores de Lagrange). "
        "Universidad Politécnica de Chiapas · Cálculo de Varias Variables 4C."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

prefix = settings.API_PREFIX
app.include_router(auth.router, prefix=prefix)
app.include_router(users.router, prefix=prefix)
app.include_router(thresholds.router, prefix=prefix)
app.include_router(geography.router, prefix=prefix)
app.include_router(dem.router, prefix=prefix)
app.include_router(stations.router, prefix=prefix)
app.include_router(measurements.router, prefix=prefix)
app.include_router(meteorology.router, prefix=prefix)
app.include_router(interpolation.router, prefix=prefix)
app.include_router(analysis.router, prefix=prefix)
app.include_router(reports.router, prefix=prefix)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "Atmos3D API",
        "version": settings.VERSION,
        "database_dialect": engine.dialect.name,
    }
