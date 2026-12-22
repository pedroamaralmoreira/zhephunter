#Requires -Version 5.1
<#
  Abre o ZHEP Studio (:5050), Paperclip (:3100) e Cubicle (:3200) em janela desktop nativa.
  Inclui AUTO-UPDATE automático silencioso ao abrir (puxa novidades de origin/main automaticamente).
#>
param(
  [switch]$CubicleOnly,
  [switch]$OfficeOnly,
  [switch]$SkipUpdate
)

$ErrorActionPreference = 'Continue'
$repoDir = Split-Path -Parent $PSScriptRoot
$port = 5050

# Garante variáveis no disco E: na sessão atual
$env:PAPERCLIP_HOME    = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME        = 'E:\dev\zhep\.codex'
$env:npm_config_prefix = 'E:\dev\zhep\.tools\npm-global'
$env:npm_config_cache  = 'E:\dev\zhep\.tools\npm-cache'
$env:Path              = "E:\dev\zhep\.tools\npm-global;E:\Git\cmd;$env:Path"

if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
}

# 0. AUTO-UPDATE silencioso pelo GitHub (preserva .env e data/)
$updated = $false
if (-not $SkipUpdate -and (Test-Path (Join-Path $repoDir '.git'))) {
  $gitExe = if (Test-Path 'E:\Git\cmd\git.exe') { 'E:\Git\cmd\git.exe' } else { (Get-Command git -ErrorAction SilentlyContinue).Source }
  if ($gitExe) {
    try {
      & $gitExe -C $repoDir fetch origin main --quiet 2>$null
      $localSha  = (& $gitExe -C $repoDir rev-parse HEAD 2>$null).Trim()
      $remoteSha = (& $gitExe -C $repoDir rev-parse origin/main 2>$null).Trim()
      if ($localSha -and $remoteSha -and ($localSha -ne $remoteSha)) {
        & $gitExe -C $repoDir pull --ff-only origin main --quiet 2>$null
        if ($LASTEXITCODE -eq 0) { $updated = $true }
      }
    } catch {}
  }
}

# Se houve atualização, reinicia o server.mjs para carregar o código novo imediatamente
if ($updated) {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like '*server.mjs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 400
}

# 1. Paperclip (:3100) se instalado e já inicializado
if ((Get-Command paperclipai -ErrorAction SilentlyContinue) -and (Test-Path "$env:PAPERCLIP_HOME\instances")) {
  $paperclipUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/health' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $paperclipUp = $true } } catch {}
  if (-not $paperclipUp) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'paperclipai run' -WindowStyle Hidden
  }
}

# 2. Cubicle Pixel Office (:3200) conectado a Paperclip + Codex
if (Get-Command cubicle -ErrorAction SilentlyContinue) {
  $cubicleUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3200/' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $cubicleUp = $true } } catch {}
  if (-not $cubicleUp) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'cubicle --port 3200 --source paperclip,codex --paperclip http://127.0.0.1:3100' -WindowStyle Hidden
  }
}

# 3. ZHEP Studio (:5050)
$hunterUp = $false
try { $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $hunterUp = $true } } catch {}
if (-not $hunterUp) {
  Start-Process -FilePath 'node' -ArgumentList '--env-file-if-exists=.env', 'server.mjs' -WorkingDirectory $repoDir -WindowStyle Hidden
  Start-Sleep -Seconds 1
}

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
  Start-Process -FilePath $browser -ArgumentList "--app=$targetUrl", '--window-size=1400,880'
} else {
  Start-Process $targetUrl
}
