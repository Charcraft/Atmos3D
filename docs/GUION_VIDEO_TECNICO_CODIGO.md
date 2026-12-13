# Guion — Video de Diseño, Código e Implementación: Atmos3D

- **Duración objetivo:** **17 minutos 30 segundos** *(requisito del profesor: mínimo 15 min, máximo 20 min)*.
- **Objetivo del video:** Demostrar la arquitectura del sistema, la base de datos, el **fundamento matemático de Cálculo de Varias Variables** en el código real, el código Backend + Frontend y la ejecución en vivo de **todos los requerimientos funcionales (`RF-01` a `RF-10`)**.
- **Reparto:**
  - **Carlos M.** (Carlos de Jesús Martínez Pineda — 253432): Arquitectura, BD, Motor Matemático (IDW/Kriging/Lagrange), Backend FastAPI y Demos RF-01, RF-02, RF-06, RF-07 y RF-10.
  - **Carlos A.** (Carlos Alarcón Valencia): Diseño UI/UX, Frontend React + Leaflet + Three.js, Pruebas automatizadas `pytest` y Demos RF-03, RF-04, RF-05, RF-08 y RF-09.

---

## Preparación antes de grabar
1. Ten abierto **VS Code** con la carpeta `Atmos3D` y estas pestañas listas:
   - `database/schema.sql`
   - `backend/app/db/models.py`
   - `backend/app/services/math_engine.py`
   - `backend/app/routers/interpolation.py`
   - `backend/app/core/deps.py`
   - `frontend/src/components/Map2DView.tsx`
   - `frontend/src/components/Terrain3DCanvas.tsx`
   - `backend/tests/test_atmos3d_full.py`
2. Ten abierto el navegador con Atmos3D corriendo y Swagger en otra pestaña (`http://127.0.0.1:8000/docs`).
3. Ten a la mano la carpeta `sample_data/` para demostrar las importaciones en vivo (`coordenadas_chiapas.csv`, `zona_estudio_tuxtla.geojson`, `dem_valle_tuxtla.asc`, `mediciones_ejemplo.xlsx`).

---

## Bloque 1 — Introducción y Arquitectura del Sistema (0:00 – 2:00) · **Carlos M.**
- **En pantalla:** Mostrar la estructura de carpetas en VS Code y el archivo `README.md`.
- **Guion:**
  > "Hola profesor, somos **Carlos de Jesús Martínez Pineda** y **Carlos Alarcón Valencia** del grupo 4°C de la Universidad Politécnica de Chiapas. En este video técnico vamos a presentar el diseño, el código y la implementación completa de **Atmos3D**, nuestra plataforma web de monitoreo de contaminación del aire, cumpliendo al 100% con los requerimientos `RF-01` a `RF-10`.
  >
  > La arquitectura está separada en tres capas limpias listas para AWS:
  > 1. **Base de datos relacional en PostgreSQL** (con respaldo automático en SQLite para desarrollo local).
  > 2. **Backend REST en Python con FastAPI**, SQLAlchemy, NumPy, SciPy, Pandas y ReportLab para el motor matemático y reportes PDF.
  > 3. **Frontend en React + TypeScript + Tailwind CSS**, integrando **Leaflet** para cartografía 2D interactiva, **Three.js** para renderizado WebGL 3D del terreno y **Recharts** para analítica temporal y meteorológica."

---

## Bloque 2 — Diseño de Base de Datos y Seguridad RBAC (2:00 – 4:15) · **Carlos M.**
- **En pantalla:** Abrir `database/schema.sql`, luego `backend/app/db/models.py` y `backend/app/core/deps.py`.
- **Guion:**
  > "En `database/schema.sql` definimos las 8 tablas normalizadas con restricciones de integridad a nivel de motor:
  > - `users` con los 4 roles exigidos: `admin`, `tecnico`, `analista` y `consulta`, y contraseñas hasheadas con `bcrypt`.
  > - `study_zones` para polígonos GeoJSON y `geo_points` para coordenadas y elevaciones con `CHECK` de latitud `[-90, 90]` y longitud `[-180, 180]`.
  > - `dem_models` donde almacenamos la matriz bidimensional de elevación topográfica $z = h(x,y)$ y sus límites geográficos.
  > - `stations`, `measurements` (soportando `PM2.5`, `PM10`, `NO2`, `SO2`, `CO`, `O3` en `ug/m3` o `ppm`), `meteorology_records` y `pollutant_thresholds` para umbrales y rangos configurables.
  >
  > En `app/core/deps.py` implementamos la autenticación con **JWT** y el decorador `require_roles`, de modo que cada endpoint valida permisos en el servidor antes de ejecutar cualquier escritura."

