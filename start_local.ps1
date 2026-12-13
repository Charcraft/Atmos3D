# Lanza Atmos3D localmente (Backend FastAPI en :8000 + Frontend Vite en :5173)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Iniciando Atmos3D Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
Start-Sleep -Seconds 2
Write-Host "Iniciando Atmos3D Frontend (http://127.0.0.1:5173)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev -- --host 127.0.0.1 --port 5173"
Start-Sleep -Seconds 3
Start-Process "http://127.0.0.1:5173"
