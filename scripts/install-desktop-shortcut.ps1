#Requires -Version 5.1
<#
  Mantém APENAS 1 ícone limpo na Área de Trabalho ("ZHEP Studio") com o ícone oficial da ZHEP DEV
  e remove atalhos antigos/extras para não poluir o desktop.
#>
$ErrorActionPreference = 'Continue'

$repoDir = Split-Path -Parent $PSScriptRoot
$iconPath = Join-Path $repoDir 'dist\brand\zhep.ico'
$vbsLauncher = Join-Path $repoDir 'Abrir ZHEP Studio.vbs'

$wsh = New-Object -ComObject WScript.Shell
$shellDesktop = $wsh.SpecialFolders.Item('Desktop')
$envDesktop = [Environment]::GetFolderPath('Desktop')
$startMenuDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'ZHEP DEV'

$desktops = @($shellDesktop, $envDesktop) | Where-Object { $_ -and $_.Trim() -ne '' } | Select-Object -Unique
$oldExtras = @(
  'ZHEP Office (Pixel Art).lnk',
  'Atualizar ZHEP Studio.lnk',
  'Conectar Agentes ZHEP.lnk'
)

foreach ($dir in ($desktops + @($startMenuDir))) {
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }

  # Remove os atalhos extras antigos para deixar a Área de Trabalho limpa
  foreach ($old in $oldExtras) {
    $oldPath = Join-Path $dir $old
    if (Test-Path $oldPath) { Remove-Item $oldPath -Force -ErrorAction SilentlyContinue }
  }

  # Cria apenas o ícone único ZHEP Studio
  $s1 = $wsh.CreateShortcut((Join-Path $dir 'ZHEP Studio.lnk'))
  $s1.TargetPath = 'wscript.exe'
  $s1.Arguments = "`"$vbsLauncher`""
  $s1.WorkingDirectory = $repoDir
  $s1.Description = 'ZHEP Studio — Agentes Pixel Art + Radar Comercial (auto-update ativo)'
  if (Test-Path $iconPath) { $s1.IconLocation = "$iconPath,0" }
  $s1.Save()

  Write-Host "==> [OK] Ícone único 'ZHEP Studio' configurado em: $dir" -ForegroundColor Green
}