---

## Bloque 3 — Código del Motor Matemático: Cálculo de Varias Variables (4:15 – 7:45) · **Carlos M.**
- **En pantalla:** Abrir `backend/app/services/math_engine.py` e ir haciendo scroll suave por `latlon_to_km`, `interpolate_idw`, `interpolate_ordinary_kriging`, el cálculo de `np.gradient` y `maximum_filter`.
- **Guion:**
  > "Esta es la parte medular que conecta directamente con nuestra materia de **Cálculo de Varias Variables**, ubicada en `backend/app/services/math_engine.py`.
  >
  > Primero, en `latlon_to_km`, proyectamos coordenadas geográficas $(\phi, \lambda)$ a un plano métrico local $(x, y)$ en kilómetros usando el coseno de la latitud media.
  >
  > Luego implementamos los dos métodos de interpolación espacial del `RF-06.7`:
  > 1. **IDW (`interpolate_idw`)**: evalúa $\hat{C}(x,y) = \frac{\sum w_i C_i}{\sum w_i}$ con pesos $w_i = 1/d_i^p$, garantizando interpolación exacta cuando $(x,y)$ coincide con una estación.
  > 2. **Kriging Ordinario (`interpolate_ordinary_kriging`)**: aquí aplicamos directamente **Multiplicadores de Lagrange**. Ajustamos automáticamente un semivariograma teórico $\gamma(h)$ —esférico, exponencial o gaussiano— y resolvemos el sistema lineal aumentado $(n+1)\times(n+1)$:
  >    - Las primeras $n$ filas minimizan la varianza de estimación $\text{Var}[C^*(x,y) - C(x,y)]$.
  >    - La última fila impone la restricción de insesgamiento $\sum_{i=1}^n \lambda_i = 1$, introduciendo el **Multiplicador de Lagrange $\mu$**.
  >    - Además obtenemos la **varianza de Kriging** $\sigma^2_K(x,y) = \sum \lambda_i \gamma(h_{i,0}) + \mu$, que cuantifica la incertidumbre espacial en zonas sin estaciones.
  >
  > Finalmente, sobre la superficie escalar $C(x,y)$ calculamos las derivadas parciales $\left(\frac{\partial C}{\partial x}, \frac{\partial C}{\partial y}\right)$ mediante `np.gradient` para obtener el **campo gradiente** $\nabla C(x,y)$ en unidades por kilómetro, y aplicamos un filtro de máximos locales (`maximum_filter`) para detectar automáticamente los focos críticos (`RF-07`)."

---

## Bloque 4 — Diseño y Código Frontend: Mapa 2D y Relieve 3D WebGL (7:45 – 10:30) · **Carlos A.**
- **En pantalla:** Mostrar `frontend/src/components/Map2DView.tsx` y `frontend/src/components/Terrain3DCanvas.tsx`.
- **Guion:**
  > "En el frontend diseñamos una interfaz clara estilo observatorio cartográfico para que los mapas y el modelo 3D sean protagonistas.
  >
  > En `Map2DView.tsx` integramos Leaflet con OpenStreetMap y renderizamos la matriz estimada con interpolación bilineal sobre un `<canvas>` de alta resolución. Sobre ese mismo canvas dibujamos las **curvas de nivel** de isoconcentración, las flechas del **gradiente $\nabla C$**, el **mapa de calor** y los polígonos de estudio. Además, respetamos estrictamente la consideración del `RF-06`: los pines con borde oscuro muestran **mediciones reales** siempre encima (`zIndexOffset: 650`), claramente separadas de la superficie continua estimada.
  >
  > En `Terrain3DCanvas.tsx` usamos **Three.js** para construir una geometría `BufferGeometry` real a partir de la matriz del DEM $z = h(x,y)$. Calculamos normales de vértice para iluminación realista, habilitamos `OrbitControls` para rotar, hacer zoom y desplazar, colocamos cada estación como una baliza 3D en sus coordenadas $(u, v, z)$, y coloreamos los vértices mezclando el relieve con la superficie interpolada de contaminación (`RF-06.8`)."

---

## Bloque 5 — Demostración en Vivo de TODOS los Requerimientos (10:30 – 16:30)

### 5.1 Seguridad RBAC y Administración (`RF-10`) (10:30 – 11:20) · **Carlos M.**
- **En pantalla:** `/login` → entrar como `consulta` (mostrar que NO aparece Administración ni botones de crear), cerrar sesión → entrar como `admin` → abrir `/admin` y mostrar la tabla de usuarios/roles y los **umbrales configurables** (`RF-07.2`, `RF-04.10`).

