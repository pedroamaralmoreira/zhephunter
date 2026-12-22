#Requires -Version 5.1
<#
  Abre o ZHEP Hunter (:5050), Paperclip (:3100) e Cubicle Pixel Office (:3200)
  em janelas dedicadas de aplicativo desktop no Windows (sem instalar Electron no C:).
#>
param(
  [switch]$CubicleOnly,
  [switch]$OfficeOnly
)

$ErrorActionPreference = 'Stop'
$repoDir = Split-Path -Parent $PSScriptRoot
$port = 5050

if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
}

# 1. Paperclip (se instalado)
if (Get-Command paperclipai -ErrorAction SilentlyContinue) {
  $paperclipUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/health' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $paperclipUp = $true } } catch {}
  if (-not $paperclipUp) {
    Start-Process -FilePath 'paperclipai' -ArgumentList 'run' -WindowStyle Hidden
  }
}

# 2. Cubicle — Escritório Pixel Art real conectado a Paperclip + Codex (:3200)
if (Get-Command cubicle -ErrorAction SilentlyContinue) {
  $cubicleUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3200/' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $cubicleUp = $true } } catch {}
  if (-not $cubicleUp) {
    Start-Process -FilePath 'cubicle' -ArgumentList '--port', '3200', '--source', 'paperclip,codex', '--paperclip', 'http://127.0.0.1:3100' -WindowStyle Hidden
  }
}

# 3. ZHEP Hunter (:5050)
$hunterUp = $false
try { $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $hunterUp = $true } } catch {}
if (-not $hunterUp) {
  Start-Process -FilePath 'node' -ArgumentList '--env-file-if-exists=.env', 'server.mjs' -WorkingDirectory $repoDir -WindowStyle Hidden
}

Start-Sleep -Seconds 1

$targetUrl = if ($CubicleOnly) {
  'http://127.0.0.1:3200/'
} elseif ($OfficeOnly) {
  "http://127.0.0.1:$port/#office"
} else {
  "http://127.0.0.1:$port/"
}

$candidates = @(
  "$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
)
$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($browser) {
  Start-Process -FilePath $browser -ArgumentList "--app=$targetUrl", '--window-size=1360,880'
} else {
  Start-Process $targetUrl
}
