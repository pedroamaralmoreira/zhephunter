#Requires -Version 5.1
<#
  Setup automatizado ZHEP DEV no Windows mantendo disco C: livre.
  Instala @openai/codex, paperclipai e @caglarutkuguler/cubicle em E:\dev\zhep\.tools\npm-global.
#>
$ErrorActionPreference = 'Continue'

$BaseDir   = 'E:\dev\zhep'
$ToolsDir  = "$BaseDir\.tools"
$NpmGlobal = "$ToolsDir\npm-global"
$NpmCache  = "$ToolsDir\npm-cache"
$PnpmStore = "$ToolsDir\pnpm-store"
$Paperclip = "$BaseDir\.paperclip"
$CodexHome = "$BaseDir\.codex"
$GitBin    = 'E:\Git\cmd'

Write-Host '==> Criando diretórios no disco E: ...' -ForegroundColor Cyan
New-Item -ItemType Directory -Force $NpmGlobal, $NpmCache, $PnpmStore, $Paperclip, $CodexHome | Out-Null

Write-Host '==> Configurando variáveis de usuário (fora do C:) ...' -ForegroundColor Cyan
[Environment]::SetEnvironmentVariable('PAPERCLIP_HOME', $Paperclip, 'User')
[Environment]::SetEnvironmentVariable('CODEX_HOME', $CodexHome, 'User')
[Environment]::SetEnvironmentVariable('npm_config_prefix', $NpmGlobal, 'User')
[Environment]::SetEnvironmentVariable('npm_config_cache', $NpmCache, 'User')

$env:PAPERCLIP_HOME = $Paperclip
$env:CODEX_HOME = $CodexHome
$env:npm_config_prefix = $NpmGlobal
$env:npm_config_cache = $NpmCache

$currentPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$parts = @($NpmGlobal, $GitBin) + ($currentPath -split ';' | Where-Object { $_ -and $_ -ne $NpmGlobal -and $_ -ne $GitBin })
$newPath = ($parts | Select-Object -Unique) -join ';'
[Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
$env:Path = "$NpmGlobal;$GitBin;$env:Path"

if (Get-Command pnpm -ErrorAction SilentlyContinue) {
  & pnpm config set store-dir $PnpmStore 2>$null | Out-Null
}

if (Get-Command npm -ErrorAction SilentlyContinue) {
  Write-Host '==> Instalando Codex, Paperclip e Cubicle em E:\dev\zhep\.tools\npm-global ...' -ForegroundColor Cyan
  & cmd.exe /c "npm install -g @openai/codex paperclipai @caglarutkuguler/cubicle"
  if ($LASTEXITCODE -eq 0) {
    Write-Host '==> CLIs instaladas com sucesso no disco E:!' -ForegroundColor Green
  } else {
    Write-Host '==> Aviso: alguma CLI retornou aviso no npm; continuando instalação do ZHEP Studio.' -ForegroundColor Yellow
  }
} else {
  Write-Host '==> Aviso: npm não encontrado no PATH.' -ForegroundColor Yellow
}

$repoDir = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
  Write-Host '==> Arquivo .env criado a partir de .env.example.' -ForegroundColor Green
}

$shortcutScript = Join-Path $PSScriptRoot 'install-desktop-shortcut.ps1'
if (Test-Path $shortcutScript) {
  & $shortcutScript
}
