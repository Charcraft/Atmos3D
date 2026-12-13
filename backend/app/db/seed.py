import math
import random
from datetime import datetime, timedelta, timezone

import numpy as np
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.models import (
    DemModel,
    GeoPoint,
    Measurement,
    MeteorologyRecord,
    PollutantThreshold,
    Station,
    StudyZone,
    User,
)


def degrees_to_cardinal(deg: float) -> str:
    dirs = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
    idx = int(((deg % 360) + 22.5) // 45) % 8
    return dirs[idx]


def compute_tuxtla_elevation(lat: float, lon: float) -> float:
    """
    Modelo analítico-topográfico realista del Valle de Tuxtla Gutiérrez, Chiapas (m.s.n.m.).
    Combina el fondo del valle (~525 m), Cerro Mactumactzá y Meseta de Copoya al sur (~1120 m),
    la escarpa del Cañón del Sumidero al norte (~1040 m), depresión del Río Grijalva al este (~410 m)
    y el valle de Suchiapa hacia el sur-suroeste (~480 m).
    """
    base = 525.0
    # Cerro Mactumactzá y Meseta de Copoya (sur de Tuxtla)
    copoya = 560.0 * math.exp(-(((lat - 16.705) / 0.032) ** 2 + ((lon + 93.135) / 0.045) ** 2))
    mactumactza = 290.0 * math.exp(-(((lat - 16.712) / 0.018) ** 2 + ((lon + 93.152) / 0.022) ** 2))
    # Sierra / Mirador del Cañón del Sumidero (norte-noreste)
    sumidero_ridge = 490.0 * math.exp(
        -(((lat - 16.815) / 0.030) ** 2 + ((lon + 93.078) / 0.055) ** 2)
    )
    # Loma poniente (Berriozábal / Terán oeste)
    west_hills = 210.0 * math.exp(-(((lat - 16.775) / 0.040) ** 2 + ((lon + 93.210) / 0.035) ** 2))
    # Depresión del Río Grijalva / Chiapa de Corzo (este)
    grijalva_valley = -125.0 * math.exp(
        -(((lat - 16.708) / 0.055) ** 2 + ((lon + 93.005) / 0.032) ** 2)
    )
    # Valle de Suchiapa (extremo sur)
    suchiapa_basin = -75.0 * math.exp(
        -(((lat - 16.625) / 0.035) ** 2 + ((lon + 93.095) / 0.055) ** 2)
    )
    # Rugosidad micro-topográfica suave determinística
    ripple = 18.0 * math.sin(lat * 95.0) * math.cos(lon * 85.0) + 9.0 * math.sin(
        (lat + lon) * 140.0
    )
    return round(
        max(
            380.0,
            base
            + copoya
            + mactumactza
            + sumidero_ridge
            + west_hills
            + grijalva_valley
            + suchiapa_basin
            + ripple,
        ),
        1,
    )


def seed_database(db: Session) -> dict:
    """Siembra datos iniciales completos y realistas solo si la base está vacía."""
    existing_users = db.query(User).count()
    if existing_users > 0:
        return {"seeded": False, "message": "La base de datos ya contiene registros."}

    rng = random.Random(20261129)

    # 1. Usuarios (4 roles RF-10 + equipo de proyecto)
    users = [
        User(
            full_name="Carlos de Jesús Martínez Pineda",
            email="253432@it2id.upchiapas.edu.mx",
            username="admin",
            password_hash=hash_password("Admin2026!"),
            role="admin",
            is_active=True,
        ),
        User(
            full_name="Carlos Alarcón Valencia",
            email="carlos.alarcon@atmos3d.mx",
            username="analista",
            password_hash=hash_password("Analista2026!"),
            role="analista",
            is_active=True,
        ),
        User(
            full_name="Ing. Sofía Hernández López",
            email="tecnico@atmos3d.mx",
            username="tecnico",
            password_hash=hash_password("Tecnico2026!"),
            role="tecnico",
            is_active=True,
        ),
        User(
            full_name="Usuario Consulta Ciudadana",
            email="consulta@atmos3d.mx",
            username="consulta",
            password_hash=hash_password("Consulta2026!"),
            role="consulta",
            is_active=True,
        ),
    ]
    db.add_all(users)
    db.flush()
    admin_user = users[0]
    tecnico_user = users[2]

    # 2. Umbrales configurables por contaminante (NOM-025-SSA1 / OMS / EPA)
    thresholds = [
        PollutantThreshold(
            pollutant="PM2.5",
            display_name="Material Particulado Fino (PM2.5)",
            default_unit="ug/m3",
            min_valid_value=0.0,
            max_valid_value=500.0,
            good_max=15.0,
            moderate_max=35.0,
            sensitive_max=55.0,
            unhealthy_max=110.0,
        ),
        PollutantThreshold(
            pollutant="PM10",
            display_name="Material Particulado Grueso (PM10)",
            default_unit="ug/m3",
            min_valid_value=0.0,
            max_valid_value=800.0,
            good_max=45.0,
            moderate_max=75.0,
            sensitive_max=125.0,
            unhealthy_max=215.0,
        ),
        PollutantThreshold(
            pollutant="NO2",
            display_name="Dióxido de Nitrógeno (NO₂)",
            default_unit="ug/m3",
            min_valid_value=0.0,
            max_valid_value=1000.0,
            good_max=40.0,
            moderate_max=100.0,
            sensitive_max=200.0,
            unhealthy_max=350.0,
        ),
        PollutantThreshold(
            pollutant="SO2",
            display_name="Dióxido de Azufre (SO₂)",
            default_unit="ug/m3",
            min_valid_value=0.0,
            max_valid_value=1000.0,
            good_max=40.0,
            moderate_max=80.0,
            sensitive_max=180.0,
            unhealthy_max=300.0,
        ),
        PollutantThreshold(
            pollutant="CO",
            display_name="Monóxido de Carbono (CO)",
            default_unit="ppm",
            min_valid_value=0.0,
            max_valid_value=80.0,
            good_max=4.4,
            moderate_max=9.4,
            sensitive_max=12.4,
            unhealthy_max=15.4,
        ),
        PollutantThreshold(
            pollutant="O3",
            display_name="Ozono Troposférico (O₃)",
            default_unit="ug/m3",
            min_valid_value=0.0,
            max_valid_value=600.0,
            good_max=100.0,
            moderate_max=140.0,
            sensitive_max=180.0,
            unhealthy_max=240.0,
        ),
    ]
    db.add_all(thresholds)

    # 3. Zonas de estudio (Polígonos GeoJSON RF-01.5)
    zone_zmt = StudyZone(
        name="Zona Metropolitana de Tuxtla Gutiérrez — Suchiapa",
        description=(
            "Polígono metropolitano principal que abarca el valle de Tuxtla Gutiérrez, "
            "Chiapa de Corzo, la escarpa del Cañón del Sumidero, Meseta de Copoya y el corredor UPChiapas Suchiapa."
        ),
        polygon_geojson={
            "type": "Polygon",
            "coordinates": [
                [
                    [-93.215, 16.615],
                    [-92.985, 16.615],
                    [-92.985, 16.835],
                    [-93.215, 16.835],
                    [-93.215, 16.615],
                ]
            ],
        },
        min_lat=16.615,
        max_lat=16.835,
        min_lon=-93.215,
        max_lon=-92.985,
        area_km2=598.4,
        created_by=admin_user.id,
    )
    zone_urbana = StudyZone(
        name="Corredor Urbano-Industrial Tuxtla Centro — Plan de Ayala",
        description="Polígono de monitoreo intensivo por alta densidad vehicular e industrial.",
        polygon_geojson={
            "type": "Polygon",
            "coordinates": [
                [
                    [-93.190, 16.730],
                    [-93.070, 16.730],
                    [-93.070, 16.790],
                    [-93.190, 16.790],
                    [-93.190, 16.730],
                ]
            ],
        },
        min_lat=16.730,
        max_lat=16.790,
        min_lon=-93.190,
        max_lon=-93.070,
        area_km2=85.2,
        created_by=admin_user.id,
    )
    db.add_all([zone_zmt, zone_urbana])
    db.flush()

    # 4. Modelo Digital de Elevación (DEM 45x45) del Valle de Tuxtla Gutiérrez (RF-02)
    rows, cols = 45, 45
    min_lat, max_lat = 16.615, 16.835
    min_lon, max_lon = -93.215, -92.985
    lats = np.linspace(max_lat, min_lat, rows)  # fila 0 = Norte
    lons = np.linspace(min_lon, max_lon, cols)  # col 0 = Oeste

    grid = []
    flat_vals = []
    for lat in lats:
        row_vals = []
        for lon in lons:
            elev = compute_tuxtla_elevation(float(lat), float(lon))
            row_vals.append(elev)
            flat_vals.append(elev)
        grid.append(row_vals)

    dem_tuxtla = DemModel(
        name="DEM Valle de Tuxtla Gutiérrez y Suchiapa (45×45)",
        description=(
            "Modelo Digital de Elevación topográfico del Valle de Tuxtla Gutiérrez, "
            "Cerro Mactumactzá, Meseta de Copoya, Cañón del Sumidero y cuenca del Río Grijalva."
        ),
        source_format="asc",
        rows=rows,
        cols=cols,
        min_lat=min_lat,
        max_lat=max_lat,
        min_lon=min_lon,
        max_lon=max_lon,
        min_elevation=round(float(min(flat_vals)), 1),
        max_elevation=round(float(max(flat_vals)), 1),
        avg_elevation=round(float(sum(flat_vals) / len(flat_vals)), 1),
        elevation_grid=grid,
        zone_id=zone_zmt.id,
        created_by=admin_user.id,
    )
    db.add(dem_tuxtla)

    # 5. Puntos geográficos topográficos de referencia (RF-01)
    geo_specs = [
        ("Cima Cerro Mactumactzá", 16.7120, -93.1520, "cumbre", "Elevación máxima al sur del valle"),
        ("Mirador Los Chiapa (Sumidero)", 16.8140, -93.0810, "cumbre", "Escarpa norte del Cañón del Sumidero"),
        ("Parque Central Tuxtla", 16.7528, -93.1157, "urbano", "Núcleo céntrico de referencia"),
        ("Meseta de Copoya", 16.7040, -93.1280, "meseta", "Plataforma elevada sur"),
        ("Río Grijalva — Malecón Chiapa", 16.7068, -93.0124, "cuenca", "Cota baja del río Grijalva"),
        ("Campus UPChiapas Suchiapa", 16.6194, -93.0906, "academico", "Sede Universidad Politécnica de Chiapas"),
        ("Parque Joyyo Mayu", 16.7625, -93.1490, "verde", "Área verde urbana poniente"),
        ("Cañón La Ceiba — Terán", 16.7540, -93.1880, "topografia", "Acceso poniente del valle"),
        ("Libramiento Norte Oriente", 16.7745, -93.0760, "vialidad", "Corredor de alto flujo vehicular"),
        ("Bulevar Belisario Domínguez", 16.7560, -93.1570, "vialidad", "Arteria comercial poniente"),
        ("Reserva El Zapotal (ZOOMAT)", 16.7240, -93.0910, "verde", "Zona boscosa sureste"),
        ("Parque Industrial Plan de Ayala", 16.7640, -93.1810, "industrial", "Concentración industrial y transporte pesado"),
    ]
    for name, lat, lon, cat, notes in geo_specs:
        db.add(
            GeoPoint(
                name=name,
                latitude=lat,
                longitude=lon,
                elevation_msnm=compute_tuxtla_elevation(lat, lon),
                category=cat,
                notes=notes,
                zone_id=zone_zmt.id,
                created_by=admin_user.id,
            )
        )

    # 6. 10 Estaciones de monitoreo atmosférico (RF-03)
    # factor_pol: perfil realista de contaminación (zonas industriales/tráfico > periferia/altura)
    station_specs = [
        (
            "EST-TGZ-01",
            "Tuxtla Centro (Palacio)",
            "Zona centro de alta densidad vehicular y actividad comercial.",
            "Av. Central Poniente, Tuxtla Gutiérrez, Chis.",
            16.7528,
            -93.1157,
            True,
            1.32,
        ),
        (
            "EST-TGZ-02",
            "Zona Industrial Plan de Ayala",
            "Corredor industrial poniente y entrada de transporte de carga.",
            "Blvd. Plan de Ayala km 4, Tuxtla Gutiérrez, Chis.",
            16.7645,
            -93.1805,
            True,
            1.58,
        ),
        (
            "EST-TGZ-03",
            "Parque Bicentenario — Poniente",
            "Estación urbana de referencia en Blvd. Belisario Domínguez.",
            "Blvd. Belisario Domínguez, Tuxtla Gutiérrez, Chis.",
            16.7575,
            -93.1445,
            True,
            1.18,
        ),
        (
            "EST-TGZ-04",
            "Patria Nueva — Libramiento Norte",
            "Sector noreste con alta congestión vial en horas pico.",
            "Libramiento Norte Oriente, Col. Patria Nueva, Tuxtla Gutiérrez",
            16.7740,
            -93.0775,
            True,
            1.42,
        ),
        (
            "EST-TGZ-05",
            "Terán — Acceso Poniente",
            "Estación periurbana poniente en el corredor hacia Berriozábal.",
            "Calz. Emiliano Zapata, Delegación Terán, Tuxtla Gutiérrez",
            16.7485,
            -93.1890,
            True,
            1.04,
        ),
        (
            "EST-TGZ-06",
            "Reserva El Zapotal — Sur",
            "Zona de transición bosque urbano y ladera de Copoya.",
            "Calz. Cerro Hueco s/n, El Zapotal, Tuxtla Gutiérrez",
            16.7250,
            -93.0925,
            True,
            0.72,
        ),
        (
            "EST-SUM-07",
            "Mirador Cañón del Sumidero",
            "Estación de control en altura sobre la escarpa norte.",
            "Carretera al Mirador del Sumidero km 14, Chis.",
            16.8120,
            -93.0840,
            True,
            0.52,
        ),
        (
            "EST-CHI-08",
            "Chiapa de Corzo — Ribera Grijalva",
            "Monitoreo del corredor oriente y cuenca del Río Grijalva.",
            "Plaza Ángel Albino Corzo, Chiapa de Corzo, Chis.",
            16.7075,
            -93.0145,
            True,
            0.96,
        ),
        (
            "EST-MAC-09",
            "Cerro Mactumactzá — Copoya",
            "Estación de referencia topográfica en cota alta sur.",
            "Camino a Copoya — Mactumactzá, Tuxtla Gutiérrez",
            16.7095,
            -93.1460,
            True,
            0.58,
        ),
        (
            "EST-UPC-10",
            "UPChiapas — Suchiapa",
            "Estación académica de investigación atmosférica en Suchiapa.",
            "Carretera Tuxtla-Villaflores km 14.5, Suchiapa, Chis.",
            16.6245,
            -93.0920,
            True,
            0.66,
        ),
    ]

    stations = []
    station_factors = {}
    for code, name, desc, loc, lat, lon, active, factor in station_specs:
        st = Station(
            code=code,
            name=name,
            description=desc,
            location=loc,
            latitude=lat,
            longitude=lon,
            elevation_msnm=compute_tuxtla_elevation(lat, lon),
            is_active=active,
            zone_id=zone_zmt.id,
            created_by=admin_user.id,
        )
        db.add(st)
        stations.append(st)
        station_factors[code] = factor
    db.flush()

    # 7. Mediciones históricas (35 días) + Meteorología relacionada (RF-04, RF-05, RF-08)
    # Fecha ancla: 29 nov 2026 12:00 UTC-6 (18:00 UTC) para que los datos estén fresquísimos hoy
    anchor = datetime(2026, 11, 29, 18, 0, 0, tzinfo=timezone.utc)
    pollutant_baselines = {
        "PM2.5": (28.0, "ug/m3"),
        "PM10": (58.0, "ug/m3"),
        "NO2": (62.0, "ug/m3"),
        "SO2": (34.0, "ug/m3"),
        "CO": (3.8, "ppm"),
        "O3": (92.0, "ug/m3"),
    }

    measurements_batch = []
    meteo_batch = []

    for day_offset in range(34, -1, -1):
        # Episodios de contingencia atmosférica realista (días 14, 15, 2, 1 y hoy 0)
        is_spike_day = day_offset in (0, 1, 2, 14, 15)
        is_clean_rain_day = day_offset in (7, 8, 22, 23)
        seasonal_wave = 1.0 + 0.14 * math.sin(day_offset * 0.35)
        episode_mult = 1.48 if is_spike_day else (0.62 if is_clean_rain_day else seasonal_wave)

        # Dos muestreos diarios: 08:00 local (14:00 UTC) y 14:00 local (20:00 UTC) en últimos 10 días;
        # y 1 muestreo diario (14:00 local) para días más antiguos -> ~450 registros meteo + ~2700 mediciones
        hours = [14, 20] if day_offset <= 9 else [20]

        for h in hours:
            ts = (anchor - timedelta(days=day_offset)).replace(hour=h, minute=0, second=0, microsecond=0)
            if ts > anchor:
                continue

            is_morning = h == 14
            for st in stations:
                f_loc = station_factors[st.code]
                # Elevación enfría temperatura (~0.65 °C por cada 100 m) y aumenta viento
                elev_delta = (st.elevation_msnm - 525.0) / 100.0
                base_temp = (23.5 if is_morning else 31.2) - 0.65 * elev_delta
                temp_c = round(
                    base_temp + (2.3 if is_spike_day else (-2.8 if is_clean_rain_day else 0.0)) + rng.uniform(-1.1, 1.1),
                    1,
                )
                # Menor viento en episodios de contingencia -> mayor acumulación de partículas
                base_wind = (1.4 if is_spike_day else (5.6 if is_clean_rain_day else 3.1)) + 0.35 * max(0.0, elev_delta)
                wind_ms = round(max(0.4, base_wind + rng.uniform(-0.7, 0.9)), 2)
                # Viento predominante del NNE/NE en valle de Tuxtla
                wind_deg = round((48.0 + rng.uniform(-35.0, 40.0)) % 360.0, 1)

                meteo_batch.append(
                    MeteorologyRecord(
                        station_id=st.id,
                        temperature_c=temp_c,
                        wind_speed_ms=wind_ms,
                        wind_direction_deg=wind_deg,
                        wind_cardinal=degrees_to_cardinal(wind_deg),
                        observed_at=ts,
                        notes="Observación automática estación meteorológica" if not is_spike_day else "Estabilidad atmosférica / viento bajo",
                        recorded_by=tecnico_user.id,
                    )
                )

                # Factor físico de dispersión: menos viento = mayor concentración; mayor temp = mayor O3
                wind_disp = max(0.55, min(1.55, 3.0 / (wind_ms + 0.9)))
                temp_o3_boost = max(0.75, 1.0 + (temp_c - 26.0) * 0.045)

                for pol, (base_val, unit) in pollutant_baselines.items():
                    if pol == "O3":
                        # Ozono pico por la tarde y proporcional a temperatura/radiación
                        val = base_val * (0.82 if is_morning else 1.18) * temp_o3_boost * (0.75 + 0.35 * f_loc)
                    else:
                        # Partículas y gases primarios: más altos con tráfico matutino, poco viento y factor urbano-industrial
                        val = base_val * f_loc * episode_mult * wind_disp * (1.12 if is_morning else 0.95)
                    val = max(0.2, val * rng.uniform(0.90, 1.10))
                    val = round(val, 2 if unit == "ppm" else 1)

                    measurements_batch.append(
                        Measurement(
                            station_id=st.id,
                            pollutant=pol,
                            value=val,
                            unit=unit,
                            measured_at=ts,
                            source="seed",
                            notes=None,
                            recorded_by=tecnico_user.id,
                        )
                    )

    db.bulk_save_objects(meteo_batch)
    db.bulk_save_objects(measurements_batch)
    db.commit()

    return {
        "seeded": True,
        "users": len(users),
        "stations": len(stations),
        "measurements": len(measurements_batch),
        "meteorology": len(meteo_batch),
        "dem_models": 1,
    }
