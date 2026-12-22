#Requires -Version 5.1
<#
  Assistente focado para ativar Codex CLI, Paperclip e Cubicle no disco E:.
  - Paperclip e instalado via pnpm em E:\dev\pc (caminho curto <= 222 chars, evitando o limite
    MAX_PATH de 260 chars do Windows e o travamento do npm na extracao de ~45.000 arquivos).
  - Detecta instalacoes corrompidas e repara automaticamente.
  - NAO reabre o ZHEP Studio (evita abrir janelas duplicadas).
#>
param(
  [ValidateSet('all', 'codex', 'paperclip', 'cubicle')]
  [string]$Target = 'all'
)

$ErrorActionPreference = 'Continue'

# Desativa o modo "Selecionar" (QuickEdit) do console do Windows para impedir que um clique
# na janela preta congele o download/instalacao silenciosamente.
try {
  if (-not ('ZhepConsoleMode' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ZhepConsoleMode {
  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern IntPtr GetStdHandle(int nStdHandle);
  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool GetConsoleMode(IntPtr hConsoleHandle, out uint lpMode);
  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool SetConsoleMode(IntPtr hConsoleHandle, uint dwMode);
  public static void DisableQuickEdit() {
    IntPtr handle = GetStdHandle(-10);
    uint mode;
    if (GetConsoleMode(handle, out mode)) {
      mode &= ~0x0040u;
      mode |= 0x0080u;
      SetConsoleMode(handle, mode);
    }
  }
}
'@
  }
  [ZhepConsoleMode]::DisableQuickEdit()
} catch {}

$NpmGlobal           = 'E:\dev\zhep\.tools\npm-global'
$PnpmStore           = 'E:\dev\zhep\.tools\pnpm-store'
$PaperclipRuntimeDir = 'E:\dev\pc'
$PaperclipEntry      = Join-Path $PaperclipRuntimeDir 'node_modules\paperclipai\dist\index.js'

$env:PAPERCLIP_HOME                 = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME                     = 'E:\dev\zhep\.codex'
$env:npm_config_prefix              = $NpmGlobal
$env:npm_config_cache               = 'E:\dev\zhep\.tools\npm-cache'
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
$env:Path                           = "$NpmGlobal;E:\Git\cmd;$env:Path"
[Environment]::SetEnvironmentVariable('PATH', $env:Path, 'Process')

New-Item -ItemType Directory -Force $env:PAPERCLIP_HOME, $env:CODEX_HOME, $NpmGlobal, $env:npm_config_cache, $PnpmStore | Out-Null

$script:Failures = @()

function Write-Utf8NoBom([string]$Path, [string]$Content) {
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Remove-TreeSafe([string]$DirPath) {
  if (-not (Test-Path $DirPath)) { return }
  try {
    Remove-Item $DirPath -Recurse -Force -ErrorAction Stop
  } catch {
    # Fallback seguro para caminhos > 260 caracteres no Windows
    $emptyDir = Join-Path $env:TEMP ('zhep-empty-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $emptyDir | Out-Null
    & robocopy $emptyDir $DirPath /MIR /R:1 /W:1 /NFL /NDL /NJH /NJS 2>$null | Out-Null
    Remove-Item $emptyDir -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $DirPath -Recurse -Force -ErrorAction SilentlyContinue
  }
}

function Test-PortOk([string]$Url) {
  try {
    $r = Invoke-WebRequest -Uri $Url -TimeoutSec 1 -UseBasicParsing
    return ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500)
  } catch { return $false }
}

# Verifica se um pacote global npm esta INTEIRO (pasta, package.json e arquivos de bin existem)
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
  Remove-TreeSafe $pkgDir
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

function Write-PaperclipShims {
  $cmdShim = "@echo off`r`nnode `"$PaperclipEntry`" %*`r`n"
  $ps1Shim = "& node `"$PaperclipEntry`" @args`r`nexit `$LASTEXITCODE`r`n"
  Write-Utf8NoBom (Join-Path $NpmGlobal 'paperclipai.cmd') $cmdShim
  Write-Utf8NoBom (Join-Path $NpmGlobal 'paperclipai.ps1') $ps1Shim
}

function Test-PaperclipHealthy {
  if (-not (Test-Path $PaperclipEntry)) { return $false }
  if (-not (Test-Path (Join-Path $PaperclipRuntimeDir 'node_modules\@paperclipai\server\package.json'))) { return $false }
  if (-not (Test-Path (Join-Path $PaperclipRuntimeDir 'node_modules\@embedded-postgres\windows-x64\package.json'))) { return $false }
  if (-not (Test-Path (Join-Path $NpmGlobal 'paperclipai.cmd'))) { Write-PaperclipShims }
  return $true
}

function Ensure-Paperclip {
  if (Test-PaperclipHealthy) { return $true }

  # Remove eventual instalacao antiga quebrada no npm-global (que estourava 260 chars no Windows)
  $oldNpmPaperclip = Join-Path $NpmGlobal 'node_modules\paperclipai'
  if (Test-Path $oldNpmPaperclip) {
    Write-Host '[Paperclip] Removendo instalacao antiga quebrada do npm-global...' -ForegroundColor Yellow
    Remove-BrokenPackage 'paperclipai' 'paperclipai'
  }

  New-Item -ItemType Directory -Force $PaperclipRuntimeDir | Out-Null

  $pkgJson = @'
{
  "name": "zhep-paperclip-runtime",
  "private": true,
  "dependencies": {
    "paperclipai": "latest"
  }
}
'@
  $wsYaml = @'
nodeLinker: hoisted
strictDepBuilds: false
allowBuilds:
  "@paperclipai/server": true
  "@embedded-postgres/windows-x64": true
  "@embedded-postgres/linux-x64": true
  "cpu-features": false
  "opencode-ai": false
  "protobufjs": false
  "ssh2": false
'@
  Write-Utf8NoBom (Join-Path $PaperclipRuntimeDir 'package.json') $pkgJson
  Write-Utf8NoBom (Join-Path $PaperclipRuntimeDir 'pnpm-workspace.yaml') $wsYaml

  $pnpmCmd = $null
  foreach ($candidate in @(
    (Get-Command pnpm.exe -ErrorAction SilentlyContinue).Source,
    (Get-Command pnpm.cmd -ErrorAction SilentlyContinue).Source,
    (Get-Command pnpm -ErrorAction SilentlyContinue).Source,
    "$env:LOCALAPPDATA\pnpm\pnpm.exe",
    "$env:APPDATA\npm\pnpm.cmd"
  )) {
    if ($candidate -and (Test-Path $candidate)) { $pnpmCmd = $candidate; break }
  }

  Write-Host '[Paperclip] Instalando em E:\dev\pc (caminho curto para evitar limite de 260 chars do Windows)...' -ForegroundColor Cyan
  Write-Host '[Paperclip] Pacote grande (~850 MB com PostgreSQL embutido) - acompanhe o progresso em MB abaixo:' -ForegroundColor Gray

  if ($pnpmCmd) {
    Write-Host "[Paperclip] Gerenciador: $pnpmCmd" -ForegroundColor DarkGray
    & $pnpmCmd --dir $PaperclipRuntimeDir --store-dir $PnpmStore --reporter=append-only install
  } else {
    Write-Host '[Paperclip] pnpm nao encontrado no PATH; usando npm no caminho curto E:\dev\pc...' -ForegroundColor Yellow
    & cmd.exe /c "npm --prefix `"$PaperclipRuntimeDir`" install --no-audit --no-fund --loglevel=http"
  }

  if (Test-PaperclipHealthy) {
    Write-PaperclipShims
    $ver = (& node $PaperclipEntry --version 2>$null | Select-Object -Last 1)
    Write-Host "[Paperclip] Instalado e verificado em E:\dev\pc ($ver)!" -ForegroundColor Green
    return $true
  }

  return $false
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

  if (Ensure-Paperclip) {
    if (Test-PortOk 'http://127.0.0.1:3100/api/health') {
      Write-Host '[Paperclip] Ja esta online na porta 3100!' -ForegroundColor Green
    } else {
      $logFile = Join-Path $env:PAPERCLIP_HOME 'paperclip-boot.log'
      if (-not (Test-Path "$env:PAPERCLIP_HOME\instances")) {
        Write-Host '[Paperclip] Inicializando banco local e servidor no disco E: (ate 90s na 1a vez)...' -ForegroundColor Cyan
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "node `"$PaperclipEntry`" onboard --yes > `"$logFile`" 2>&1" -WindowStyle Hidden
      } else {
        Write-Host '[Paperclip] Iniciando servico em segundo plano (:3100)...' -ForegroundColor Cyan
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "node `"$PaperclipEntry`" run > `"$logFile`" 2>&1" -WindowStyle Hidden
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
          Get-Content $logFile -Tail 15 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
        }
        $script:Failures += 'Paperclip (timeout ao iniciar :3100)'
      }
    }
  } else {
    Write-Host '[Paperclip] Nao foi possivel instalar paperclipai em E:\dev\pc.' -ForegroundColor Red
    $script:Failures += 'Paperclip (instalacao)'
  }
  Write-Host ''
}

