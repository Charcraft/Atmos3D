import io
import json
import os
import sys

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

# Aislar BD de pruebas
TEST_DB = os.path.abspath("test_atmos3d_suite.db")
if os.path.exists(TEST_DB):
    os.remove(TEST_DB)
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["AUTO_SEED"] = "true"

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.main import app  # noqa: E402
from app.services.math_engine import interpolate_idw, interpolate_ordinary_kriging  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    if os.path.exists(TEST_DB):
        try:
            os.remove(TEST_DB)
        except OSError:
            pass


def _login(client: TestClient, username: str, password: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_auth_rbac_rf10(client):
    assert client.get("/health").status_code == 200

    # Login de los 4 roles (RF-10.1, RF-10.3)
    h_admin = _login(client, "admin", "Admin2026!")
    h_tec = _login(client, "tecnico", "Tecnico2026!")
    h_ana = _login(client, "analista", "Analista2026!")
    h_con = _login(client, "consulta", "Consulta2026!")

    assert client.get("/api/v1/auth/me", headers=h_admin).json()["user"]["role"] == "admin"
    assert client.get("/api/v1/auth/me", headers=h_tec).json()["user"]["role"] == "tecnico"
    assert client.get("/api/v1/auth/me", headers=h_ana).json()["user"]["role"] == "analista"
    assert client.get("/api/v1/auth/me", headers=h_con).json()["user"]["role"] == "consulta"

    # Consulta NO puede gestionar usuarios ni crear estaciones
    assert client.get("/api/v1/users", headers=h_con).status_code == 403
    assert client.get("/api/v1/users", headers=h_admin).status_code == 200

    # Admin crea, actualiza y elimina un usuario (RF-10.2)
    r_new = client.post(
        "/api/v1/users",
        headers=h_admin,
        json={
            "full_name": "Prueba Integración",
            "email": "prueba@atmos3d.mx",
            "username": "prueba_user",
            "password": "Password123!",
            "role": "tecnico",
        },
    )
    assert r_new.status_code == 201, r_new.text
    uid = r_new.json()["id"]
    assert client.put(f"/api/v1/users/{uid}", headers=h_admin, json={"role": "analista"}).json()["role"] == "analista"
    assert client.delete(f"/api/v1/users/{uid}", headers=h_admin).status_code == 200


def test_geography_and_imports_rf01(client):
    h_tec = _login(client, "tecnico", "Tecnico2026!")

    # Validación de coordenadas inválidas (RF-01.6)
    bad = client.post(
        "/api/v1/geography/points",
        headers=h_tec,
        json={"name": "Invalido", "latitude": 120.0, "longitude": -93.1, "elevation_msnm": 500},
    )
    assert bad.status_code == 422

    # Crear punto válido (RF-01.1, RF-01.2)
    ok = client.post(
        "/api/v1/geography/points",
        headers=h_tec,
        json={"name": "Cerro Prueba", "latitude": 16.75, "longitude": -93.12, "elevation_msnm": 640.5},
    )
    assert ok.status_code == 201
    pid = ok.json()["id"]
    assert client.delete(f"/api/v1/geography/points/{pid}", headers=h_tec).status_code == 200

    # Importar CSV y GeoJSON (RF-01.3, RF-01.5)
    csv_bytes = b"name,latitude,longitude,elevation_msnm,category\nP1,16.76,-93.11,540,test\nPBad,99.0,-93.11,500,test\n"
    r_csv = client.post(
        "/api/v1/geography/import",
        headers=h_tec,
        files={"file": ("pts.csv", csv_bytes, "text/csv")},
    )
    assert r_csv.status_code == 200
    assert r_csv.json()["imported_points"] == 1
    assert len(r_csv.json()["rejected"]) == 1

    geojson_doc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Poligono Test"},
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[-93.15, 16.73], [-93.10, 16.73], [-93.10, 16.77], [-93.15, 16.77], [-93.15, 16.73]]],
                },
            }
        ],
    }
    r_gj = client.post(
        "/api/v1/geography/import",
        headers=h_tec,
        files={"file": ("zona.geojson", json.dumps(geojson_doc).encode(), "application/geo+json")},
    )
    assert r_gj.status_code == 200
    assert r_gj.json()["imported_zones"] == 1


