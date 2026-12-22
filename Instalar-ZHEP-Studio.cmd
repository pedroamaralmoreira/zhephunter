@echo off
setlocal
set "ZHEP_INSTALLER_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -Command "$c = [System.IO.File]::ReadAllText($env:ZHEP_INSTALLER_SELF, [System.Text.Encoding]::UTF8); $m = '#__ZHEP_PS_START__'; $i = $c.LastIndexOf($m); if ($i -lt 0) { exit 1 }; $ps = $c.Substring($i + $m.Length); $tmp = Join-Path $env:TEMP 'zhep-studio-installer.ps1'; [System.IO.File]::WriteAllText($tmp, $ps, [System.Text.Encoding]::UTF8); & $tmp"
exit /b %errorlevel%
#__ZHEP_PS_START__
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$cSpace   = [System.Drawing.Color]::FromArgb(7, 8, 13)
$cPanel   = [System.Drawing.Color]::FromArgb(16, 17, 22)
$cCrimson = [System.Drawing.Color]::FromArgb(139, 30, 41)
$cPaper   = [System.Drawing.Color]::FromArgb(245, 244, 240)
$cQuiet   = [System.Drawing.Color]::FromArgb(170, 167, 173)
$cOk      = [System.Drawing.Color]::FromArgb(87, 200, 142)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'ZHEP DEV — Instalador & Atualizador (Hunter + Office)'
$form.Size = New-Object System.Drawing.Size(600, 520)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.BackColor = $cSpace
$form.ForeColor = $cPaper
$form.Font = New-Object System.Drawing.Font('Segoe UI', 9.5)

$accentBar = New-Object System.Windows.Forms.Panel
$accentBar.Dock = 'Top'
$accentBar.Height = 4
$accentBar.BackColor = $cCrimson
$form.Controls.Add($accentBar)

$lblKicker = New-Object System.Windows.Forms.Label
$lblKicker.Text = '01  ZHEP DEV  ·  INSTALAÇÃO PRIVADA NO DISCO E:'
$lblKicker.Location = New-Object System.Drawing.Point(24, 20)
$lblKicker.AutoSize = $true
$lblKicker.ForeColor = [System.Drawing.Color]::FromArgb(230, 56, 80)
$lblKicker.Font = New-Object System.Drawing.Font('Segoe UI', 8, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($lblKicker)

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = 'ZHEP Studio — Instalador 1-Clique'
$lblTitle.Location = New-Object System.Drawing.Point(22, 38)
$lblTitle.AutoSize = $true
$lblTitle.ForeColor = $cPaper
$lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 17, [System.Drawing.FontStyle]::Regular)
$form.Controls.Add($lblTitle)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = 'Baixa/atualiza o ZHEP Hunter + Escritório Pixel Art, configura tudo fora do disco C: e cria os atalhos.'
$lblSub.Location = New-Object System.Drawing.Point(24, 74)
$lblSub.Size = New-Object System.Drawing.Size(540, 34)
$lblSub.ForeColor = $cQuiet
$form.Controls.Add($lblSub)

$lblDir = New-Object System.Windows.Forms.Label
$lblDir.Text = 'Pasta de instalação (sem espaços ou acentos):'
$lblDir.Location = New-Object System.Drawing.Point(24, 114)
$lblDir.AutoSize = $true
$lblDir.ForeColor = $cQuiet
$form.Controls.Add($lblDir)

$txtDir = New-Object System.Windows.Forms.TextBox
$txtDir.Text = 'E:\dev\zhep\zhephunter'
$txtDir.Location = New-Object System.Drawing.Point(24, 134)
$txtDir.Size = New-Object System.Drawing.Size(536, 26)
$txtDir.BackColor = $cPanel
$txtDir.ForeColor = $cPaper
$txtDir.BorderStyle = 'FixedSingle'
$form.Controls.Add($txtDir)

$chkSync = New-Object System.Windows.Forms.CheckBox
$chkSync.Text = 'Atualizar / baixar última versão do GitHub (pedroamaralmoreira/zhephunter)'
$chkSync.Location = New-Object System.Drawing.Point(24, 170)
$chkSync.Size = New-Object System.Drawing.Size(536, 22)
$chkSync.Checked = $true
$chkSync.ForeColor = $cPaper
$form.Controls.Add($chkSync)

