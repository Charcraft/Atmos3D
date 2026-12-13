# Guía Paso a Paso de Despliegue en AWS — Atmos3D

Esta guía está diseñada para que puedas **desplegar Atmos3D en AWS** (compatible con **AWS Academy Learner Lab** y cuentas AWS estándar) y **grabar los videos detallados de despliegue** que pide el profesor (mostrando BD, Backend y Frontend con cámara minimizada y narración paso a paso).

---

## Arquitectura recomendada en AWS (3 capas)

1. **Base de Datos (BD):** **Amazon RDS (PostgreSQL 16)** — o PostgreSQL 16 en EC2 si usas una sola instancia.
2. **Backend (API + Motor Matemático IDW/Kriging):** **Amazon EC2 (Ubuntu 24.04 LTS)** con Python FastAPI + Uvicorn + Systemd + Nginx.
3. **Frontend (Interfaz React + Leaflet + Three.js):** **Amazon S3 (Static Website Hosting)** — o servido por Nginx en el mismo EC2 (recomendado para evitar problemas de HTTPS/Mixed Content).

---

## PARTE 1: Despliegue de Base de Datos (PostgreSQL en AWS RDS)

### 1.1 Crear la instancia en AWS RDS
1. Inicia sesión en **AWS Management Console** (o **AWS Academy → Launch AWS**).
2. Busca el servicio **RDS** → **Databases** → **Create database**.
3. Configuración:
   - **Creation method:** Standard create.
   - **Engine type:** PostgreSQL (versión 16.x).
   - **Templates:** **Free tier** (o Dev/Test en Learner Lab).
   - **DB instance identifier:** `atmos3d-db`.
   - **Master username:** `atmos_admin`.
   - **Master password:** `Atmos3D_AWS_2026!` (guárdala).
   - **Instance class:** `db.t3.micro` (o `db.t4g.micro`).
   - **Connectivity:**
     - **Public access:** `Yes` (para poder inspeccionar desde DBeaver/psql si lo deseas) o `No` si solo entra desde EC2 en la misma VPC.
     - **VPC Security Group:** crea uno llamado `atmos3d-rds-sg`.
   - **Additional configuration → Initial database name:** `atmos3d`.
4. Haz clic en **Create database** y espera 3–5 minutos hasta que el estado cambie a **Available**.
5. Copia el **Endpoint** (ejemplo: `atmos3d-db.c123abc.us-east-1.rds.amazonaws.com`).

### 1.2 Configurar Security Group de RDS
1. Entra a **EC2 → Security Groups → `atmos3d-rds-sg` → Edit inbound rules**.
2. Agrega regla:
   - **Type:** PostgreSQL (`TCP`, puerto `5432`).
   - **Source:** Security Group de tu instancia EC2 (`atmos3d-ec2-sg`) — o `0.0.0.0/0` solo durante la demostración académica.

### 1.3 Ejecutar el esquema SQL (`database/schema.sql`) y comprobar tablas
Desde tu EC2 (o terminal con `psql`):
```bash
export RDS_HOST="atmos3d-db.xxxxxx.us-east-1.rds.amazonaws.com"
PGPASSWORD="Atmos3D_AWS_2026!" psql -h "$RDS_HOST" -U atmos_admin -d atmos3d -f ~/Atmos3D/database/schema.sql
PGPASSWORD="Atmos3D_AWS_2026!" psql -h "$RDS_HOST" -U atmos_admin -d atmos3d -c "\dt"
```
Deben aparecer las 8 tablas: `users`, `study_zones`, `geo_points`, `dem_models`, `stations`, `pollutant_thresholds`, `measurements`, `meteorology_records`.

---

## PARTE 2: Despliegue del Backend (FastAPI en AWS EC2)