def test_dem_3d_rf02(client):
    h_ana = _login(client, "analista", "Analista2026!")

    dems = client.get("/api/v1/dem", headers=h_ana).json()
    assert len(dems) >= 1
    detail = client.get(f"/api/v1/dem/{dems[0]['id']}", headers=h_ana).json()
    assert detail["dem"]["rows"] == 45
    assert detail["terrain_stats"]["max_elevation"] > detail["terrain_stats"]["min_elevation"]
    assert len(detail["stations_overlay"]) >= 10

    # Importar DEM ESRI ASCII Grid (.asc) (RF-02.1)
    asc_text = "\n".join(
        [
            "ncols 4",
            "nrows 4",
            "xllcorner -93.20",
            "yllcorner 16.65",
            "cellsize 0.05",
            "NODATA_value -9999",
            "500 520 550 600",
            "510 580 620 640",
            "530 610 700 660",
            "540 590 630 610",
        ]
    ).encode()
    r_asc = client.post(
        "/api/v1/dem/import",
        headers=h_ana,
        data={"name": "DEM Prueba ASC", "description": "Grid 4x4"},
        files={"file": ("prueba.asc", asc_text, "text/plain")},
    )
    assert r_asc.status_code == 201, r_asc.text
    assert r_asc.json()["max_elevation"] == 700.0


