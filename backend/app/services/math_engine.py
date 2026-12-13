import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy.ndimage import maximum_filter


def classify_value(value: float, threshold: Dict[str, float]) -> Dict[str, str]:
    """Clasifica un valor de concentración según umbrales configurables (RF-07.2)."""
    if value <= threshold["good_max"]:
        return {"level": "Bueno", "code": "good", "color": "#15803D"}
    if value <= threshold["moderate_max"]:
        return {"level": "Moderado", "code": "moderate", "color": "#CA8A04"}
    if value <= threshold["sensitive_max"]:
        return {"level": "Dañino para sensibles", "code": "sensitive", "color": "#EA580C"}
    if value <= threshold["unhealthy_max"]:
        return {"level": "Dañino", "code": "unhealthy", "color": "#DC2626"}
    return {"level": "Crítico / Muy dañino", "code": "critical", "color": "#7E22CE"}


def latlon_to_km(
    lats: np.ndarray, lons: np.ndarray, ref_lat: float, ref_lon: float
) -> Tuple[np.ndarray, np.ndarray]:
    """Proyección métrica local (km) usando tangente en el centroide de la región."""
    cos_lat = math.cos(math.radians(ref_lat))
    x_km = (lons - ref_lon) * 111.32 * cos_lat
    y_km = (lats - ref_lat) * 110.574
    return x_km, y_km


def compute_polygon_area_km2(coords: List[List[float]]) -> float:
    """Calcula el área aproximada (km²) de un polígono GeoJSON con la fórmula de Gauss (shoelace)."""
    if len(coords) < 3:
        return 0.0
    lons = np.array([float(c[0]) for c in coords], dtype=float)
    lats = np.array([float(c[1]) for c in coords], dtype=float)
    ref_lat = float(np.mean(lats))
    ref_lon = float(np.mean(lons))
    x, y = latlon_to_km(lats, lons, ref_lat, ref_lon)
    area = 0.5 * abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))))
    return round(area, 2)


def _variogram_value(
    h: np.ndarray, model: str, nugget: float, partial_sill: float, range_km: float
) -> np.ndarray:
    """Evalúa semivariograma teórico γ(h) para Kriging Ordinario."""
    h = np.asarray(h, dtype=float)
    a = max(range_km, 1e-3)
    gamma = np.zeros_like(h, dtype=float)
    pos = h > 1e-9
    hp = h[pos]

    if model == "exponential":
        gamma[pos] = nugget + partial_sill * (1.0 - np.exp(-3.0 * hp / a))
    elif model == "gaussian":
        gamma[pos] = nugget + partial_sill * (1.0 - np.exp(-3.0 * (hp / a) ** 2))
    else:  # spherical (default)
        ratio = np.minimum(hp / a, 1.0)
        gamma[pos] = nugget + partial_sill * (1.5 * ratio - 0.5 * (ratio ** 3))
    return gamma


def _fit_variogram_params(
    xs: np.ndarray, ys: np.ndarray, vals: np.ndarray
) -> Tuple[float, float, float]:
    """Estima parámetros del semivariograma (nugget, partial_sill, range_km) a partir de muestras."""
    n = len(vals)
    var = float(np.var(vals)) if n > 1 else 1.0
    if var < 1e-6:
        var = 1.0

    dx = xs[:, None] - xs[None, :]
    dy = ys[:, None] - ys[None, :]
    dists = np.sqrt(dx ** 2 + dy ** 2)
    max_dist = float(np.max(dists)) if n > 1 else 10.0

    # Semivariograma empírico para estimar rango y efecto pepita
    tri_i, tri_j = np.triu_indices(n, k=1)
    pair_d = dists[tri_i, tri_j]
    pair_sv = 0.5 * (vals[tri_i] - vals[tri_j]) ** 2

    nugget = max(1e-4, 0.05 * var)
    sill = max(nugget + 1e-3, float(np.percentile(pair_sv, 75)) if len(pair_sv) else var)
    partial_sill = max(1e-3, sill - nugget)

    # Estimar rango como ~65% de la distancia máxima entre estaciones
    range_km = max(1.5, 0.65 * max_dist)
    return round(nugget, 4), round(partial_sill, 4), round(range_km, 3)