### 2.1 Crear la instancia EC2
1. En AWS Console busca **EC2 → Instances → Launch instances**.
2. Configuración:
   - **Name:** `atmos3d-server`.
   - **AMI:** **Ubuntu Server 24.04 LTS** (64-bit x86).
   - **Instance type:** `t3.small` (o `t2.micro` / `t3.medium` si vas a compilar React ahí mismo).
   - **Key pair:** crea o selecciona tu llave `.pem` (en Learner Lab usa `vockey`).
   - **Network settings → Security Group (`atmos3d-ec2-sg`):**
     - `SSH (22)` desde tu IP / `0.0.0.0/0`.
     - `HTTP (80)` desde `0.0.0.0/0`.
     - `Custom TCP (8000)` desde `0.0.0.0/0` (opcional para probar Swagger directo).
   - **Storage:** 20 GB gp3.
3. Haz clic en **Launch instance** y copia la **Public IPv4 address** (ej. `54.123.45.67`).

### 2.2 Subir el proyecto a EC2 (por Git o SCP)
**Opción A — Git (recomendada):**
```bash
ssh -i vockey.pem ubuntu@54.123.45.67
git clone https://github.com/TU_USUARIO/Atmos3D.git ~/Atmos3D
```
**Opción B — SCP directo desde PowerShell en Windows:**
```powershell
scp -i vockey.pem -r C:\Users\marti\OneDrive\Desktop\CXRLOSMP\Proyectos\Calculo\Atmos3D ubuntu@54.123.45.67:~/Atmos3D
```

### 2.3 Instalar y arrancar el Backend con RDS
```bash
cd ~/Atmos3D
bash deploy/setup_ec2_backend.sh "postgresql+psycopg2://atmos_admin:Atmos3D_AWS_2026!@$RDS_HOST:5432/atmos3d"
```
> Al arrancar por primera vez (`AUTO_SEED=true`), FastAPI poblará automáticamente los 4 usuarios de rol, el DEM 45×45, las 10 estaciones de Tuxtla Gutiérrez, los 6 umbrales y más de 2,600 mediciones históricas + meteorología en tu RDS PostgreSQL.

### 2.4 Verificar el Backend en vivo
```bash
sudo systemctl status atmos3d-api
curl http://127.0.0.1:8000/health
```
También abre en navegador: `http://<IP-PUBLICA-EC2>/docs` (Swagger UI interactivo).

---

## PARTE 3: Despliegue del Frontend (React + Leaflet + Three.js)

### Opción A — Servido por Nginx en el mismo EC2 (la más limpia y sin CORS)
```bash
cd ~/Atmos3D/frontend
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
npm ci
VITE_API_URL=/api/v1 npm run build

sudo mkdir -p /var/www/atmos3d
sudo cp -r dist/* /var/www/atmos3d/
sudo cp ~/Atmos3D/deploy/nginx-ec2.conf /etc/nginx/sites-available/atmos3d
sudo ln -sf /etc/nginx/sites-available/atmos3d /etc/nginx/sites-enabled/atmos3d
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
```
Abre **`http://<IP-PUBLICA-EC2>/`** en tu navegador. ¡Listo!

### Opción B — Frontend en Amazon S3 Static Website Hosting
1. En AWS Console ve a **S3 → Create bucket** (ej. `atmos3d-web-upchiapas-2026`).
2. Desactiva **Block all public access** (confirma el checkbox).
3. En **Properties → Static website hosting**, habilítalo con `Index document: index.html` y `Error document: index.html`.
4. En **Permissions → Bucket policy**, pega:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadGetObject",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::atmos3d-web-upchiapas-2026/*"
    }
  ]
}
```
5. Compila localmente apuntando a la IP pública de tu EC2 y sube `dist/`:
```bash
cd frontend
VITE_API_URL="http://54.123.45.67/api/v1" npm run build
# Sube todos los archivos dentro de frontend/dist/ al bucket S3 (desde consola o AWS CLI)
```

---

## Alternativa ultra-rápida (Todo en 1 EC2 con 1 solo comando)
Si tu laboratorio de AWS Academy no permite crear RDS o quieres desplegar PostgreSQL + Backend + Frontend en 3 minutos sobre un solo EC2 Ubuntu:
```bash
cd ~/Atmos3D
bash deploy/setup_ec2_all_in_one.sh "Atmos3D_AWS_2026!"
```
Esto configura PostgreSQL local, aplica `database/schema.sql`, activa `atmos3d-api` en systemd, compila React y levanta Nginx en el puerto 80.
