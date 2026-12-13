# Guion — Videos Detallados de Despliegue en AWS (BD, Backend y Frontend)

## Reglas obligatorias del profesor (del anuncio del 25 de noviembre)
- **Sin límite de tiempo:** pueden ser varios videos (lo ideal son **3 videos separados**, uno por cada capa: **Base de Datos**, **Backend** y **Frontend**).
- **Cámara minimizada obligatoria:** en TODOS los videos debe verse **su rostro en cámara minimizada (PiP en esquina con OBS Studio)** mientras comparten pantalla y **explican con voz paso a paso** lo que están haciendo.
- **Participación de todos los integrantes:** cada integrante debe mostrar y narrar alguna parte de la implementación/despliegue (**BD**, **Backend** o **Frontend**).
- **Entrega:** subir todos los videos (Marketing + Técnico + los de Despliegue) a una **carpeta compartida de Google Drive** con permiso *"Cualquier persona con el enlace puede ver"* y pegar el enlace en Classroom (`2026.C4.proyecto`).

> ⚠️ **Nota importante sobre "3 Integrantes":** El anuncio del profesor dice `3 Integrantes`. Si finalmente solo son **2** (Carlos de Jesús Martínez Pineda y Carlos Alarcón Valencia), **confirma con el profe** que pueden entregar en equipo de 2; aquí abajo te dejo el reparto para 2 personas (Carlos M. hace **BD + Backend** y Carlos A. hace **Frontend + Prueba Final**, o viceversa). Si agregan un 3er compañero, simplemente le asignan el **Video 1 (BD)** o el **Video 3 (Frontend)** y ya tiene su guion listo palabra por palabra.

---

## Configuración rápida de OBS Studio (para cumplir cámara minimizada)
1. En OBS agrega dos fuentes: **Captura de pantalla** (fondo completo 1080p) y **Dispositivo de captura de video** (webcam) colocada en la esquina inferior derecha (tamaño ~22% del ancho).
2. Verifica que tu micrófono se escuche fuerte y claro antes de grabar.

---

## VIDEO DESPLIEGUE 1 — Base de Datos (PostgreSQL en AWS RDS / EC2)
**Responsable sugerido:** **Carlos de Jesús Martínez Pineda** *(o Integrante 3 si suman uno)*  
**Guía técnica de apoyo:** `deploy/GUIA_DESPLIEGUE_AWS.md` (Parte 1)

### Pasos en pantalla y guion narrado
1. **Saludo y contexto (en AWS Console):**
   > "Hola, soy Carlos de Jesús Martínez Pineda. En este video voy a mostrar paso a paso cómo desplegamos la **Base de Datos PostgreSQL** de nuestro proyecto Atmos3D en AWS."
2. **Creación de la base de datos (RDS → Create database):**
   - Muestra el servicio **RDS**, selecciona **PostgreSQL 16**, plantilla Free Tier / Dev-Test, identificador `atmos3d-db`, usuario `atmos_admin`, contraseña, nombre inicial `atmos3d`, clase `db.t3.micro` y Security Group `atmos3d-rds-sg`.
   > "Elegimos PostgreSQL porque soporta nativamente columnas `JSONB` para los polígonos GeoJSON y las matrices DEM, además de restricciones `CHECK` estrictas para validar latitud, longitud y rangos de contaminantes."
3. **Configuración de red y Security Group:**
   - Abre `atmos3d-rds-sg → Inbound rules` y muestra la regla `PostgreSQL TCP 5432` autorizada desde la instancia EC2.
   > "Aquí configuramos el Security Group abriendo el puerto 5432 únicamente para que nuestro servidor Backend en EC2 pueda comunicarse de forma segura con la base de datos."
4. **Copia del Endpoint y ejecución de `database/schema.sql`:**
   - Copia el **Endpoint** de RDS, abre la terminal SSH en EC2 y ejecuta:
     ```bash
     PGPASSWORD="Atmos3D_AWS_2026!" psql -h <ENDPOINT_RDS> -U atmos_admin -d atmos3d -f ~/Atmos3D/database/schema.sql
     PGPASSWORD="Atmos3D_AWS_2026!" psql -h <ENDPOINT_RDS> -U atmos_admin -d atmos3d -c "\dt"
     ```
   > "Como podemos ver en la terminal, al ejecutar `schema.sql` y listar las tablas con `\dt`, se crearon correctamente nuestras 8 tablas: `users`, `study_zones`, `geo_points`, `dem_models`, `stations`, `pollutant_thresholds`, `measurements` y `meteorology_records`, junto con sus índices. Con esto queda lista la capa de base de datos en AWS."

*(Si usan la opción Todo-en-Uno en EC2 porque Learner Lab no les deje RDS, muestra en la terminal la instalación de `postgresql`, la creación del usuario `atmos_admin` y base `atmos3d`, la ejecución de `schema.sql` y el comando `\dt` + `SELECT COUNT(*) FROM measurements;` exactamente igual).*

---

## VIDEO DESPLIEGUE 2 — Backend (FastAPI + Motor Matemático en AWS EC2)
**Responsable sugerido:** **Carlos de Jesús Martínez Pineda**  
**Guía técnica de apoyo:** `deploy/GUIA_DESPLIEGUE_AWS.md` (Parte 2)

### Pasos en pantalla y guion narrado
1. **Saludo y creación de instancia EC2:**
   > "Continuando con el despliegue de Atmos3D, ahora voy a mostrar cómo levantamos el **Backend de FastAPI** y el motor matemático de interpolación IDW y Kriging en **Amazon EC2**."
   - En AWS Console → **EC2 → Launch Instance**: muestra nombre `atmos3d-server`, **Ubuntu 24.04 LTS**, tipo `t3.small`, par de llaves `.pem`, y las reglas de entrada del Security Group (`SSH 22`, `HTTP 80`, `TCP 8000`).