def interpolate_idw(
    station_lats: np.ndarray,
    station_lons: np.ndarray,
    station_vals: np.ndarray,
    grid_lats: np.ndarray,
    grid_lons: np.ndarray,
    power: float = 2.0,
) -> Tuple[np.ndarray, Dict[str, Any]]:
    """
    Interpolación espacial IDW (Inverse Distance Weighting — RF-06.7):
      C_hat(x, y) = sum(w_i * C_i) / sum(w_i),   w_i = 1 / d_i^p
    """
    ref_lat = float(np.mean(station_lats))
    ref_lon = float(np.mean(station_lons))
    sx, sy = latlon_to_km(station_lats, station_lons, ref_lat, ref_lon)

    lon_mesh, lat_mesh = np.meshgrid(grid_lons, grid_lats)
    gx, gy = latlon_to_km(lat_mesh, lon_mesh, ref_lat, ref_lon)

    # Distancias (rows, cols, n_stations)
    dx = gx[:, :, None] - sx[None, None, :]
    dy = gy[:, :, None] - sy[None, None, :]
    dists = np.sqrt(dx ** 2 + dy ** 2)

    # Evitar división por cero y preservar exactamente el valor medido en la estación
    exact_mask = dists < 1e-6
    safe_dists = np.where(exact_mask, 1.0, dists)
    weights = 1.0 / (safe_dists ** power)
    weighted_sum = np.sum(weights * station_vals[None, None, :], axis=2)
    weight_total = np.sum(weights, axis=2)
    z_grid = weighted_sum / np.maximum(weight_total, 1e-12)

    # Asignar valor exacto donde la celda coincide con una estación
    if np.any(exact_mask):
        has_exact = np.any(exact_mask, axis=2)
        exact_idx = np.argmax(exact_mask, axis=2)
        z_grid = np.where(has_exact, station_vals[exact_idx], z_grid)

    meta = {
        "method": "IDW",
        "formula": "C(x,y) = Σ [w_i(x,y) · C_i] / Σ w_i(x,y),  w_i = 1 / d((x,y),(x_i,y_i))^p",
        "power_p": power,
        "stations_used": int(len(station_vals)),
    }
    return z_grid, meta


