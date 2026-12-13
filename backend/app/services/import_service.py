import io
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd


def parse_tabular_upload(content: bytes, filename: str) -> pd.DataFrame:
    """Lee archivos CSV o Excel (.xlsx / .xls) en DataFrame normalizando encabezados."""
    lower = filename.lower()
    if lower.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(content))
    elif lower.endswith((".xlsx", ".xls")):
        df = pd.read_excel(io.BytesIO(content))
    else:
        raise ValueError("Formato no soportado. Usa archivos .csv o .xlsx.")
    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    return df


def parse_geo_upload(content: bytes, filename: str) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Importa coordenadas (puntos y opcionalmente polígonos) desde CSV, Excel o GeoJSON (RF-01.3).
    Retorna (points_list, polygons_list).
    """
    lower = filename.lower()
    points: List[Dict[str, Any]] = []
    polygons: List[Dict[str, Any]] = []

    if lower.endswith((".geojson", ".json")):
        data = json.loads(content.decode("utf-8"))
        features = []
        if data.get("type") == "FeatureCollection":
            features = data.get("features", [])
        elif data.get("type") == "Feature":
            features = [data]
        elif data.get("type") in ("Point", "Polygon"):
            features = [{"type": "Feature", "properties": {}, "geometry": data}]
        else:
            raise ValueError("GeoJSON inválido: se esperaba FeatureCollection, Feature, Point o Polygon.")

        for idx, feat in enumerate(features, start=1):
            geom = feat.get("geometry") or {}
            props = feat.get("properties") or {}
            gtype = geom.get("type")
            if gtype == "Point":
                coords = geom.get("coordinates", [])
                if len(coords) < 2:
                    continue
                lon, lat = float(coords[0]), float(coords[1])
                elev = float(coords[2]) if len(coords) >= 3 else float(props.get("elevation_msnm", props.get("elevacion", 530.0)))
                points.append(
                    {
                        "name": str(props.get("name", props.get("nombre", f"Punto GeoJSON {idx}"))),
                        "latitude": lat,
                        "longitude": lon,
                        "elevation_msnm": elev,
                        "category": str(props.get("category", props.get("categoria", "geojson"))),
                        "notes": str(props.get("notes", props.get("descripcion", ""))) or None,
                    }
                )
            elif gtype == "Polygon":
                polygons.append(
                    {
                        "name": str(props.get("name", props.get("nombre", f"Zona GeoJSON {idx}"))),
                        "description": str(props.get("description", props.get("descripcion", "Importada desde GeoJSON"))),
                        "polygon_geojson": geom,
                    }
                )
        return points, polygons

    df = parse_tabular_upload(content, filename)
    lat_col = next((c for c in ("latitude", "latitud", "lat") if c in df.columns), None)
    lon_col = next((c for c in ("longitude", "longitud", "lon", "lng") if c in df.columns), None)
    elev_col = next((c for c in ("elevation_msnm", "elevacion", "elevation", "msnm", "altitud", "z") if c in df.columns), None)
    name_col = next((c for c in ("name", "nombre", "punto", "id") if c in df.columns), None)
    cat_col = next((c for c in ("category", "categoria", "tipo") if c in df.columns), None)
    notes_col = next((c for c in ("notes", "notas", "descripcion") if c in df.columns), None)

    if not lat_col or not lon_col:
        raise ValueError("El archivo debe incluir columnas de latitud (lat/latitud/latitude) y longitud (lon/longitud/longitude).")

    for idx, row in df.iterrows():
        lat = float(row[lat_col])
        lon = float(row[lon_col])
        elev = float(row[elev_col]) if elev_col and pd.notna(row[elev_col]) else 530.0
        name = str(row[name_col]).strip() if name_col and pd.notna(row[name_col]) else f"Punto {idx + 1}"
        cat = str(row[cat_col]).strip() if cat_col and pd.notna(row[cat_col]) else "importado"
        notes = str(row[notes_col]).strip() if notes_col and pd.notna(row[notes_col]) else None
        points.append(
            {
                "name": name,
                "latitude": lat,
                "longitude": lon,
                "elevation_msnm": elev,
                "category": cat,
                "notes": notes,
            }
        )
    return points, polygons


def parse_dem_upload(content: bytes, filename: str) -> Dict[str, Any]:
    """
    Importa Modelos Digitales de Elevación (DEM — RF-02.1) en formato:
    - ESRI ASCII Grid (.asc)
    - CSV de puntos (lat, lon, elevation) interpolado a malla regular
    - JSON DEM ({min_lat, max_lat, min_lon, max_lon, elevation_grid})
    """
    lower = filename.lower()

    if lower.endswith(".asc"):
        text = content.decode("utf-8", errors="replace").strip().splitlines()
        header: Dict[str, float] = {}
        data_lines: List[str] = []
        for line in text:
            s = line.strip()
            if not s:
                continue
            parts = s.split()
            key = parts[0].lower()
            if key in ("ncols", "nrows", "xllcorner", "yllcorner", "xllcenter", "yllcenter", "cellsize", "nodata_value"):
                header[key] = float(parts[1])
            else:
                data_lines.append(s)

        ncols = int(header.get("ncols", 0))
        nrows = int(header.get("nrows", 0))
        if ncols < 2 or nrows < 2:
            raise ValueError("Archivo .asc inválido: faltan encabezados ncols y nrows (>= 2).")
        cellsize = float(header.get("cellsize", 0.005))
        min_lon = float(header.get("xllcorner", header.get("xllcenter", -93.215)))
        min_lat = float(header.get("yllcorner", header.get("yllcenter", 16.615)))
        nodata = float(header.get("nodata_value", -9999.0))

        flat_vals = []
        for dl in data_lines:
            flat_vals.extend(float(x) for x in dl.split())
        if len(flat_vals) < nrows * ncols:
            raise ValueError(f"El archivo .asc contiene {len(flat_vals)} valores; se esperaban {nrows * ncols}.")

        arr = np.array(flat_vals[: nrows * ncols], dtype=float).reshape((nrows, ncols))
        valid_mask = arr != nodata
        valid_mean = float(np.mean(arr[valid_mask])) if np.any(valid_mask) else 500.0
        arr = np.where(valid_mask, arr, valid_mean)

        max_lon = min_lon + cellsize * (ncols - 1)
        max_lat = min_lat + cellsize * (nrows - 1)
        return {
            "source_format": "asc",
            "rows": nrows,
            "cols": ncols,
            "min_lat": round(min_lat, 6),
            "max_lat": round(max_lat, 6),
            "min_lon": round(min_lon, 6),
            "max_lon": round(max_lon, 6),
            "min_elevation": round(float(np.min(arr)), 1),
            "max_elevation": round(float(np.max(arr)), 1),
            "avg_elevation": round(float(np.mean(arr)), 1),
            "elevation_grid": [[round(float(v), 1) for v in row] for row in arr],
        }

    if lower.endswith(".json"):
        data = json.loads(content.decode("utf-8"))
        grid = data.get("elevation_grid") or data.get("grid")
        if not grid or not isinstance(grid, list) or len(grid) < 2:
            raise ValueError("JSON DEM debe incluir una matriz 'elevation_grid' de al menos 2×2.")
        arr = np.array(grid, dtype=float)
        nrows, ncols = arr.shape
        return {
            "source_format": "json",
            "rows": int(nrows),
            "cols": int(ncols),
            "min_lat": float(data["min_lat"]),
            "max_lat": float(data["max_lat"]),
            "min_lon": float(data["min_lon"]),
            "max_lon": float(data["max_lon"]),
            "min_elevation": round(float(np.min(arr)), 1),
            "max_elevation": round(float(np.max(arr)), 1),
            "avg_elevation": round(float(np.mean(arr)), 1),
            "elevation_grid": [[round(float(v), 1) for v in row] for row in arr],
        }

    if lower.endswith((".csv", ".xlsx", ".xls")):
        df = parse_tabular_upload(content, filename)
        lat_col = next((c for c in ("latitude", "latitud", "lat") if c in df.columns), None)
        lon_col = next((c for c in ("longitude", "longitud", "lon") if c in df.columns), None)
        elev_col = next((c for c in ("elevation_msnm", "elevacion", "elevation", "msnm", "z") if c in df.columns), None)
        if not (lat_col and lon_col and elev_col):
            raise ValueError("CSV/Excel DEM debe tener columnas latitud, longitud y elevacion.")

        lats = df[lat_col].astype(float).to_numpy()
        lons = df[lon_col].astype(float).to_numpy()
        elevs = df[elev_col].astype(float).to_numpy()
        min_lat, max_lat = float(np.min(lats)), float(np.max(lats))
        min_lon, max_lon = float(np.min(lons)), float(np.max(lons))
        if abs(max_lat - min_lat) < 1e-6 or abs(max_lon - min_lon) < 1e-6:
            raise ValueError("Los puntos del DEM deben cubrir un área 2D (distintas latitudes y longitudes).")

        size = 32
        glats = np.linspace(max_lat, min_lat, size)
        glons = np.linspace(min_lon, max_lon, size)
        lon_m, lat_m = np.meshgrid(glons, glats)
        dx = lon_m[:, :, None] - lons[None, None, :]
        dy = lat_m[:, :, None] - lats[None, None, :]
        d2 = dx ** 2 + dy ** 2 + 1e-10
        w = 1.0 / d2
        arr = np.sum(w * elevs[None, None, :], axis=2) / np.sum(w, axis=2)

        return {
            "source_format": "csv" if lower.endswith(".csv") else "xlsx",
            "rows": size,
            "cols": size,
            "min_lat": round(min_lat, 6),
            "max_lat": round(max_lat, 6),
            "min_lon": round(min_lon, 6),
            "max_lon": round(max_lon, 6),
            "min_elevation": round(float(np.min(arr)), 1),
            "max_elevation": round(float(np.max(arr)), 1),
            "avg_elevation": round(float(np.mean(arr)), 1),
            "elevation_grid": [[round(float(v), 1) for v in row] for row in arr],
        }

    raise ValueError("Formato DEM no soportado. Usa .asc (ESRI ASCII Grid), .csv, .xlsx o .json.")


def parse_timestamp(val: Any) -> datetime:
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    dt = pd.to_datetime(val, utc=True)
    return dt.to_pydatetime()