### 5.2 Geografía, Polígonos e Importación (`RF-01`) (11:20 – 12:15) · **Carlos M.**
- **En pantalla:** Abrir `/geografia`. Registrar un punto con clic en el mapa, subir `sample_data/coordenadas_chiapas.csv` y `sample_data/zona_estudio_tuxtla.geojson`, y mostrar la herramienta **Delimitar polígono**.

### 5.3 Estaciones, Contaminantes e Importación Excel (`RF-03` y `RF-04`) (12:15 – 13:20) · **Carlos A.**
- **En pantalla:**
  - Abrir `/estaciones`: mostrar las 10 estaciones en mapa, activar/desactivar una y abrir el **Historial** de `EST-TGZ-01`.
  - Abrir `/mediciones`: intentar registrar un valor fuera de rango (ej. `9999` en PM2.5) para probar la validación `RF-04.10`, registrar uno válido, editarlo inline (`RF-04.9`) e importar `sample_data/mediciones_ejemplo.xlsx` (`RF-04.8`).

### 5.4 Meteorología y Correlación (`RF-05`) (13:20 – 14:05) · **Carlos A.**
- **En pantalla:** Abrir `/meteorologia`. Explicar la gráfica de dispersión Viento vs PM2.5 (`r = -0.7166`), la rosa de vientos cardinales, cambiar el contaminante a `O₃` para mostrar cómo cambia la correlación con temperatura, y registrar una observación en `km/h` verificando conversión automática a `m/s` y punto cardinal.

### 5.5 Mapas de Contaminación, Zonas Críticas y Terreno 3D (`RF-06`, `RF-07` y `RF-02`) (14:05 – 15:40) · **Carlos M.**
- **En pantalla:**
  - Abrir `/mapa`: cambiar de **Kriging Ordinario** a **IDW**, activar **Varianza Kriging σ²**, **Mapa de calor**, **Curvas de nivel** y **Gradiente ∇C**. Señalar en el panel oscuro el **Multiplicador de Lagrange $\mu$** y la verificación $\sum \lambda_i = 1$. Clic en **Exportar Mapa PDF** y **Exportar PNG**.
  - Abrir `/terreno-3d`: rotar el Valle de Tuxtla en 3D, alternar **Solo relieve** ↔ **Híbrido** ↔ **Contaminación**, encender **Vectores gradiente ∇C** y **Malla topográfica**, e importar en vivo `sample_data/dem_valle_tuxtla.asc` (`RF-02.1`).

### 5.6 Comparación Temporal y Reportes (`RF-08` y `RF-09`) (15:40 – 16:30) · **Carlos A.**
- **En pantalla:**
  - Abrir `/comparacion`: alternar **Día / Semana / Mes / Año**, seleccionar 3 fechas y mostrar la gráfica comparativa y la columna de variación porcentual por estación.
  - Abrir `/reportes`: descargar **Reporte por contaminante PDF**, **Reporte por estación PDF** y **Reporte de zonas críticas PDF**, abriendo uno brevemente para mostrar las tablas y gráficas vectoriales generadas por ReportLab.

---

## Bloque 6 — Verificación con Pruebas Automatizadas y Cierre (16:30 – 17:30) · **Carlos A. y Carlos M.**
- **En pantalla:** Terminal corriendo `python -m pytest -v tests/test_atmos3d_full.py` (6/6 PASSED en ~5 segundos) y `http://127.0.0.1:8000/docs` mostrando todos los endpoints REST.
- **Guion:**
  - **Carlos A.:** "Para asegurar calidad de software, ejecutamos nuestra suite automatizada en `pytest` que valida autenticación RBAC, validación de coordenadas, importación de CSV/Excel/GeoJSON/DEM, exactitud matemática de IDW y Kriging con condición de Lagrange $\sum \lambda_i = 1$, análisis temporal y generación real de archivos PDF. Como ven, todas las pruebas pasan al 100%."
  - **Carlos M.:** "Con esto queda demostrado el diseño, la matemática multivariable y la implementación completa de Atmos3D. En los siguientes videos mostramos paso a paso el despliegue completo de la Base de Datos, el Backend y el Frontend en AWS. Muchas gracias."

---

## Checklist antes de subir el Video Técnico
- [ ] Duración entre **15:00 y 20:00 minutos** exactos.
- [ ] Se mostró código real (`schema.sql`, `math_engine.py`, `Map2DView.tsx`, `Terrain3DCanvas.tsx`).
- [ ] Se explicó la matemática de IDW, Kriging Ordinario, Multiplicador de Lagrange $\mu$ y Gradiente $\nabla C$.
- [ ] Se vieron en vivo `RF-01` hasta `RF-10` y `pytest` en verde.