def interpolate_ordinary_kriging(
    station_lats: np.ndarray,
    station_lons: np.ndarray,
    station_vals: np.ndarray,
    grid_lats: np.ndarray,
    grid_lons: np.ndarray,
    variogram_model: str = "spherical",
) -> Tuple[np.ndarray, np.ndarray, Dict[str, Any]]:
    """
    Kriging Ordinario (RF-06.7) con Multiplicadores de Lagrange:
    Minimiza la varianza de estimación sujeto a la restricción de insesgamiento Σ λ_i = 1.
    Sistema lineal aumentado (n+1)x(n+1):
        [ Γ   1 ] [ λ ] = [ γ_0 ]
        [ 1^T 0 ] [ μ ]   [  1  ]
    donde μ es el Multiplicador de Lagrange.
    """
    n = len(station_vals)
    ref_lat = float(np.mean(station_lats))
    ref_lon = float(np.mean(station_lons))
    sx, sy = latlon_to_km(station_lats, station_lons, ref_lat, ref_lon)

    nugget, partial_sill, range_km = _fit_variogram_params(sx, sy, station_vals)

    # Matriz de distancias entre estaciones
    dx_s = sx[:, None] - sx[None, :]
    dy_s = sy[:, None] - sy[None, :]
    dist_s = np.sqrt(dx_s ** 2 + dy_s ** 2)

    gamma_mat = _variogram_value(dist_s, variogram_model, nugget, partial_sill, range_km)
    np.fill_diagonal(gamma_mat, 0.0)

    # Matriz aumentada de Kriging-Lagrange K (n+1 x n+1)
    K = np.ones((n + 1, n + 1), dtype=float)
    K[:n, :n] = gamma_mat
    K[n, n] = 0.0
    # Regularización numérica diminuta en la diagonal para garantizar invertibilidad
    K[:n, :n] += np.eye(n) * 1e-6

    K_inv = np.linalg.pinv(K)

    lon_mesh, lat_mesh = np.meshgrid(grid_lons, grid_lats)
    gx, gy = latlon_to_km(lat_mesh, lon_mesh, ref_lat, ref_lon)
    rows, cols = gx.shape

    # Distancias de todos los nodos de la malla a las n estaciones -> (rows*cols, n)
    gx_flat = gx.ravel()
    gy_flat = gy.ravel()
    dx_g = gx_flat[:, None] - sx[None, :]
    dy_g = gy_flat[:, None] - sy[None, :]
    dist_g = np.sqrt(dx_g ** 2 + dy_g ** 2)

    gamma_0 = _variogram_value(dist_g, variogram_model, nugget, partial_sill, range_km)
    # Vector del lado derecho rhs (N_pts, n+1)
    rhs = np.ones((gx_flat.size, n + 1), dtype=float)
    rhs[:, :n] = gamma_0

    # Resolver pesos [λ_1, ..., λ_n, μ] para toda la malla de forma vectorizada
    sol = rhs @ K_inv.T  # (N_pts, n+1)
    lambdas = sol[:, :n]
    mu_lagrange = sol[:, n]

    # Estimación C_hat(x, y) = Σ λ_i · C_i (acotada a >= 0 por física de concentraciones)
    z_flat = np.maximum(0.0, lambdas @ station_vals)
    # Varianza de Kriging σ²_K(x, y) = Σ λ_i · γ(h_{i,0}) + μ
    var_flat = np.maximum(0.0, np.sum(lambdas * gamma_0, axis=1) + mu_lagrange)

    # Preservación exacta en puntos de estación
    exact_mask = dist_g < 1e-6
    if np.any(exact_mask):
        has_exact = np.any(exact_mask, axis=1)
        exact_idx = np.argmax(exact_mask, axis=1)
        z_flat = np.where(has_exact, station_vals[exact_idx], z_flat)
        var_flat = np.where(has_exact, 0.0, var_flat)

    z_grid = z_flat.reshape((rows, cols))
    var_grid = var_flat.reshape((rows, cols))
    mu_grid = mu_lagrange.reshape((rows, cols))

    peak_flat_idx = int(np.argmax(z_flat))
    peak_sum_lambda = float(np.sum(lambdas[peak_flat_idx]))
    peak_mu = float(mu_lagrange[peak_flat_idx])

    meta = {
        "method": "Kriging Ordinario",
        "formula": "min Var[C*(x,y)-C(x,y)] sujeto a Σ λ_i = 1  ⇒  L(λ,μ) = Var + 2μ(Σ λ_i - 1)",
        "variogram_model": variogram_model,
        "nugget_c0": nugget,
        "partial_sill_c1": partial_sill,
        "sill_total": round(nugget + partial_sill, 4),
        "range_km": range_km,
        "lagrange_multiplier_at_peak": round(peak_mu, 5),
        "lagrange_multiplier_mean": round(float(np.mean(mu_grid)), 5),
        "unbiasedness_sum_lambda_check": round(peak_sum_lambda, 6),
        "mean_kriging_variance": round(float(np.mean(var_grid)), 4),
        "max_kriging_std": round(float(np.sqrt(np.max(var_grid))), 3),
        "stations_used": int(n),
    }
    return z_grid, var_grid, meta


