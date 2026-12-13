#!/usr/bin/env bash
# Despliegue COMPLETO Todo-en-Uno en AWS EC2 Ubuntu (PostgreSQL + FastAPI + React + Nginx)
# Ideal para AWS Academy Learner Lab con 1 sola instancia EC2 t3.small / t2.medium
set -euo pipefail

APP_DIR="$HOME/Atmos3D"
PG_PASS="${1:-Atmos3D_AWS_2026!}"

echo "=== [1/4] Instalando PostgreSQL, Python, Node 22 y Nginx ==="
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib python3-venv python3-pip libpq-dev gcc nginx curl
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "=== [2/4] Configurando Base de Datos PostgreSQL ==="
sudo systemctl enable --now postgresql
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='atmos_admin'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE USER atmos_admin WITH PASSWORD '$PG_PASS';"
sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='atmos3d'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE DATABASE atmos3d OWNER atmos_admin;"
PGPASSWORD="$PG_PASS" psql -h 127.0.0.1 -U atmos_admin -d atmos3d -f "$APP_DIR/database/schema.sql"

echo "=== [3/4] Configurando Backend FastAPI ==="
cd "$APP_DIR/backend"
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

cat > "$APP_DIR/backend/.env" <<EOF
DATABASE_URL=postgresql+psycopg2://atmos_admin:$PG_PASS@127.0.0.1:5432/atmos3d
SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')
AUTO_SEED=true
CORS_ORIGINS=*
EOF

sudo cp "$APP_DIR/deploy/atmos3d-api.service" /etc/systemd/system/atmos3d-api.service
sudo sed -i "s|/home/ubuntu|$HOME|g; s|User=ubuntu|User=$USER|g" /etc/systemd/system/atmos3d-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now atmos3d-api

echo "=== [4/4] Compilando Frontend React y configurando Nginx ==="
cd "$APP_DIR/frontend"
npm ci
VITE_API_URL=/api/v1 npm run build
sudo mkdir -p /var/www/atmos3d
sudo rm -rf /var/www/atmos3d/*
sudo cp -r dist/* /var/www/atmos3d/

sudo cp "$APP_DIR/deploy/nginx-ec2.conf" /etc/nginx/sites-available/atmos3d
sudo ln -sf /etc/nginx/sites-available/atmos3d /etc/nginx/sites-enabled/atmos3d
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

sleep 3
curl -fsS http://127.0.0.1/health
echo ""
echo "==========================================================="
echo "Atmos3D desplegado al 100% en AWS EC2!"
echo "Abre http://<IP-PUBLICA-DE-TU-EC2>/ en tu navegador."
echo "Documentación Swagger: http://<IP-PUBLICA-DE-TU-EC2>/docs"
echo "==========================================================="
