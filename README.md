# Atmos3D — Sistema de Monitoreo de Contaminación del Aire y Relieve 3D

[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL%203D-000000?logo=threedotjs&logoColor=white)](https://threejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tests](https://img.shields.io/badge/pytest-6%2F6%20PASSED-22C55E)](backend/tests/test_atmos3d_full.py)

Plataforma web geoespacial full-stack para monitorear, interpolar y analizar la concentración de contaminantes atmosféricos (`PM2.5`, `PM10`, `NO₂`, `SO₂`, `CO`, `O₃`) sobre el relieve tridimensional del terreno (`DEM`) del **Valle de Tuxtla Gutiérrez y Suchiapa, Chiapas**, aplicando métodos numéricos de **Cálculo de Varias Variables**: interpolación espacial **IDW**, **Kriging Ordinario con Multiplicadores de Lagrange ($\mu$)**, campo gradiente vectorial $\nabla C(x, y)$ y correlación meteorológica.

---

## Información Académica

| Campo | Detalle |
| :--- | :--- |
| **Universidad** | Universidad Politécnica de Chiapas (UPChiapas) |
| **Programa Educativo** | Ingeniería en Tecnologías de la Información e Innovación Digital |
| **Asignatura** | Cálculo de Varias Variables — Cuatrimestre 4° · Grupo **C** |
| **Docente** | Prof. Sirgei García Ballinas |
| **Integrantes** | **Carlos de Jesús Martínez Pineda** (`253432`) · **Carlos Adrián Alarcón Valencia** (`253580`) |

---

## Enlaces Oficiales del Proyecto

| Recurso | Enlace |
| :--- | :--- |
| **Despliegue Web en Producción (HTTPS)** | https://cxrlosmpserver.tail499242.ts.net/ |
| **Documentación Interactiva API (Swagger UI)** | https://cxrlosmpserver.tail499242.ts.net/docs |
| **Verificación de Salud del Servicio (`/health`)** | https://cxrlosmpserver.tail499242.ts.net/health |
| **Repositorio Git (GitHub)** | https://github.com/Charcraft/Atmos3D |
| **Carpeta de Videos en Google Drive** | https://drive.google.com/drive/folders/1IiTJhG81QC8C9AkCq6ZxuIesnsUQTCXE |

### Videos en Google Drive
1. [01_Video_Marketing_Atmos3D.mp4](https://drive.google.com/file/d/1utAEch0Xc0_R5ZuKcyDZrp7sZdWkdSar/view) — Video promocional (marketing)
2. [02_Video_Diseno_Codigo_Implementacion_Atmos3D.mp4](https://drive.google.com/file/d/1p_UfH9XpA_e_8c1Gc8dqcQLAkZndX3_z/view) — Diseño, código, matemática multivariable e implementación (`RF-01` a `RF-10`)
3. [03_Despliegue_01_BaseDeDatos_PostgreSQL.mp4](https://drive.google.com/file/d/1HR6j_Moc_xF_k1XIVxroLljFP8XJtQuE/view) — Despliegue de Base de Datos PostgreSQL 16
4. [04_Despliegue_02_Backend_FastAPI.mp4](https://drive.google.com/file/d/1dyjErthbw6Rjg-RS9DIfCyR81yAqO-g_/view) — Despliegue del Backend FastAPI y motor Kriging
5. [05_Despliegue_03_Frontend_Nginx_Verificacion.mp4](https://drive.google.com/file/d/1isrDl7og6D7SoBWeMH40NLnxe4oNoIOS/view) — Despliegue Frontend React + Nginx y verificación punta a punta

---

## Fundamento Matemático (Cálculo de Varias Variables)

El motor científico (`backend/app/services/math_engine.py`) implementa:

1. **Proyección métrica local $(x, y)$ en kilómetros:**
   $$x = (\lambda - \lambda_0) \cdot 111.32 \cos(\phi_0), \qquad y = (\phi - \phi_0) \cdot 110.574$$
2. **Interpolación Espacial IDW (Inverse Distance Weighting):**
   $$\hat{C}(x, y) = \frac{\sum_{i=1}^{n} w_i(x, y)\, C_i}{\sum_{i=1}^{n} w_i(x, y)}, \qquad w_i(x, y) = \frac{1}{d\bigl((x, y), (x_i, y_i)\bigr)^p}$$
3. **Kriging Ordinario con Multiplicadores de Lagrange ($\mu$):**
   Minimiza la varianza de estimación $\operatorname{Var}[C^*(x,y) - C(x,y)]$ sujeta a la condición de insesgamiento $\sum_{i=1}^{n} \lambda_i = 1$ mediante la función lagrangiana $\mathcal{L}(\boldsymbol{\lambda}, \mu) = \operatorname{Var} + 2\mu(\sum \lambda_i - 1)$, generando el sistema lineal aumentado $(n+1)\times(n+1)$:
   $$\begin{bmatrix} \boldsymbol{\Gamma} & \mathbf{1} \\ \mathbf{1}^T & 0 \end{bmatrix} \begin{bmatrix} \boldsymbol{\lambda} \\ \mu \end{bmatrix} = \begin{bmatrix} \boldsymbol{\gamma}_0 \\ 1 \end{bmatrix}, \qquad \sigma_K^2(x, y) = \sum_{i=1}^{n} \lambda_i \gamma(h_{i,0}) + \mu$$
   Soporta semivariogramas teóricos **esférico**, **exponencial** y **gaussiano** ajustados automáticamente a los datos.
4. **Campo Gradiente Espacial y Detección de Focos Críticos:**
   $$\nabla C(x, y) = \left(\frac{\partial C}{\partial x},\; \frac{\partial C}{\partial y}\right), \qquad \|\nabla C\| = \sqrt{\left(\frac{\partial C}{\partial x}\right)^2 + \left(\frac{\partial C}{\partial y}\right)^2}$$
   Combinado con filtro de máximos locales (`scipy.ndimage.maximum_filter`) para detectar puntos críticos y cuantificar cobertura de riesgo.
5. **Superficie Topográfica DEM $z = h(x, y)$ y Pendiente $\|\nabla h(x, y)\|$:**
   Modelado de una malla regular $45 \times 45$ del Valle de Tuxtla Gutiérrez (392.2 a 1,288.0 m.s.n.m.) renderizada en WebGL con Three.js y superposición de contaminantes (`RF-06.8`).
6. **Correlación Meteorológica de Pearson ($r$):**
   Emparejamiento estación-hora entre velocidad del viento, temperatura y contaminantes (por ejemplo, $r = -0.7166$ entre viento y `PM2.5` sobre 440 observaciones emparejadas).

---

## Arquitectura del Sistema

```mermaid
flowchart LR
    U[Navegador Web\nReact 19 + TypeScript\nLeaflet 2D + Three.js 3D] -->|HTTPS / REST + JWT| P[Reverse Proxy / Gateway\nNginx / Tailscale Funnel]
    P -->|SPA Estática| S[Frontend Build\nVite + Tailwind CSS 4]
    P -->|/api/v1/* · /docs · /health| B[Backend FastAPI\nUvicorn + Pydantic v2]
    B --> M[Motor Matemático\nNumPy + SciPy\nIDW · Kriging · ∇C · DEM]
    B --> R[Servicios\nImportación CSV/XLSX/GeoJSON/ASC\nReportes PDF ReportLab]
    B -->|SQLAlchemy 2.0 ORM| D[(PostgreSQL 16 / SQLite\n8 Tablas Normalizadas)]
```

---

## Cuentas Precargadas por Rol (RBAC — `RF-10`)

| Rol | Usuario | Contraseña | Permisos principales |
| :--- | :--- | :--- | :--- |
| **Administrador** | `admin` | `Admin2026!` | Gestión de usuarios, roles, estaciones, umbrales y control total |
| **Analista ambiental** | `analista` | `Analista2026!` | Mapas IDW/Kriging, terreno 3D, comparación temporal, umbrales y reportes |
| **Técnico ambiental** | `tecnico` | `Tecnico2026!` | Registro/edición/importación de contaminantes, clima, geografía y DEM |
| **Usuario de consulta** | `consulta` | `Consulta2026!` | Visualización de mapas, terreno 3D, indicadores y descarga de reportes |

---

## Capturas de la Plataforma

| Mapa Kriging, Curvas de Nivel y Gradiente $\nabla C$ | Modelo 3D del Terreno (DEM + Contaminación WebGL) |
| :---: | :---: |
| ![Mapa Kriging](docs/evidencias/03_mapa_kriging.png) | ![Terreno 3D](docs/evidencias/04_terreno_3d.png) |

| Comparación Temporal Multifecha (`RF-08`) | Meteorología y Correlación de Pearson (`RF-05`) |
| :---: | :---: |
| ![Comparación Temporal](docs/evidencias/05_comparacion.png) | ![Meteorología](docs/evidencias/06_meteorologia.png) |

---

## Ejecución y Despliegue

### Opción 1 — Docker Compose (Producción con PostgreSQL 16 + FastAPI + Nginx)
```bash
docker compose up -d --build
# Frontend + API proxy: http://localhost:8088
# Swagger UI:           http://localhost:8088/docs
```

### Opción 2 — Desarrollo Local (Windows)
```powershell
.\start_local.ps1
```

### Despliegue en AWS (RDS + EC2 + Nginx / S3)
Consulta la guía detallada en [`deploy/GUIA_DESPLIEGUE_AWS.md`](deploy/GUIA_DESPLIEGUE_AWS.md) y los scripts automatizados en [`deploy/`](deploy/).

---

## Pruebas Automatizadas (`pytest`)

```bash
cd backend
python -m pytest -v tests/test_atmos3d_full.py
```

Cobertura validada (**6/6 pruebas aprobadas**):
- `test_health_and_auth_rbac_rf10` — Salud del servicio, JWT y control de acceso por 4 roles (`RF-10`)
- `test_geography_and_imports_rf01` — Coordenadas, validación `[-90,90]`/`[-180,180]`, CSV y GeoJSON (`RF-01`)
- `test_dem_3d_rf02` — Malla DEM $45\times 45$, métricas topográficas e importación ESRI `.asc` (`RF-02`)
- `test_stations_measurements_and_meteorology_rf03_rf04_rf05` — Estaciones, validación de rangos, importación Excel y conversión `km/h → m/s` (`RF-03`, `RF-04`, `RF-05`)
- `test_math_idw_kriging_and_critical_zones_rf06_rf07` — Exactitud IDW y Kriging Ordinario con $\sum \lambda_i = 1$, Multiplicador $\mu$, gradiente $\nabla C$ y zonas críticas (`RF-06`, `RF-07`)
- `test_temporal_and_reports_rf08_rf09` — Series temporales, comparación multifecha y generación de reportes PDF/CSV (`RF-08`, `RF-09`)

---

## Estructura del Repositorio

```text
Atmos3D/
├── backend/                  # API REST FastAPI, ORM SQLAlchemy, motor IDW/Kriging y pytest
│   ├── app/
│   │   ├── core/             # Configuración, JWT, bcrypt y control de roles RBAC
│   │   ├── db/               # Modelos SQLAlchemy y siembra de datos realistas (Tuxtla/Suchiapa)
│   │   ├── routers/          # 11 routers REST (RF-01 a RF-10)
│   │   ├── schemas/          # Esquemas Pydantic v2 con validación estricta
│   │   └── services/         # math_engine.py, import_service.py, report_service.py
│   └── tests/                # Suite integral pytest (test_atmos3d_full.py)
├── frontend/                 # React 19 + TypeScript + Tailwind CSS + Leaflet + Three.js + Recharts
├── database/schema.sql       # Esquema relacional PostgreSQL 16 (8 tablas + índices + CHECKs)
├── deploy/                   # Scripts systemd, Nginx, S3 y guía de despliegue AWS
├── docs/                     # Matriz de cumplimiento RF-01..RF-10, guiones y evidencias PNG
├── sample_data/              # CSV, XLSX, GeoJSON y DEM .asc listos para pruebas en vivo
├── docker-compose.yml        # Orquestación PostgreSQL 16 + FastAPI + Nginx
└── start_local.ps1           # Arranque local en desarrollo (Windows)
```