if ($Target -eq 'all' -or $Target -eq 'cubicle') {
  if (Ensure-Cli 'cubicle' '@caglarutkuguler/cubicle' 'Cubicle') {
    $cubicleEntry = Join-Path $NpmGlobal 'node_modules\@caglarutkuguler\cubicle\bin\cubicle.js'
    $cubicleLog = 'E:\dev\zhep\.tools\cubicle-boot.log'
    if (-not (Test-PortOk 'http://127.0.0.1:3200/')) {
      Write-Host '[Cubicle] Iniciando escritorio Pixel Art em segundo plano (:3200)...' -ForegroundColor Cyan
      $cubicleArgs = '--port 3200 --source http://127.0.0.1:5050/api/office/cubicle-feed,paperclip,codex --paperclip http://127.0.0.1:3100'
      if (Test-Path $cubicleEntry) {
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "node `"$cubicleEntry`" $cubicleArgs > `"$cubicleLog`" 2>&1" -WindowStyle Hidden
      } else {
        Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "cubicle $cubicleArgs > `"$cubicleLog`" 2>&1" -WindowStyle Hidden
      }

      $cubOnline = $false
      for ($i = 1; $i -le 12; $i++) {
        Start-Sleep -Seconds 1
        if (Test-PortOk 'http://127.0.0.1:3200/') { $cubOnline = $true; break }
      }

      if ($cubOnline) {
        Write-Host '[Cubicle] Online em http://127.0.0.1:3200/ (conectado aos 5 agentes ZHEP + Paperclip + Codex)!' -ForegroundColor Green
      } else {
        Write-Host '[Cubicle] Nao respondeu na porta 3200. Ultimas linhas do log:' -ForegroundColor Yellow
        if (Test-Path $cubicleLog) {
          Get-Content $cubicleLog -Tail 12 | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
        }
        $script:Failures += 'Cubicle (nao subiu na porta 3200)'
      }
    } else {
      Write-Host '[Cubicle] Ja esta online em http://127.0.0.1:3200/!' -ForegroundColor Green
    }
  } else {
    Write-Host '[Cubicle] Nao foi possivel instalar @caglarutkuguler/cubicle.' -ForegroundColor Red
    $script:Failures += 'Cubicle (instalacao)'
  }
  Write-Host ''
}

if ($script:Failures.Count -eq 0) {
  Write-Host 'Concluido! Volte para a janela do ZHEP Studio - o status atualiza sozinho.' -ForegroundColor Green
} else {
  Write-Host ('Atencao: nao foi possivel concluir: ' + ($script:Failures -join ', ')) -ForegroundColor Red
  Write-Host 'Clique novamente no botao dentro do ZHEP Studio para tentar de novo.' -ForegroundColor Yellow
}
Write-Host ''
Read-Host 'Pressione ENTER para fechar esta janela'
