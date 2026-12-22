#Requires -Version 5.1
<#
  Setup automatizado ZHEP DEV no Windows mantendo disco C: livre.
  Instala @openai/codex, paperclipai e @caglarutkuguler/cubicle em E:\dev\zhep\.tools\npm-global.
#>
$ErrorActionPreference = 'Stop'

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
  pnpm config set store-dir $PnpmStore | Out-Null
}

Write-Host '==> Instalando Codex, Paperclip e Cubicle (Pixel Office para Paperclip + Codex) em E: ...' -ForegroundColor Cyan
npm install -g @openai/codex paperclipai @caglarutkuguler/cubicle

Write-Host '==> Validando versões instaladas ...' -ForegroundColor Green
node -v
codex --version
paperclipai --version

$repoDir = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
  Write-Host '==> Arquivo .env criado a partir de .env.example.' -ForegroundColor Green
}

$shortcutScript = Join-Path $PSScriptRoot 'install-desktop-shortcut.ps1'
if (Test-Path $shortcutScript) {
  & $shortcutScript
}

Write-Host ''
Write-Host 'Setup concluído! Basta clicar no atalho "ZHEP Studio" na Área de Trabalho.' -ForegroundColor Green