def compute_spatial_analysis(
    stations_data: List[Dict[str, Any]],
    bounds: Dict[str, float],
    threshold: Dict[str, float],
    method: str = "idw",
    grid_size: int = 40,
    power: float = 2.0,
    variogram_model: str = "spherical",
) -> Dict[str, Any]:
    """
    Ejecuta interpolación espacial completa (IDW o Kriging Ordinario),
    calcula campo gradiente ∇C(x,y), identifica zonas críticas / máximos locales,
    y clasifica toda la superficie respecto a los umbrales configurables.
    """
    if not stations_data:
        raise ValueError("No hay mediciones de estaciones disponibles para el filtro seleccionado.")

    lats = np.array([float(s["latitude"]) for s in stations_data], dtype=float)
    lons = np.array([float(s["longitude"]) for s in stations_data], dtype=float)
    vals = np.array([float(s["value"]) for s in stations_data], dtype=float)

    grid_size = max(12, min(80, int(grid_size)))
    grid_lats = np.linspace(bounds["max_lat"], bounds["min_lat"], grid_size)  # fila 0 = Norte
    grid_lons = np.linspace(bounds["min_lon"], bounds["max_lon"], grid_size)  # col 0 = Oeste

    variance_grid: Optional[np.ndarray] = None
    if method.lower() == "kriging" and len(stations_data) >= 3:
        z_grid, variance_grid, math_meta = interpolate_ordinary_kriging(
            lats, lons, vals, grid_lats, grid_lons, variogram_model=variogram_model
        )
    else:
        z_grid, math_meta = interpolate_idw(lats, lons, vals, grid_lats, grid_lons, power=power)

    # Gradiente espacial ∇C(x,y) = (∂C/∂x, ∂C/∂y) en unidades/km
    ref_lat = 0.5 * (bounds["min_lat"] + bounds["max_lat"])
    dlat_km = abs(float(grid_lats[0] - grid_lats[1])) * 110.574
    dlon_km = abs(float(grid_lons[1] - grid_lons[0])) * 111.32 * math.cos(math.radians(ref_lat))
    # fila 0 es norte (y decrece al bajar de fila) => ∂C/∂y = -∂C/∂row
    dC_drow, dC_dcol = np.gradient(z_grid, dlat_km, dlon_km)
    dC_dy = -dC_drow
    dC_dx = dC_dcol
    grad_mag = np.sqrt(dC_dx ** 2 + dC_dy ** 2)

    # Muestreo de vectores gradiente (8x8 flechas limpias para visualización 2D/3D)
    step = max(1, grid_size // 8)
    gradient_vectors = []
    for r in range(step // 2, grid_size, step):
        for c in range(step // 2, grid_size, step):
            gradient_vectors.append(
                {
                    "lat": round(float(grid_lats[r]), 5),
                    "lon": round(float(grid_lons[c]), 5),
                    "dx": round(float(dC_dx[r, c]), 4),
                    "dy": round(float(dC_dy[r, c]), 4),
                    "magnitude": round(float(grad_mag[r, c]), 4),
                    "value": round(float(z_grid[r, c]), 2),
                }
            )

    # Detección de máximos locales y zonas críticas (RF-07.1, RF-07.3)
    local_max_mask = (z_grid == maximum_filter(z_grid, size=5)) & (z_grid >= threshold["moderate_max"] * 0.75)
    hotspot_coords = np.argwhere(local_max_mask)
    hotspots = []
    for r, c in hotspot_coords:
        val = float(z_grid[r, c])
        cls = classify_value(val, threshold)
        # Encontrar estación más cercana para referencia
        d_km = np.sqrt(
            ((lats - grid_lats[r]) * 110.574) ** 2
            + ((lons - grid_lons[c]) * 111.32 * math.cos(math.radians(ref_lat))) ** 2
        )
        nearest_idx = int(np.argmin(d_km))
        hotspots.append(
            {
                "latitude": round(float(grid_lats[r]), 5),
                "longitude": round(float(grid_lons[c]), 5),
                "estimated_value": round(val, 2),
                "risk_level": cls["level"],
                "risk_code": cls["code"],
                "color": cls["color"],
                "gradient_magnitude": round(float(grad_mag[r, c]), 3),
                "nearest_station": stations_data[nearest_idx]["station_name"],
                "distance_to_nearest_station_km": round(float(d_km[nearest_idx]), 2),
                "is_estimated": True,
            }
        )
    hotspots.sort(key=lambda h: h["estimated_value"], reverse=True)
    # Garantizar al menos el máximo global si la zona está limpia
    if not hotspots:
        r_max, c_max = np.unravel_index(int(np.argmax(z_grid)), z_grid.shape)
        val = float(z_grid[r_max, c_max])
        cls = classify_value(val, threshold)
        hotspots.append(
            {
                "latitude": round(float(grid_lats[r_max]), 5),
                "longitude": round(float(grid_lons[c_max]), 5),
                "estimated_value": round(val, 2),
                "risk_level": cls["level"],
                "risk_code": cls["code"],
                "color": cls["color"],
                "gradient_magnitude": round(float(grad_mag[r_max, c_max]), 3),
                "nearest_station": stations_data[0]["station_name"],
                "distance_to_nearest_station_km": 0.0,
                "is_estimated": True,
            }
        )

    # Distribución porcentual de riesgo sobre la superficie estimada
    total_cells = float(z_grid.size)
    risk_breakdown = {
        "good": round(float(np.sum(z_grid <= threshold["good_max"])) / total_cells * 100.0, 1),
        "moderate": round(
            float(np.sum((z_grid > threshold["good_max"]) & (z_grid <= threshold["moderate_max"])))
            / total_cells
            * 100.0,
            1,
        ),
        "sensitive": round(
            float(np.sum((z_grid > threshold["moderate_max"]) & (z_grid <= threshold["sensitive_max"])))
            / total_cells
            * 100.0,
            1,
        ),
        "unhealthy": round(
            float(np.sum((z_grid > threshold["sensitive_max"]) & (z_grid <= threshold["unhealthy_max"])))
            / total_cells
            * 100.0,
            1,
        ),
        "critical": round(float(np.sum(z_grid > threshold["unhealthy_max"])) / total_cells * 100.0, 1),
    }

    # Puntos para mapa de calor (RF-07.4): muestreo limpio sobre la malla estimada
    z_min = float(np.min(z_grid))
    z_max = float(np.max(z_grid))
    z_span = max(z_max - z_min, 1e-6)
    heatmap_points = []
    hm_step = max(1, grid_size // 20)
    for r in range(0, grid_size, hm_step):
        for c in range(0, grid_size, hm_step):
            val = float(z_grid[r, c])
            intensity = round(max(0.05, min(1.0, (val - z_min) / z_span)), 3)
            heatmap_points.append([round(float(grid_lats[r]), 5), round(float(grid_lons[c]), 5), intensity])

    # Estadísticas sobre mediciones REALES vs superficie ESTIMADA
    real_stats = {
        "max": round(float(np.max(vals)), 2),
        "min": round(float(np.min(vals)), 2),
        "avg": round(float(np.mean(vals)), 2),
        "std": round(float(np.std(vals)), 2),
        "count": int(len(vals)),
    }
    estimated_stats = {
        "max": round(z_max, 2),
        "min": round(z_min, 2),
        "avg": round(float(np.mean(z_grid)), 2),
        "std": round(float(np.std(z_grid)), 2),
        "max_gradient_per_km": round(float(np.max(grad_mag)), 3),
    }

    math_meta["max_gradient_per_km"] = estimated_stats["max_gradient_per_km"]

    return {
        "bounds": bounds,
        "grid_rows": grid_size,
        "grid_cols": grid_size,
        "grid_lats": [round(float(x), 5) for x in grid_lats],
        "grid_lons": [round(float(x), 5) for x in grid_lons],
        "estimated_grid": [[round(float(v), 2) for v in row] for row in z_grid],
        "variance_grid": (
            [[round(float(v), 3) for v in row] for row in variance_grid]
            if variance_grid is not None
            else None
        ),
        "measured_stations": [
            {
                **s,
                "is_real_measurement": True,
                "classification": classify_value(float(s["value"]), threshold),
            }
            for s in sorted(stations_data, key=lambda x: float(x["value"]), reverse=True)
        ],
        "hotspots": hotspots[:10],
        "heatmap_points": heatmap_points,
        "gradient_vectors": gradient_vectors,
        "risk_breakdown_pct": risk_breakdown,
        "real_stats": real_stats,
        "estimated_stats": estimated_stats,
        "threshold": threshold,
        "math_details": math_meta,
        "estimation_disclaimer": (
            "La superficie continua coloreada representa una ESTIMACIÓN por interpolación espacial "
            f"({math_meta['method']}). Los marcadores con borde sólido muestran las MEDICIONES REALES "
            "registradas directamente en cada estación."
        ),
    }


def compute_dem_terrain_stats(
    elevation_grid: List[List[float]], bounds: Dict[str, float]
) -> Dict[str, Any]:
    """Calcula pendientes topográficas ||∇h(x,y)|| del terreno 3D (RF-02.2)."""
    arr = np.array(elevation_grid, dtype=float)
    rows, cols = arr.shape
    ref_lat = 0.5 * (bounds["min_lat"] + bounds["max_lat"])
    dlat_m = max(1.0, abs(bounds["max_lat"] - bounds["min_lat"]) / max(rows - 1, 1) * 110574.0)
    dlon_m = max(
        1.0,
        abs(bounds["max_lon"] - bounds["min_lon"])
        / max(cols - 1, 1)
        * 111320.0
        * math.cos(math.radians(ref_lat)),
    )
    dh_dy, dh_dx = np.gradient(arr, dlat_m, dlon_m)
    slope_deg = np.degrees(np.arctan(np.sqrt(dh_dx ** 2 + dh_dy ** 2)))
    return {
        "min_elevation": round(float(np.min(arr)), 1),
        "max_elevation": round(float(np.max(arr)), 1),
        "avg_elevation": round(float(np.mean(arr)), 1),
        "max_slope_deg": round(float(np.max(slope_deg)), 2),
        "avg_slope_deg": round(float(np.mean(slope_deg)), 2),
        "relief_amplitude_m": round(float(np.max(arr) - np.min(arr)), 1),
    }


def compute_pearson(x: List[float], y: List[float]) -> Optional[float]:
    if len(x) < 3 or len(y) < 3:
        return None
    xa = np.array(x, dtype=float)
    ya = np.array(y, dtype=float)
    if np.std(xa) < 1e-9 or np.std(ya) < 1e-9:
        return 0.0
    return round(float(np.corrcoef(xa, ya)[0, 1]), 4)
