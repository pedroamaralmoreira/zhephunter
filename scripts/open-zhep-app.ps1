#Requires -Version 5.1
<#
  Abre o ZHEP Hunter + Escritório Pixel Art como janela de aplicativo desktop nativa no Windows
  (sem barra de abas/endereço, sem precisar instalar Electron pesado no disco C:).
#>
param(
  [switch]$OfficeOnly
)

$ErrorActionPreference = 'Stop'
$repoDir = Split-Path -Parent $PSScriptRoot
$port = 5050
$targetUrl = if ($OfficeOnly) { "http://localhost:$port/#office" } else { "http://localhost:$port/" }

if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
}

# Verifica se o servidor já está rodando; se não estiver, inicia em segundo plano
$running = $false
try {
  $resp = Invoke-WebRequest -Uri "http://localhost:$port/api/health" -TimeoutSec 2 -UseBasicParsing
  if ($resp.StatusCode -eq 200) { $running = $true }
} catch {
  $running = $false
}

if (-not $running) {
  Start-Process -FilePath 'node' -ArgumentList '--env-file-if-exists=.env', 'server.mjs' -WorkingDirectory $repoDir -WindowStyle Hidden
  Start-Sleep -Seconds 1
}

# Abre em modo App Desktop nativo (Edge ou Chrome)
$candidates = @(
  "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($browser) {
  Start-Process -FilePath $browser -ArgumentList "--app=$targetUrl", '--window-size=1320,860'
} else {
  Start-Process $targetUrl
}
