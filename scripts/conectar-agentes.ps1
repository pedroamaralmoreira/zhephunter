#Requires -Version 5.1
<#
  Assistente focado para ativar Codex CLI, Paperclip e Cubicle no disco E:.
  - Detecta instalacoes corrompidas (ex.: "Cannot find module ...codex.js") e reinstala sozinho
  - NAO reabre o ZHEP Studio (evita abrir janelas duplicadas)
#>
param(
  [ValidateSet('all', 'codex', 'paperclip', 'cubicle')]
  [string]$Target = 'all'
)

$ErrorActionPreference = 'Continue'

$NpmGlobal = 'E:\dev\zhep\.tools\npm-global'
$env:PAPERCLIP_HOME    = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME        = 'E:\dev\zhep\.codex'
$env:npm_config_prefix = $NpmGlobal
$env:npm_config_cache  = 'E:\dev\zhep\.tools\npm-cache'
$env:Path              = "$NpmGlobal;E:\Git\cmd;$env:Path"

New-Item -ItemType Directory -Force $env:PAPERCLIP_HOME, $env:CODEX_HOME, $NpmGlobal, $env:npm_config_cache | Out-Null

$script:Failures = @()

function Test-PortOk([string]$Url) {
  try {
    $r = Invoke-WebRequest -Uri $Url -TimeoutSec 1 -UseBasicParsing
    return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
  } catch { return $false }
}

