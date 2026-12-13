#!/usr/bin/env bash
# Compila y despliega el Frontend React en AWS S3 (Static Website Hosting)
# Uso: bash deploy/deploy_frontend_s3.sh <NOMBRE_BUCKET_S3> <URL_PUBLICA_API>
# Ejemplo: bash deploy/deploy_frontend_s3.sh atmos3d-web-upchiapas http://54.123.45.67/api/v1
set -euo pipefail

BUCKET="${1:-}"
API_URL="${2:-}"
if [ -z "$BUCKET" ] || [ -z "$API_URL" ]; then
  echo "Uso: bash deploy/deploy_frontend_s3.sh <BUCKET_S3> <URL_API>"
  exit 1
fi

cd "$(dirname "$0")/../frontend"
npm ci
VITE_API_URL="$API_URL" npm run build

aws s3 sync dist/ "s3://$BUCKET" --delete
aws s3 website "s3://$BUCKET" --index-document index.html --error-document index.html
echo "Frontend desplegado en: http://$BUCKET.s3-website-us-east-1.amazonaws.com"