2. **Conexión SSH y transferencia del código:**
   - Muestra el comando `ssh -i vockey.pem ubuntu@<IP_PUBLICA>` y cómo clonaron el repositorio (o subieron con `scp`) en `~/Atmos3D`.
3. **Entorno virtual, dependencias y `.env`:**
   - Muestra `deploy/setup_ec2_backend.sh` y ejecútalo en vivo (o ejecuta los comandos paso a paso):
     ```bash
     cd ~/Atmos3D
     bash deploy/setup_ec2_backend.sh "postgresql+psycopg2://atmos_admin:Atmos3D_AWS_2026!@<ENDPOINT_RDS>:5432/atmos3d"
     ```
   > "Aquí creamos el entorno virtual de Python, instalamos FastAPI, Uvicorn, SQLAlchemy, NumPy, SciPy, Pandas y ReportLab, y generamos el archivo `.env` conectando `DATABASE_URL` hacia nuestra base PostgreSQL. También registramos el servicio `atmos3d-api.service` en `systemd` para que el backend se mantenga activo automáticamente aunque se reinicie el servidor."
4. **Verificación del servicio y Swagger en vivo:**
   - Ejecuta `sudo systemctl status atmos3d-api` y `curl http://127.0.0.1:8000/health`.
   - Abre en el navegador `http://<IP_PUBLICA>/docs` y prueba `GET /health` y `POST /api/v1/auth/login`.
   > "Podemos comprobar que `health` responde con `status: ok` y `database_dialect: postgresql`, y en `/docs` tenemos todos los endpoints documentados y conectados a la base de datos en la nube."

---

## VIDEO DESPLIEGUE 3 — Frontend (React + Leaflet + Three.js en AWS Nginx / S3) y Prueba Integrada
**Responsable sugerido:** **Carlos Alarcón Valencia**  
**Guía técnica de apoyo:** `deploy/GUIA_DESPLIEGUE_AWS.md` (Parte 3)

### Pasos en pantalla y guion narrado
1. **Saludo y propósito:**
   > "Hola, soy **Carlos Alarcón Valencia**. En esta parte del despliegue voy a compilar y publicar el **Frontend de Atmos3D** (construido con React, TypeScript, Leaflet y Three.js), conectarlo con el Backend en EC2 y verificar el sistema completo desde internet."
2. **Compilación de producción (`npm run build`):**
   - Muestra la terminal en `~/Atmos3D/frontend` (o en local si usan S3) ejecutando:
     ```bash
     npm ci
     VITE_API_URL=/api/v1 npm run build
     ```
   > "Con `npm run build`, TypeScript valida todo el código y Vite empaqueta los archivos estáticos optimizados dentro de la carpeta `dist/`."
3. **Publicación en Nginx (EC2) o Amazon S3:**
   - **Si despliegan con Nginx en EC2:** muestra la copia a `/var/www/atmos3d`, enseña el archivo `deploy/nginx-ec2.conf` explicando cómo Nginx sirve la SPA de React en `/` y hace proxy inverso de `/api/` hacia FastAPI en `127.0.0.1:8000`, y corre `sudo nginx -t && sudo systemctl restart nginx`.
   - **Si despliegan en AWS S3:** muestra en consola AWS la creación del bucket S3, activación de *Static website hosting*, la *Bucket Policy* pública, y la subida de `frontend/dist/`.
4. **Verificación de punta a punta desde el navegador público:**
   - Abre la **IP pública de EC2** (o URL del bucket S3) en el navegador (mostrando claramente la URL pública en la barra de direcciones!).
   - Inicia sesión como `admin`, entra a **Mapas y zonas críticas** (`/mapa`), genera un mapa con **Kriging Ordinario**, cambia a **Modelo 3D del terreno** (`/terreno-3d`), rota el relieve 3D y descarga un reporte PDF para demostrar que **Frontend + Backend + PostgreSQL en AWS** están trabajando juntos en tiempo real.
   > "Como pueden ver en la barra de direcciones pública de AWS, nuestra plataforma Atmos3D responde en tiempo real: autenticación JWT, interpolación espacial Kriging con Multiplicadores de Lagrange, renderizado 3D del terreno y descarga de reportes PDF, todo funcionando en la nube. Con esto concluimos los videos de despliegue. Gracias."

---

## Estructura recomendada de tu carpeta de Google Drive para entregar en Classroom
Crea una carpeta llamada `2026_C4_Proyecto_Atmos3D_Martinez_Alarcon` con permiso **"Cualquier persona con el enlace (Lector)"** y sube:
1. `01_Video_Marketing_Atmos3D.mp4` *(3 a 5 min)*
2. `02_Video_Diseno_Codigo_Implementacion_Atmos3D.mp4` *(15 a 20 min)*
3. `03_Despliegue_AWS_01_BaseDeDatos.mp4` *(con rostro minimizado y voz)*
4. `04_Despliegue_AWS_02_Backend.mp4` *(con rostro minimizado y voz)*
5. `05_Despliegue_AWS_03_Frontend_y_Pruebas.mp4` *(con rostro minimizado y voz)*
6. *(Opcional extra que suma puntos)* `Atmos3D_Codigo_y_Matriz_RF/` (enlace a GitHub + `MATRIZ_CUMPLIMIENTO_RF.md`).
