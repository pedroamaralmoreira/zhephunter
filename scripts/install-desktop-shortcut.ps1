#Requires -Version 5.1
<#
  Cria atalhos com o ícone oficial da ZHEP DEV na Área de Trabalho do Windows:
  - "ZHEP Studio" (abre ZHEP Hunter + Escritório Pixel Art em janela de app)
  - "ZHEP Office (Pixel Art)" (abre direto no Escritório Pixel Art)
#>
$ErrorActionPreference = 'Stop'

$repoDir = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
$iconPath = Join-Path $repoDir 'dist\brand\zhep.ico'
$vbsLauncher = Join-Path $repoDir 'Abrir ZHEP Studio.vbs'
$psLauncher = Join-Path $repoDir 'scripts\open-zhep-app.ps1'

$wsh = New-Object -ComObject WScript.Shell

# Atalho 1: ZHEP Studio (1 clique silencioso, sem janela de terminal)
$studioShortcut = $wsh.CreateShortcut((Join-Path $desktop 'ZHEP Studio.lnk'))
$studioShortcut.TargetPath = 'wscript.exe'
$studioShortcut.Arguments = "`"$vbsLauncher`""
$studioShortcut.WorkingDirectory = $repoDir
$studioShortcut.Description = 'ZHEP DEV — Hunter Comercial + Escritório Pixel Art'
if (Test-Path $iconPath) { $studioShortcut.IconLocation = "$iconPath,0" }
$studioShortcut.Save()

# Atalho 2: ZHEP Office (direto no Escritório Pixel Art)
$officeShortcut = $wsh.CreateShortcut((Join-Path $desktop 'ZHEP Office (Pixel Art).lnk'))
$officeShortcut.TargetPath = 'powershell.exe'
$officeShortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$psLauncher`" -OfficeOnly"
$officeShortcut.WorkingDirectory = $repoDir
$officeShortcut.WindowStyle = 7
$officeShortcut.Description = 'ZHEP Office — Mini agentes em Pixel Art ao vivo'
if (Test-Path $iconPath) { $officeShortcut.IconLocation = "$iconPath,0" }
$officeShortcut.Save()

Write-Host '==> Atalhos criados na Área de Trabalho com ícone oficial ZHEP DEV:' -ForegroundColor Green
Write-Host '    - ZHEP Studio'
Write-Host '    - ZHEP Office (Pixel Art)'
