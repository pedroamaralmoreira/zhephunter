#Requires -Version 5.1
<#
  Cria atalhos com o ícone oficial da ZHEP DEV na Área de Trabalho real do Windows
  (suporta Área de Trabalho local e OneDrive) e no Menu Iniciar.
#>
$ErrorActionPreference = 'Stop'

$repoDir = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $repoDir 'dist\brand\zhep.ico'
$vbsLauncher = Join-Path $repoDir 'Abrir ZHEP Studio.vbs'
$psLauncher = Join-Path $repoDir 'scripts\open-zhep-app.ps1'
$updaterCmd = Join-Path $repoDir 'Instalar-ZHEP-Studio.cmd'

$wsh = New-Object -ComObject WScript.Shell
$shellDesktop = $wsh.SpecialFolders.Item('Desktop')
$envDesktop = [Environment]::GetFolderPath('Desktop')
$startMenuDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'ZHEP DEV'

$destinations = @($shellDesktop, $envDesktop, $startMenuDir) | Where-Object { $_ -and $_.Trim() -ne '' } | Select-Object -Unique

foreach ($dir in $destinations) {
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }

  $s1 = $wsh.CreateShortcut((Join-Path $dir 'ZHEP Studio.lnk'))
  $s1.TargetPath = 'wscript.exe'
  $s1.Arguments = "`"$vbsLauncher`""
  $s1.WorkingDirectory = $repoDir
  $s1.Description = 'ZHEP DEV — Hunter Comercial + Escritório Pixel Art'
  if (Test-Path $iconPath) { $s1.IconLocation = "$iconPath,0" }
  $s1.Save()

  $s2 = $wsh.CreateShortcut((Join-Path $dir 'ZHEP Office (Pixel Art).lnk'))
  $s2.TargetPath = 'powershell.exe'
  $s2.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$psLauncher`" -OfficeOnly"
  $s2.WorkingDirectory = $repoDir
  $s2.WindowStyle = 7
  $s2.Description = 'ZHEP Office — Mini agentes em Pixel Art ao vivo'
  if (Test-Path $iconPath) { $s2.IconLocation = "$iconPath,0" }
  $s2.Save()

  $s3 = $wsh.CreateShortcut((Join-Path $dir 'Atualizar ZHEP Studio.lnk'))
  $s3.TargetPath = $updaterCmd
  $s3.WorkingDirectory = $repoDir
  $s3.Description = 'Atualizar ZHEP Studio pelo GitHub'
  if (Test-Path $iconPath) { $s3.IconLocation = "$iconPath,0" }
  $s3.Save()

  Write-Host "==> [OK] Atalhos criados em: $dir" -ForegroundColor Green
}