def test_stations_measurements_and_meteorology_rf03_rf04_rf05(client):
    h_admin = _login(client, "admin", "Admin2026!")
    h_tec = _login(client, "tecnico", "Tecnico2026!")

    # RF-03: crear, toggle activo y consultar historial
    st = client.post(
        "/api/v1/stations",
        headers=h_admin,
        json={
            "code": "EST-TEST-99",
            "name": "Estación Test",
            "description": "Temporal",
            "location": "Tuxtla",
            "latitude": 16.75,
            "longitude": -93.12,
            "elevation_msnm": 530.0,
        },
    )
    assert st.status_code == 201
    st_id = st.json()["id"]
    assert client.patch(f"/api/v1/stations/{st_id}/toggle", headers=h_admin).json()["is_active"] is False
    assert client.patch(f"/api/v1/stations/{st_id}/toggle", headers=h_admin).json()["is_active"] is True

    # RF-04: crear medición válida, rechazar fuera de rango, editar e importar Excel
    bad_m = client.post(
        "/api/v1/measurements",
        headers=h_tec,
        json={
            "station_id": st_id,
            "pollutant": "PM2.5",
            "value": 9999.0,
            "unit": "ug/m3",
            "measured_at": "2026-11-29T18:00:00Z",
        },
    )
    assert bad_m.status_code == 400

    ok_m = client.post(
        "/api/v1/measurements",
        headers=h_tec,
        json={
            "station_id": st_id,
            "pollutant": "PM2.5",
            "value": 42.5,
            "unit": "ug/m3",
            "measured_at": "2026-11-29T18:00:00Z",
        },
    )
    assert ok_m.status_code == 201
    mid = ok_m.json()["id"]
    assert client.put(f"/api/v1/measurements/{mid}", headers=h_tec, json={"value": 45.0}).json()["value"] == 45.0

    # Import Excel (.xlsx) RF-04.8
    df = pd.DataFrame(
        [
            {"station_code": "EST-TGZ-01", "pollutant": "O3", "value": 115.0, "unit": "ug/m3", "measured_at": "2026-11-29T16:00:00Z"},
            {"station_code": "EST-TGZ-02", "pollutant": "CO", "value": 5.2, "unit": "ppm", "measured_at": "2026-11-29T16:00:00Z"},
        ]
    )
    bio = io.BytesIO()
    df.to_excel(bio, index=False)
    r_xl = client.post(
        "/api/v1/measurements/import",
        headers=h_tec,
        files={"file": ("meds.xlsx", bio.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert r_xl.status_code == 200
    assert r_xl.json()["imported"] == 2

    # RF-05: meteorología con conversión km/h -> m/s y correlación
    r_met = client.post(
        "/api/v1/meteorology",
        headers=h_tec,
        json={
            "station_id": st_id,
            "temperature_c": 29.5,
            "wind_speed": 18.0,
            "wind_speed_unit": "km/h",
            "wind_direction_deg": 45.0,
            "observed_at": "2026-11-29T18:00:00Z",
        },
    )
    assert r_met.status_code == 201
    assert abs(r_met.json()["wind_speed_ms"] - 5.0) < 0.05
    assert r_met.json()["wind_cardinal"] == "NE"

    corr = client.get("/api/v1/meteorology/correlation?pollutant=PM2.5", headers=h_tec).json()
    assert corr["paired_count"] >= 100
    assert corr["pearson_wind_speed"] is not None

    # Limpieza estación temporal
    assert client.delete(f"/api/v1/stations/{st_id}", headers=h_admin).status_code == 200


def test_math_idw_kriging_and_critical_zones_rf06_rf07(client):
    # Test unitario matemático directo: exactitud en nodos y condición de Lagrange Σ λ_i = 1
    slats = np.array([16.70, 16.75, 16.80, 16.75])
    slons = np.array([-93.15, -93.10, -93.15, -93.05])
    svals = np.array([20.0, 50.0, 30.0, 80.0])
    glats = np.array([16.80, 16.75, 16.70])
    glons = np.array([-93.15, -93.10, -93.05])

    z_idw, _ = interpolate_idw(slats, slons, svals, glats, glons, power=2.0)
    assert abs(z_idw[1, 1] - 50.0) < 1e-4  # (16.75, -93.10) exacto

    z_krig, var_krig, kmeta = interpolate_ordinary_kriging(slats, slons, svals, glats, glons)
    assert abs(z_krig[1, 1] - 50.0) < 1e-4
    assert var_krig[1, 1] == 0.0
    assert np.all(var_krig >= 0.0)
    assert abs(kmeta["unbiasedness_sum_lambda_check"] - 1.0) < 1e-4

    # Endpoints RF-06 & RF-07
    h_ana = _login(client, "analista", "Analista2026!")
    for method in ("idw", "kriging"):
        r = client.get(f"/api/v1/interpolation/map?pollutant=PM2.5&method={method}&grid_size=25", headers=h_ana)
        assert r.status_code == 200, r.text
        data = r.json()
        assert len(data["estimated_grid"]) == 25
        assert len(data["measured_stations"]) >= 10
        assert len(data["hotspots"]) >= 1
        assert len(data["gradient_vectors"]) >= 16
        assert "ESTIMACIÓN" in data["estimation_disclaimer"]
        if method == "kriging":
            assert data["variance_grid"] is not None
            assert "lagrange_multiplier_at_peak" in data["math_details"]

    cz = client.get("/api/v1/interpolation/critical-zones?pollutant=PM2.5", headers=h_ana).json()
    assert len(cz["station_ranking"]) >= 10
    assert cz["station_ranking"][0]["avg"] >= cz["station_ranking"][-1]["avg"]


def test_temporal_and_reports_rf08_rf09(client):
    h_ana = _login(client, "analista", "Analista2026!")

    for gran in ("day", "week", "month", "year"):
        r = client.get(f"/api/v1/analysis/temporal?pollutant=PM2.5&granularity={gran}", headers=h_ana)
        assert r.status_code == 200
        assert len(r.json()["series"]) >= 1

    avail = client.get("/api/v1/analysis/available-dates?pollutant=PM2.5", headers=h_ana).json()["dates"]
    assert len(avail) >= 5
    cmp_r = client.get(
        f"/api/v1/analysis/compare?pollutant=PM2.5&dates={avail[-1]},{avail[0]}",
        headers=h_ana,
    )
    assert cmp_r.status_code == 200
    assert len(cmp_r.json()["date_summaries"]) == 2
    assert len(cmp_r.json()["by_station"]) >= 10

    # Reportes PDF y CSV (RF-09.1, RF-09.2, RF-07.7)
    r_pdf_pol = client.get("/api/v1/reports/pollutant?pollutant=PM2.5&format=pdf", headers=h_ana)
    assert r_pdf_pol.status_code == 200
    assert r_pdf_pol.content.startswith(b"%PDF-")

    r_csv_pol = client.get("/api/v1/reports/pollutant?pollutant=PM2.5&format=csv", headers=h_ana)
    assert r_csv_pol.status_code == 200
    assert b"PM2.5" in r_csv_pol.content

    stations = client.get("/api/v1/stations", headers=h_ana).json()
    r_pdf_st = client.get(f"/api/v1/reports/station/{stations[0]['id']}?format=pdf", headers=h_ana)
    assert r_pdf_st.status_code == 200
    assert r_pdf_st.content.startswith(b"%PDF-")

    r_pdf_cz = client.get("/api/v1/reports/critical-zones?pollutant=PM2.5&method=kriging&format=pdf", headers=h_ana)
    assert r_pdf_cz.status_code == 200
    assert r_pdf_cz.content.startswith(b"%PDF-")
