# Matriz de Cumplimiento de Requerimientos — Atmos3D

Documento de trazabilidad frente a la especificación oficial **`Proyecto Sistema de monitoreo de contaminación del aire`** y las instrucciones del anuncio de Classroom (`2026.C4.proyecto`, Prof. Sirgei García Ballinas).

---

## 1. Roles del sistema

| Rol exigido | Código en Atmos3D | Cuenta demo | Verificación |
| :--- | :--- | :--- | :--- |
| Administrador | `admin` | `admin` / `Admin2026!` | Usuarios, roles, estaciones, umbrales y control total (`deps.py`, `AdminPage.tsx`) |
| Técnico ambiental | `tecnico` | `tecnico` / `Tecnico2026!` | Registro/edición/importación de contaminantes, clima, geografía y DEM |
| Analista ambiental | `analista` | `analista` / `Analista2026!` | Mapas IDW/Kriging, 3D, comparación temporal, umbrales y reportes |
| Usuario de consulta | `consulta` | `consulta` / `Consulta2026!` | Solo lectura en mapas, 3D, dashboard y reportes (`403` en mutaciones) |

---

## 2. Requerimientos Funcionales (`RF-01` a `RF-10`)

| Código | Requerimiento | Implementación Backend | Implementación Frontend | Estado |
| :--- | :--- | :--- | :--- | :--- |
| **RF-01.1** | Registrar coordenadas (lat, lon) | `POST /api/v1/geography/points` | `GeographyPage.tsx` (formulario + clic en mapa) | ✅ Cumplido |
| **RF-01.2** | Registrar elevaciones (m.s.n.m.) | `GeoPoint.elevation_msnm` | Campo elevación + tabla y popup | ✅ Cumplido |
| **RF-01.3** | Importar coordenadas CSV, Excel o GeoJSON | `POST /api/v1/geography/import` (`import_service.py`) | Subida de archivo + muestras en `sample_data/` | ✅ Cumplido |
| **RF-01.4** | Visualizar puntos en mapa interactivo | `GET /api/v1/geography/points` | `Map2DView.tsx` (Leaflet) | ✅ Cumplido |
| **RF-01.5** | Delimitar zonas de estudio con polígonos | `POST /api/v1/geography/zones` + área km² | Modo dibujo interactivo en `GeographyPage.tsx` | ✅ Cumplido |
| **RF-01.6** | Validar coordenadas geográficas válidas | Pydantic `ge=-90, le=90`, `ge=-180, le=180` + rechazo fila a fila | Mensajes claros de error y filas rechazadas | ✅ Cumplido |
| **RF-02.1** | Importar Modelos Digitales de Elevación (DEM) | `POST /api/v1/dem/import` (`.asc`, `.csv`, `.xlsx`, `.json`) | Formulario importador DEM en `Terrain3DPage.tsx` | ✅ Cumplido |
| **RF-02.2** | Procesar información de elevación del terreno | `compute_dem_terrain_stats` ($\|\nabla h\|$, mín/máx/prom) | Panel de métricas topográficas en `Terrain3DPage.tsx` | ✅ Cumplido |
| **RF-02.3** | Generar modelos 3D a partir de topografía | `GET /api/v1/dem/{id}` (malla 2D `elevation_grid`) | `Terrain3DCanvas.tsx` (`THREE.BufferGeometry`) | ✅ Cumplido |
| **RF-02.4** | Visualizar terreno en tres dimensiones | Malla 45×45 del Valle de Tuxtla Gutiérrez | WebGL Three.js con iluminación y relieve | ✅ Cumplido |
| **RF-02.5** | Acercar, alejar, rotar y desplazar modelo 3D | — | `OrbitControls` + botón "Centrar cámara" + slider vertical | ✅ Cumplido |
| **RF-02.6** | Superponer estaciones sobre modelo 3D | `stations_overlay` con coordenadas $(u, v, z)$ | Balizas 3D con etiquetas sobre el relieve en `Terrain3DCanvas.tsx` | ✅ Cumplido |
| **RF-03.1–03.4** | Registrar estaciones (código, nombre, desc, ubicación, lat/lon, elevación) | `POST/PUT /api/v1/stations` | `StationsPage.tsx` | ✅ Cumplido |
| **RF-03.5** | Consultar historial de cada estación | `GET /api/v1/stations/{id}/history` | Panel de historial completo (contaminantes + clima) | ✅ Cumplido |
| **RF-03.6** | Activar o desactivar estaciones | `PATCH /api/v1/stations/{id}/toggle` | Botón toggle activo/inactivo | ✅ Cumplido |
| **RF-03.7** | Visualizar todas las estaciones en un mapa | `GET /api/v1/stations` | `Map2DView.tsx` en `StationsPage.tsx` | ✅ Cumplido |
| **RF-04.1–04.6** | Registrar PM2.5, PM10, NO₂, SO₂, CO, O₃ con estación, fecha/hora y unidad (`µg/m³`/`ppm`) | `POST /api/v1/measurements` (`Measurement`) | `MeasurementsPage.tsx` | ✅ Cumplido |
| **RF-04.7** | Captura manual mediante formularios | `POST /api/v1/measurements` | Formulario completo en `MeasurementsPage.tsx` | ✅ Cumplido |
| **RF-04.8** | Importar mediciones desde CSV o Excel | `POST /api/v1/measurements/import` | Importador con archivos muestra `mediciones_ejemplo.csv/.xlsx` | ✅ Cumplido |
| **RF-04.9** | Consultar, editar y corregir mediciones | `GET/PUT/DELETE /api/v1/measurements/{id}` | Edición inline + filtros en tabla | ✅ Cumplido |
| **RF-04.10** | Validar valores numéricos y rangos configurables | `_validate_value_range` contra `pollutant_thresholds` | Editable en `AdminPage.tsx` y validado en tiempo real | ✅ Cumplido |
| **RF-05.1–05.5** | Temperatura (°C), velocidad viento (`m/s` o `km/h`), dirección (grados y cardinal), estación y fecha/hora | `POST /api/v1/meteorology` | `MeteorologyPage.tsx` | ✅ Cumplido |
| **RF-05.6** | Consultar historial meteorológico | `GET /api/v1/meteorology` | Tabla histórica en `MeteorologyPage.tsx` | ✅ Cumplido |
| **RF-05.7** | Relacionar variables meteorológicas con contaminantes | `GET /api/v1/meteorology/correlation` (Pearson $r$, rosa de vientos) | Gráfica de dispersión + rosa cardinal + interpretación | ✅ Cumplido |
| **RF-06.1–06.6** | Mapas de PM2.5, PM10 y gases, escalas de color, estaciones, selector de contaminante y filtro fecha/hora | `GET /api/v1/interpolation/map` | `PollutionMapPage.tsx` + `Map2DView.tsx` | ✅ Cumplido |
| **RF-06.7** | Interpolación espacial **IDW** y **Kriging** | `interpolate_idw` e `interpolate_ordinary_kriging` (Lagrange $\mu$) | Selector IDW / Kriging + panel matemático en vivo | ✅ Cumplido |
| **RF-06.8** | Superponer mapas de contaminación sobre modelo 3D | `GET /api/v1/interpolation/map?dem_id=...` | Modos Híbrido y Contaminación 3D en `Terrain3DPage.tsx` | ✅ Cumplido |
| **RF-06.9** | Exportar mapas como imágenes o PDF | `html2canvas` + `jsPDF` + `GET /api/v1/reports/critical-zones` | Botones Exportar PNG y PDF en 2D y 3D | ✅ Cumplido |
| **RF-06 Nota** | Distinguir claramente estimaciones de mediciones reales | `is_real_measurement`, `variance_grid`, `estimation_disclaimer` | Aviso destacado, leyenda dual, pines sólidos vs superficie estimada y capa $\sigma^2_K$ | ✅ Cumplido |
| **RF-07.1–07.7** | Zonas críticas, umbrales configurables, puntos críticos, mapa de calor, máx/mín/prom, ranking y reportes | `compute_spatial_analysis` + `/critical-zones` + `/reports/critical-zones` | Capa Heatmap, focos críticos, barras de cobertura, ranking y PDF | ✅ Cumplido |
| **RF-08.1** | Consultar por día, semana, mes o año | `GET /api/v1/analysis/temporal?granularity=...` | Selector Día / Semana / Mes / Año en `TemporalPage.tsx` | ✅ Cumplido |
| **RF-08.2** | Comparar concentraciones entre 2 o más fechas | `GET /api/v1/analysis/compare?dates=...` | Selector múltiple de fechas, gráfica comparativa y tabla de variación % | ✅ Cumplido |
| **RF-09.1** | Reportes por contaminante | `GET /api/v1/reports/pollutant?format=pdf|csv` | `ReportsPage.tsx` | ✅ Cumplido |
| **RF-09.2** | Reportes por estación de monitoreo | `GET /api/v1/reports/station/{id}?format=pdf|csv` | `ReportsPage.tsx` | ✅ Cumplido |
| **RF-10.1–10.3** | Login/logout, gestión usuarios/contraseñas, roles y permisos | `/auth/*`, `/users/*`, JWT + bcrypt + `require_roles` | `LoginPage.tsx` + `AdminPage.tsx` + rutas protegidas | ✅ Cumplido |

---

## 3. Entregables del anuncio de Classroom (`2026.C4.proyecto`)

- [x] **Código completo y probado (BD + Backend + Frontend + AWS scripts)** — Listo.
- [ ] **Video de marketing (3 a 5 min)** — Guion listo en `docs/GUION_VIDEO_MARKETING.md` (falta grabarlo).
- [ ] **Video de diseño, código e implementación (15 a 20 min)** — Guion listo en `docs/GUION_VIDEO_TECNICO_CODIGO.md` (falta grabarlo).
- [ ] **Videos de despliegue en AWS (BD, Backend, Frontend)** con cámara minimizada mostrando rostro y explicando con voz — Guía + scripts listos en `deploy/GUIA_DESPLIEGUE_AWS.md` y `docs/GUION_VIDEOS_DESPLIEGUE_AWS.md` (falta ejecutar en tu cuenta AWS y grabarlo).
- [ ] **Subir todos los videos a Google Drive y entregar el enlace** en Classroom antes del **viernes 4 de diciembre de 2026 a las 20:59 hrs**.