# Verifica se o pacote global esta INTEIRO (pasta, package.json e arquivos de bin existem)
function Test-PackageHealthy([string]$PkgName) {
  $pkgDir = Join-Path $NpmGlobal ("node_modules\" + ($PkgName -replace '/', '\'))
  $pkgJson = Join-Path $pkgDir 'package.json'
  if (-not (Test-Path $pkgJson)) { return $false }
  try {
    $meta = Get-Content $pkgJson -Raw -Encoding UTF8 | ConvertFrom-Json
    $bins = @()
    if ($meta.bin -is [string]) {
      $bins += $meta.bin
    } elseif ($meta.bin) {
      $bins += $meta.bin.PSObject.Properties | ForEach-Object { $_.Value }
    }
    foreach ($b in $bins) {
      if (-not (Test-Path (Join-Path $pkgDir $b))) { return $false }
    }
    return $true
  } catch {
    return $false
  }
}

function Remove-BrokenPackage([string]$CmdName, [string]$PkgName) {
  $pkgDir = Join-Path $NpmGlobal ("node_modules\" + ($PkgName -replace '/', '\'))
  if (Test-Path $pkgDir) { Remove-Item $pkgDir -Recurse -Force -ErrorAction SilentlyContinue }
  foreach ($ext in @('', '.cmd', '.ps1')) {
    $shim = Join-Path $NpmGlobal ($CmdName + $ext)
    if (Test-Path $shim) { Remove-Item $shim -Force -ErrorAction SilentlyContinue }
  }
}

function Ensure-Cli([string]$CmdName, [string]$PkgName, [string]$Label) {
  $hasCmd = [bool](Get-Command $CmdName -ErrorAction SilentlyContinue)
  if ($hasCmd -and (Test-PackageHealthy $PkgName)) { return $true }

  if ($hasCmd) {
    Write-Host "[$Label] Instalacao anterior incompleta detectada. Reparando..." -ForegroundColor Yellow
  } else {
    Write-Host "[$Label] Instalando $PkgName no disco E: (acompanhe o progresso abaixo)..." -ForegroundColor Cyan
  }

  Remove-BrokenPackage $CmdName $PkgName
  & cmd.exe /c "npm install -g --force --no-audit --no-fund --loglevel=info $PkgName@latest"

  if (-not (Test-PackageHealthy $PkgName)) {
    Write-Host "[$Label] Primeira tentativa falhou; limpando cache e tentando de novo..." -ForegroundColor Yellow
    & cmd.exe /c "npm cache clean --force" | Out-Null
    Remove-BrokenPackage $CmdName $PkgName
    & cmd.exe /c "npm install -g --force --no-audit --no-fund --loglevel=info $PkgName@latest"
  }

  $ok = (Test-PackageHealthy $PkgName) -and [bool](Get-Command $CmdName -ErrorAction SilentlyContinue)
  if ($ok) {
    Write-Host "[$Label] Instalado e verificado com sucesso!" -ForegroundColor Green
  }
  return $ok
}

Write-Host ''
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host "  ZHEP DEV  -  CONEXAO DE AGENTES ($($Target.ToUpper()))" -ForegroundColor White
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host ''

if ($Target -eq 'all' -or $Target -eq 'codex') {
  if (Ensure-Cli 'codex' '@openai/codex' 'Codex') {
    if (-not (Test-Path "$env:CODEX_HOME\auth.json")) {
      Write-Host '[Codex] Abrindo login da sua conta OpenAI (o navegador vai abrir)...' -ForegroundColor Cyan
      & codex login
      if (Test-Path "$env:CODEX_HOME\auth.json") {
        Write-Host '[Codex] Conectado com sucesso!' -ForegroundColor Green
      } else {
        Write-Host '[Codex] Login nao foi concluido. Tente novamente pelo botao no ZHEP Studio.' -ForegroundColor Yellow
        $script:Failures += 'Codex (login nao concluido)'
      }
    } else {
      Write-Host '[Codex] Ja esta conectado em E:\dev\zhep\.codex!' -ForegroundColor Green
    }
  } else {
    Write-Host '[Codex] Nao foi possivel instalar @openai/codex. Verifique sua internet.' -ForegroundColor Red
    $script:Failures += 'Codex (instalacao)'
  }
  Write-Host ''
}

if ($Target -eq 'all' -or $Target -eq 'paperclip') {
  # Encerra eventual postgres/paperclip travado antes de instalar/subir
  if (-not (Test-PortOk 'http://127.0.0.1:3100/api/health')) {
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -like '*paperclip*' } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  }

  if (Ensure-Cli 'paperclipai' 'paperclipai' 'Paperclip') {
    if (Test-PortOk 'http://127.0.0.1:3100/api/health') {
      Write-Host '[Paperclip] Ja esta online na porta 3100!' -ForegroundColor Green
    } else {
      $logFile = Join-Path $env:PAPERCLIP_HOME 'paperclip-boot.log'
      if (-not (Test-Path "$env:PAPERCLIP_HOME\instances")) {
        Write-Host '[Paperclip] Inicializando banco local e servidor no disco E: (ate 90s na 1a vez)...' -ForegroundColor Cyan
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "paperclipai onboard --yes > `"$logFile`" 2>&1" -WindowStyle Hidden
      } else {
        Write-Host '[Paperclip] Iniciando servico em segundo plano (:3100)...' -ForegroundColor Cyan
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "paperclipai run > `"$logFile`" 2>&1" -WindowStyle Hidden
      }

      $online = $false
      for ($i = 1; $i -le 45; $i++) {
        Start-Sleep -Seconds 2
        if (Test-PortOk 'http://127.0.0.1:3100/api/health') {
          $online = $true
          break
        }
        Write-Host "  ... aguardando Paperclip subir ($($i * 2)s)" -ForegroundColor DarkGray
      }

      if ($online) {
        Write-Host '[Paperclip] Online na porta 3100!' -ForegroundColor Green
      } else {
        Write-Host '[Paperclip] Demorou para responder na porta 3100. Ultimas linhas do log:' -ForegroundColor Yellow
        if (Test-Path $logFile) {
          Get-Content $logFile -Tail 12 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
        }
        $script:Failures += 'Paperclip (timeout ao iniciar :3100)'
      }
    }
  } else {
    Write-Host '[Paperclip] Nao foi possivel instalar paperclipai.' -ForegroundColor Red
    $script:Failures += 'Paperclip (instalacao)'
  }
  Write-Host ''
}

if ($Target -eq 'all' -or $Target -eq 'cubicle') {
  if (Ensure-Cli 'cubicle' '@caglarutkuguler/cubicle' 'Cubicle') {
    if (-not (Test-PortOk 'http://127.0.0.1:3200/')) {
      Write-Host '[Cubicle] Iniciando em segundo plano (:3200)...' -ForegroundColor Cyan
      Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'cubicle --port 3200 --source paperclip,codex --paperclip http://127.0.0.1:3100' -WindowStyle Hidden
      Start-Sleep -Seconds 2
    }
    Write-Host '[Cubicle] Ativo em http://127.0.0.1:3200/' -ForegroundColor Green
  } else {
    Write-Host '[Cubicle] Nao foi possivel instalar @caglarutkuguler/cubicle.' -ForegroundColor Red
    $script:Failures += 'Cubicle (instalacao)'
  }
  Write-Host ''
}

if ($Target -ne 'cubicle') {
  if ($script:Failures.Count -eq 0) {
    Write-Host 'Concluido! Volte para a janela do ZHEP Studio - o status atualiza sozinho.' -ForegroundColor Green
  } else {
    Write-Host ('Atencao: nao foi possivel concluir: ' + ($script:Failures -join ', ')) -ForegroundColor Red
    Write-Host 'Clique novamente no botao dentro do ZHEP Studio para tentar de novo.' -ForegroundColor Yellow
  }
  Write-Host ''
  Read-Host 'Pressione ENTER para fechar esta janela'
}
