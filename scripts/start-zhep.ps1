#Requires -Version 5.1
<#
  Sobe ZHEP Hunter (:5050), ZHEP Office (/office) e Paperclip (:3100, se instalado).
#>
$ErrorActionPreference = 'Stop'
$repoDir = Split-Path -Parent $PSScriptRoot

if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
}

if (Get-Command paperclipai -ErrorAction SilentlyContinue) {
  Write-Host '==> Iniciando Paperclip em segundo plano (http://localhost:3100)...' -ForegroundColor Cyan
  Start-Process -FilePath 'paperclipai' -ArgumentList 'run' -WindowStyle Minimized
} else {
  Write-Host '==> Paperclip não instalado ainda; ZHEP Office operará em modo híbrido local.' -ForegroundColor Yellow
}

Write-Host '==> Iniciando ZHEP Hunter em http://localhost:5050 (Office em /office)...' -ForegroundColor Green
Set-Location $repoDir
npm start
