#!/usr/bin/env bash
# Despliegue automatizado de Backend Atmos3D (FastAPI) en AWS EC2 Ubuntu 22.04/24.04
# Uso: bash deploy/setup_ec2_backend.sh "postgresql+psycopg2://atmos_admin:PASS@RDS_ENDPOINT:5432/atmos3d"
set -euo pipefail

DB_URL="${1:-}"
if [ -z "$DB_URL" ]; then
  echo "Uso: bash deploy/setup_ec2_backend.sh <DATABASE_URL>"
  exit 1
fi

APP_DIR="$HOME/Atmos3D"
sudo apt-get update
sudo apt-get install -y python3-venv python3-pip libpq-dev gcc nginx postgresql-client

cd "$APP_DIR/backend"
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

cat > "$APP_DIR/backend/.env" <<EOF
DATABASE_URL=$DB_URL
SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')
AUTO_SEED=true
CORS_ORIGINS=*
EOF

# Verificar esquema SQL y conexión a PostgreSQL
psql "${DB_URL/postgresql+psycopg2/postgresql}" -f "$APP_DIR/database/schema.sql" || true

# Registrar servicio systemd
sudo cp "$APP_DIR/deploy/atmos3d-api.service" /etc/systemd/system/atmos3d-api.service
sudo sed -i "s|/home/ubuntu|$HOME|g; s|User=ubuntu|User=$USER|g" /etc/systemd/system/atmos3d-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now atmos3d-api
sleep 3
curl -fsS http://127.0.0.1:8000/health
echo ""
echo "Backend Atmos3D desplegado y saludable en puerto 8000."
