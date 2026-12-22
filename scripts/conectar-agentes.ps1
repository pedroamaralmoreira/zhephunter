#Requires -Version 5.1
<#
  Assistente 1-clique para conectar Codex CLI + Paperclip + Cubicle no disco E:.
  1) Autentica Codex CLI (salva em E:\dev\zhep\.codex)
  2) Faz o onboard inicial do Paperclip (salva em E:\dev\zhep\.paperclip)
  3) Sobe Paperclip (:3100), Cubicle (:3200) e abre o ZHEP Studio (:5050)
#>
$ErrorActionPreference = 'Continue'

$env:PAPERCLIP_HOME    = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME        = 'E:\dev\zhep\.codex'
$env:npm_config_prefix = 'E:\dev\zhep\.tools\npm-global'
$env:npm_config_cache  = 'E:\dev\zhep\.tools\npm-cache'
$env:Path              = "E:\dev\zhep\.tools\npm-global;E:\Git\cmd;$env:Path"

New-Item -ItemType Directory -Force $env:PAPERCLIP_HOME, $env:CODEX_HOME | Out-Null

Write-Host ''
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host '  ZHEP DEV  -  ATIVACAO DOS AGENTES REAIS (CODEX + PAPERCLIP)' -ForegroundColor White
Write-Host '====================================================================' -ForegroundColor DarkRed
Write-Host "  PAPERCLIP_HOME = $env:PAPERCLIP_HOME"
Write-Host "  CODEX_HOME     = $env:CODEX_HOME"
Write-Host ''

# 1. Login do Codex CLI (se ainda não autenticado)
if (Get-Command codex -ErrorAction SilentlyContinue) {
  if (-not (Test-Path "$env:CODEX_HOME\auth.json")) {
    Write-Host '[1/3] Conectando sua conta OpenAI no Codex CLI...' -ForegroundColor Cyan
    & codex login
  } else {
    Write-Host '[1/3] Codex CLI ja esta autenticado em E:\dev\zhep\.codex!' -ForegroundColor Green
  }
} else {
  Write-Host '[1/3] Codex CLI nao encontrado. Rode o atalho Atualizar ZHEP Studio primeiro.' -ForegroundColor Yellow
}

Write-Host ''

# 2. Onboard do Paperclip (se ainda não inicializado)
if (Get-Command paperclipai -ErrorAction SilentlyContinue) {
  if (-not (Test-Path "$env:PAPERCLIP_HOME\instances")) {
    Write-Host '[2/3] Inicializando Paperclip no disco E: (confirme os prompts)...' -ForegroundColor Cyan
    & paperclipai onboard
  } else {
    Write-Host '[2/3] Paperclip ja esta configurado em E:\dev\zhep\.paperclip!' -ForegroundColor Green
  }
} else {
  Write-Host '[2/3] Paperclip nao encontrado. Rode o atalho Atualizar ZHEP Studio primeiro.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '[3/3] Iniciando Paperclip (:3100), Cubicle (:3200) e ZHEP Studio (:5050)...' -ForegroundColor Cyan
$openScript = Join-Path $PSScriptRoot 'open-zhep-app.ps1'
& $openScript -SkipUpdate

Write-Host ''
Write-Host 'Tudo ativo! No ZHEP Studio voce ja pode comandar Atlas, Hunter, Dev (Codex), Sentinel e Scribe.' -ForegroundColor Green
Write-Host 'Dica: quando o Cubicle (:3200) aparecer como ONLINE na barra esquerda, clique em "Abrir Cubicle".' -ForegroundColor Gray
Write-Host ''
Read-Host 'Pressione ENTER para fechar'
