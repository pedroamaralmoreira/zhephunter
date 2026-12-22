#Requires -Version 5.1
<#
  Assistente focado para ativar Codex CLI, Paperclip e Cubicle no disco E:.
  NAO reabre o ZHEP Studio (evita abrir janelas duplicadas).
#>
param(
  [ValidateSet('all', 'codex', 'paperclip', 'cubicle')]
  [string]$Target = 'all'
)

$ErrorActionPreference = 'Continue'

$env:PAPERCLIP_HOME    = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME        = 'E:\dev\zhep\.codex'
$env:npm_config_prefix = 'E:\dev\zhep\.tools\npm-global'
$env:npm_config_cache  = 'E:\dev\zhep\.tools\npm-cache'
$env:Path              = "E:\dev\zhep\.tools\npm-global;E:\Git\cmd;$env:Path"

New-Item -ItemType Directory -Force $env:PAPERCLIP_HOME, $env:CODEX_HOME, $env:npm_config_prefix, $env:npm_config_cache | Out-Null

function Test-PortOk([string]$Url) {
  try {
    $r = Invoke-WebRequest -Uri $Url -TimeoutSec 1 -UseBasicParsing
    return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
  } catch { return $false }
}

function Ensure-Cli([string]$CmdName, [string]$PkgName) {
  if (Get-Command $CmdName -ErrorAction SilentlyContinue) { return $true }
  Write-Host "==> Instalando $PkgName em E:\dev\zhep\.tools\npm-global..." -ForegroundColor Cyan
  & cmd.exe /c "npm install -g --no-audit --no-fund $PkgName"
  return [bool](Get-Command $CmdName -ErrorAction SilentlyContinue)
}

Write-Host ''
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host "  ZHEP DEV  -  CONEXAO DE AGENTES ($($Target.ToUpper()))" -ForegroundColor White
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host ''

if ($Target -eq 'all' -or $Target -eq 'codex') {
  if (Ensure-Cli 'codex' '@openai/codex') {
    if (-not (Test-Path "$env:CODEX_HOME\auth.json")) {
      Write-Host '[Codex] Abrindo login da sua conta OpenAI...' -ForegroundColor Cyan
      & codex login
    } else {
      Write-Host '[Codex] Ja esta conectado em E:\dev\zhep\.codex!' -ForegroundColor Green
    }
  } else {
    Write-Host '[Codex] Nao foi possivel instalar @openai/codex. Verifique o npm.' -ForegroundColor Yellow
  }
  Write-Host ''
}

if ($Target -eq 'all' -or $Target -eq 'paperclip') {
  if (Ensure-Cli 'paperclipai' 'paperclipai') {
    if (-not (Test-Path "$env:PAPERCLIP_HOME\instances")) {
      Write-Host '[Paperclip] Iniciando configuracao inicial no disco E:...' -ForegroundColor Cyan
      & paperclipai onboard
    }
    if (-not (Test-PortOk 'http://127.0.0.1:3100/api/health')) {
      Write-Host '[Paperclip] Iniciando servico em segundo plano (:3100)...' -ForegroundColor Cyan
      Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'paperclipai run' -WindowStyle Hidden
      Start-Sleep -Seconds 2
    }
    if (Test-PortOk 'http://127.0.0.1:3100/api/health') {
      Write-Host '[Paperclip] Online na porta 3100!' -ForegroundColor Green
    } else {
      Write-Host '[Paperclip] Servico iniciado em segundo plano (aguarde alguns segundos no app).' -ForegroundColor Yellow
    }
  } else {
    Write-Host '[Paperclip] Nao foi possivel instalar paperclipai.' -ForegroundColor Yellow
  }
  Write-Host ''
}

if ($Target -eq 'all' -or $Target -eq 'cubicle') {
  if (Ensure-Cli 'cubicle' '@caglarutkuguler/cubicle') {
    if (-not (Test-PortOk 'http://127.0.0.1:3200/')) {
      Write-Host '[Cubicle] Iniciando escritorio 3D/Pixel em segundo plano (:3200)...' -ForegroundColor Cyan
      Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'cubicle --port 3200 --source paperclip,codex --paperclip http://127.0.0.1:3100' -WindowStyle Hidden
      Start-Sleep -Seconds 2
    }
    Write-Host '[Cubicle] Ativo em http://127.0.0.1:3200/' -ForegroundColor Green
  } else {
    Write-Host '[Cubicle] Nao foi possivel instalar @caglarutkuguler/cubicle.' -ForegroundColor Yellow
  }
  Write-Host ''
}

if ($Target -ne 'cubicle') {
  Write-Host 'Concluido! Volte para a janela do ZHEP Studio — o status atualiza sozinho.' -ForegroundColor Green
  Write-Host ''
  Read-Host 'Pressione ENTER para fechar esta janela'
}