$chkCli = New-Object System.Windows.Forms.CheckBox
$chkCli.Text = 'Configurar disco E: e instalar Codex + Paperclip + Cubicle (Pixel Office)'
$chkCli.Location = New-Object System.Drawing.Point(24, 196)
$chkCli.Size = New-Object System.Drawing.Size(536, 22)
$chkCli.Checked = $true
$chkCli.ForeColor = $cPaper
$form.Controls.Add($chkCli)

$chkShortcuts = New-Object System.Windows.Forms.CheckBox
$chkShortcuts.Text = 'Criar atalhos na Área de Trabalho e Menu Iniciar com ícone oficial ZHEP'
$chkShortcuts.Location = New-Object System.Drawing.Point(24, 222)
$chkShortcuts.Size = New-Object System.Drawing.Size(536, 22)
$chkShortcuts.Checked = $true
$chkShortcuts.ForeColor = $cPaper
$form.Controls.Add($chkShortcuts)

$chkLaunch = New-Object System.Windows.Forms.CheckBox
$chkLaunch.Text = 'Abrir o aplicativo ZHEP Studio automaticamente ao finalizar'
$chkLaunch.Location = New-Object System.Drawing.Point(24, 248)
$chkLaunch.Size = New-Object System.Drawing.Size(536, 22)
$chkLaunch.Checked = $true
$chkLaunch.ForeColor = $cPaper
$form.Controls.Add($chkLaunch)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(24, 282)
$progress.Size = New-Object System.Drawing.Size(536, 14)
$progress.Minimum = 0
$progress.Maximum = 100
$form.Controls.Add($progress)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Location = New-Object System.Drawing.Point(24, 306)
$txtLog.Size = New-Object System.Drawing.Size(536, 114)
$txtLog.Multiline = $true
$txtLog.ReadOnly = $true
$txtLog.ScrollBars = 'Vertical'
$txtLog.BackColor = $cPanel
$txtLog.ForeColor = $cQuiet
$txtLog.BorderStyle = 'FixedSingle'
$txtLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$form.Controls.Add($txtLog)

$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = 'Instalar / Atualizar ZHEP Studio'
$btnInstall.Location = New-Object System.Drawing.Point(24, 434)
$btnInstall.Size = New-Object System.Drawing.Size(390, 36)
$btnInstall.BackColor = $cCrimson
$btnInstall.ForeColor = $cPaper
$btnInstall.FlatStyle = 'Flat'
$btnInstall.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(177, 75, 88)
$form.Controls.Add($btnInstall)

$btnClose = New-Object System.Windows.Forms.Button
$btnClose.Text = 'Fechar'
$btnClose.Location = New-Object System.Drawing.Point(426, 434)
$btnClose.Size = New-Object System.Drawing.Size(134, 36)
$btnClose.BackColor = $cPanel
$btnClose.ForeColor = $cPaper
$btnClose.FlatStyle = 'Flat'
$btnClose.FlatAppearance.BorderColor = [System.Drawing.Color]::FromArgb(70, 68, 76)
$btnClose.Add_Click({ $form.Close() })
$form.Controls.Add($btnClose)

function Write-Log([string]$msg) {
  $ts = (Get-Date).ToString('HH:mm:ss')
  $txtLog.AppendText("[$ts] $msg`r`n")
  $txtLog.SelectionStart = $txtLog.Text.Length
  $txtLog.ScrollToCaret()
  [System.Windows.Forms.Application]::DoEvents()
}

