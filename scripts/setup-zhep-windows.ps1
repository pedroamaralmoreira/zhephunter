#Requires -Version 5.1
<#
  Setup automatizado ZHEP DEV no Windows mantendo disco C: livre.
  Instala e configura diretórios em E:\dev\zhep\.tools, .paperclip e .codex.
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

# Garantir precedência de E:\Git\cmd e npm-global no PATH do usuário
$currentPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$parts = @($NpmGlobal, $GitBin) + ($currentPath -split ';' | Where-Object { $_ -and $_ -ne $NpmGlobal -and $_ -ne $GitBin })
$newPath = ($parts | Select-Object -Unique) -join ';'
[Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
$env:Path = "$NpmGlobal;$GitBin;$env:Path"

if (Get-Command pnpm -ErrorAction SilentlyContinue) {
  pnpm config set store-dir $PnpmStore | Out-Null
}

Write-Host '==> Instalando @openai/codex e paperclipai em E:\dev\zhep\.tools\npm-global ...' -ForegroundColor Cyan
npm install -g @openai/codex paperclipai

Write-Host '==> Validando versões instaladas ...' -ForegroundColor Green
node -v
codex --version
paperclipai --version

$repoDir = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
  Write-Host '==> Arquivo .env criado a partir de .env.example.' -ForegroundColor Green
}

Write-Host ''
Write-Host 'Setup concluído! Próximo passo único: rodar scripts\start-zhep.ps1' -ForegroundColor Green