function Find-WorkingGit {
  if (Test-Path 'E:\Git\cmd\git.exe') { return 'E:\Git\cmd\git.exe' }
  $cmd = Get-Command git -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Sync-RepoWithZipFallback([string]$targetDir) {
  $repoUrl = 'https://github.com/pedroamaralmoreira/zhephunter.git'
  $zipUrl  = 'https://github.com/pedroamaralmoreira/zhephunter/archive/refs/heads/main.zip'
  $gitExe  = Find-WorkingGit

  $parentDir = Split-Path -Parent $targetDir
  if (-not (Test-Path $parentDir)) { New-Item -ItemType Directory -Force $parentDir | Out-Null }

  $gitOk = $false
  if ($gitExe) {
    Write-Log "Usando Git em: $gitExe"
    try {
      if (Test-Path (Join-Path $targetDir '.git')) {
        $p = Start-Process -FilePath $gitExe -ArgumentList '-C', $targetDir, 'pull', '--ff-only', 'origin', 'main' -NoNewWindow -Wait -PassThru
        if ($p.ExitCode -eq 0) { $gitOk = $true; Write-Log 'Repositório atualizado com git pull!' }
      } else {
        $p = Start-Process -FilePath $gitExe -ArgumentList 'clone', $repoUrl, $targetDir -NoNewWindow -Wait -PassThru
        if ($p.ExitCode -eq 0) { $gitOk = $true; Write-Log 'Repositório clonado com sucesso!' }
      }
    } catch {
      Write-Log "Git falhou: $($_.Exception.Message)"
    }
  }

  if (-not $gitOk) {
    Write-Log 'Usando download direto via ZIP do GitHub (preservando .env e data/)...'
    $tmpZip = Join-Path $env:TEMP 'zhephunter-main.zip'
    $tmpExt = Join-Path $env:TEMP 'zhephunter-extract'
    if (Test-Path $tmpExt) { Remove-Item $tmpExt -Recurse -Force }
    Invoke-WebRequest -Uri $zipUrl -OutFile $tmpZip -UseBasicParsing
    Expand-Archive -Path $tmpZip -DestinationPath $tmpExt -Force
    $extracted = Join-Path $tmpExt 'zhephunter-main'
    if (-not (Test-Path $targetDir)) { New-Item -ItemType Directory -Force $targetDir | Out-Null }
    Get-ChildItem -Path $extracted -Force | ForEach-Object {
      if ($_.Name -eq '.env' -or $_.Name -eq 'data') { return }
      $dest = Join-Path $targetDir $_.Name
      Copy-Item -Path $_.FullName -Destination $dest -Recurse -Force
    }
    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
    Remove-Item $tmpExt -Recurse -Force -ErrorAction SilentlyContinue
    Write-Log 'Arquivos atualizados via ZIP com sucesso!'
  }
}

$btnInstall.Add_Click({
  $btnInstall.Enabled = $false
  $btnClose.Enabled = $false
  $txtDir.Enabled = $false
  $progress.Value = 5
  $targetDir = $txtDir.Text.Trim()

  try {
    $baseDir = Split-Path -Parent $targetDir
    if (-not $baseDir) { $baseDir = 'E:\dev\zhep' }

    # 1. Atualizar / baixar código
    if ($chkSync.Checked) {
      Write-Log "Sincronizando código em $targetDir ..."
      Sync-RepoWithZipFallback $targetDir
    }
    $progress.Value = 35

    # 2. Criar .env se ainda não existir
    $envPath = Join-Path $targetDir '.env'
    $envEx   = Join-Path $targetDir '.env.example'
    if (-not (Test-Path $envPath) -and (Test-Path $envEx)) {
      Copy-Item $envEx $envPath
      Write-Log 'Arquivo .env criado a partir de .env.example.'
    }
    $progress.Value = 45

    # 3. Configurar disco E: e instalar CLIs
    if ($chkCli.Checked) {
      Write-Log "Configurando caches e diretórios em $baseDir (disco C: preservado)..."
      $toolsDir  = Join-Path $baseDir '.tools'
      $npmGlobal = Join-Path $toolsDir 'npm-global'
      $npmCache  = Join-Path $toolsDir 'npm-cache'
      $pnpmStore = Join-Path $toolsDir 'pnpm-store'
      $paperclip = Join-Path $baseDir '.paperclip'
      $codexHome = Join-Path $baseDir '.codex'
      New-Item -ItemType Directory -Force $npmGlobal, $npmCache, $pnpmStore, $paperclip, $codexHome | Out-Null

      [Environment]::SetEnvironmentVariable('PAPERCLIP_HOME', $paperclip, 'User')
      [Environment]::SetEnvironmentVariable('CODEX_HOME', $codexHome, 'User')
      [Environment]::SetEnvironmentVariable('npm_config_prefix', $npmGlobal, 'User')
      [Environment]::SetEnvironmentVariable('npm_config_cache', $npmCache, 'User')
      $env:PAPERCLIP_HOME = $paperclip
      $env:CODEX_HOME = $codexHome
      $env:npm_config_prefix = $npmGlobal
      $env:npm_config_cache = $npmCache

      $curPath = [Environment]::GetEnvironmentVariable('Path', 'User')
      $parts = @($npmGlobal, 'E:\Git\cmd') + ($curPath -split ';' | Where-Object { $_ -and $_ -ne $npmGlobal -and $_ -ne 'E:\Git\cmd' })
      [Environment]::SetEnvironmentVariable('Path', (($parts | Select-Object -Unique) -join ';'), 'User')
      $env:Path = "$npmGlobal;E:\Git\cmd;$env:Path"

      if (Get-Command pnpm -ErrorAction SilentlyContinue) {
        Start-Process -FilePath 'pnpm' -ArgumentList 'config', 'set', 'store-dir', $pnpmStore -NoNewWindow -Wait | Out-Null
      }

      if (Get-Command npm -ErrorAction SilentlyContinue) {
        Write-Log 'Instalando @openai/codex, paperclipai e @caglarutkuguler/cubicle em E: (pode levar 1-2 min)...'
        $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm install -g @openai/codex paperclipai @caglarutkuguler/cubicle' -NoNewWindow -Wait -PassThru
        if ($p.ExitCode -eq 0) {
          Write-Log 'CLIs instaladas com sucesso no disco E:!'
        } else {
          Write-Log 'Aviso: npm install retornou erro parcial; ZHEP Studio continua funcionando normalmente.'
        }
      } else {
        Write-Log 'Aviso: npm não encontrado no PATH; pulando instalação das CLIs.'
      }
    }
    $progress.Value = 78

    # 4. Atalhos na Área de Trabalho e Menu Iniciar
    if ($chkShortcuts.Checked) {
      Write-Log 'Criando atalhos com ícone oficial da ZHEP DEV...'
      $wsh = New-Object -ComObject WScript.Shell
      $iconPath = Join-Path $targetDir 'dist\brand\zhep.ico'
      $vbsPath  = Join-Path $targetDir 'Abrir ZHEP Studio.vbs'
      $psApp    = Join-Path $targetDir 'scripts\open-zhep-app.ps1'
      $updater  = Join-Path $targetDir 'Instalar-ZHEP-Studio.cmd'

      $destinations = @(
        [Environment]::GetFolderPath('Desktop'),
        (Join-Path ([Environment]::GetFolderPath('Programs')) 'ZHEP DEV')
      )
      foreach ($dir in $destinations) {
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }

        $s1 = $wsh.CreateShortcut((Join-Path $dir 'ZHEP Studio.lnk'))
        $s1.TargetPath = 'wscript.exe'
        $s1.Arguments = "`"$vbsPath`""
        $s1.WorkingDirectory = $targetDir
        $s1.Description = 'ZHEP DEV — Hunter Comercial + Escritório Pixel Art'
        if (Test-Path $iconPath) { $s1.IconLocation = "$iconPath,0" }
        $s1.Save()

        $s2 = $wsh.CreateShortcut((Join-Path $dir 'ZHEP Office (Pixel Art).lnk'))
        $s2.TargetPath = 'powershell.exe'
        $s2.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$psApp`" -OfficeOnly"
        $s2.WorkingDirectory = $targetDir
        $s2.WindowStyle = 7
        $s2.Description = 'ZHEP Office — Mini agentes em Pixel Art ao vivo'
        if (Test-Path $iconPath) { $s2.IconLocation = "$iconPath,0" }
        $s2.Save()

        $s3 = $wsh.CreateShortcut((Join-Path $dir 'Atualizar ZHEP Studio.lnk'))
        $s3.TargetPath = $updater
        $s3.WorkingDirectory = $targetDir
        $s3.Description = 'Baixar atualizações do ZHEP Studio no GitHub'
        if (Test-Path $iconPath) { $s3.IconLocation = "$iconPath,0" }
        $s3.Save()
      }
      Write-Log 'Atalhos criados na Área de Trabalho e Menu Iniciar!'
    }
    $progress.Value = 95

    # 5. Abrir ZHEP Studio
    if ($chkLaunch.Checked) {
      Write-Log 'Iniciando ZHEP Studio...'
      $vbs = Join-Path $targetDir 'Abrir ZHEP Studio.vbs'
      if (Test-Path $vbs) {
        Start-Process -FilePath 'wscript.exe' -ArgumentList "`"$vbs`""
      }
    }

    $progress.Value = 100
    $lblKicker.ForeColor = $cOk
    $lblKicker.Text = 'CONCLUÍDO  ·  ZHEP STUDIO PRONTO NO DISCO E:'
    Write-Log 'Instalação concluída com sucesso!'
    $btnInstall.Text = 'Concluído ✓'
  } catch {
    Write-Log "ERRO: $($_.Exception.Message)"
    [System.Windows.Forms.MessageBox]::Show("Ocorreu um erro durante a instalação:`r`n$($_.Exception.Message)", 'ZHEP Studio Instalador', 'OK', 'Error') | Out-Null
    $btnInstall.Enabled = $true
  } finally {
    $btnClose.Enabled = $true
    $txtDir.Enabled = $true
  }
})

[void]$form.ShowDialog()
