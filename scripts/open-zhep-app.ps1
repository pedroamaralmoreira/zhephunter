#Requires -Version 5.1
<#
  Launcher estilo Steam do ZHEP Studio (:5050), Paperclip (:3100) e Cubicle (:3200).
  - Mostra janela nativa (dark ZHEP DEV) verificando e baixando atualizacoes do GitHub
  - Funciona com Git OU via download direto do ZIP oficial (mesmo sem pasta .git)
  - Limpa atalhos extras deixando apenas 1 icone "ZHEP Studio" na Area de Trabalho
  - Reinicia server.mjs automaticamente quando a versao muda
#>
param(
  [switch]$CubicleOnly,
  [switch]$OfficeOnly,
  [switch]$SkipUpdate,
  [switch]$ForceUpdate,
  [switch]$JustUpdated
)

$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$repoDir = Split-Path -Parent $PSScriptRoot
$port = 5050
$repoSlug = 'pedroamaralmoreira/zhephunter'
$zipUrl = "https://github.com/$repoSlug/archive/refs/heads/main.zip"
$commitApiUrl = "https://api.github.com/repos/$repoSlug/commits/main"
$pkgRawUrl = "https://raw.githubusercontent.com/$repoSlug/main/package.json"
$commitFile = Join-Path $repoDir '.zhep-commit'

try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$env:PAPERCLIP_HOME    = 'E:\dev\zhep\.paperclip'
$env:CODEX_HOME        = 'E:\dev\zhep\.codex'
$env:npm_config_prefix = 'E:\dev\zhep\.tools\npm-global'
$env:npm_config_cache  = 'E:\dev\zhep\.tools\npm-cache'
$env:Path              = "E:\dev\zhep\.tools\npm-global;E:\Git\cmd;$env:Path"

if (-not (Test-Path "$repoDir\.env") -and (Test-Path "$repoDir\.env.example")) {
  Copy-Item "$repoDir\.env.example" "$repoDir\.env"
}

function Get-LocalPkgVersion {
  try {
    return [string]((Get-Content (Join-Path $repoDir 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version)
  } catch {
    return '0.0.0'
  }
}

$localVersion = Get-LocalPkgVersion

# ===== JANELA SPLASH ESTILO STEAM (ZHEP DEV) =====
$splash = $null
$lblStatus = $null
$lblDetail = $null
$lblVersion = $null
$barFill = $null
$barTrackWidth = 404

try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [System.Windows.Forms.Application]::EnableVisualStyles()

  $cSpace   = [System.Drawing.ColorTranslator]::FromHtml('#07080D')
  $cSurface = [System.Drawing.ColorTranslator]::FromHtml('#12131A')
  $cTrack   = [System.Drawing.ColorTranslator]::FromHtml('#1E2022')
  $cCrimson = [System.Drawing.ColorTranslator]::FromHtml('#8B1E29')
  $cRed     = [System.Drawing.ColorTranslator]::FromHtml('#E63850')
  $cPaper   = [System.Drawing.ColorTranslator]::FromHtml('#F5F4F0')
  $cQuiet   = [System.Drawing.ColorTranslator]::FromHtml('#AAA7AD')

  $splash = New-Object System.Windows.Forms.Form
  $splash.Text = 'ZHEP Studio'
  $splash.Size = New-Object System.Drawing.Size(460, 212)
  $splash.StartPosition = 'CenterScreen'
  $splash.FormBorderStyle = 'None'
  $splash.BackColor = $cSpace
  $splash.TopMost = $true
  $splash.ShowInTaskbar = $true

  $iconPath = Join-Path $repoDir 'dist\brand\zhep.ico'
  if (Test-Path $iconPath) {
    try { $splash.Icon = New-Object System.Drawing.Icon($iconPath) } catch {}
  }

  $splash.Add_Paint({
    param($sender, $e)
    $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#8B1E29'), 1)
    $e.Graphics.DrawRectangle($pen, 0, 0, $sender.Width - 1, $sender.Height - 1)
    $pen.Dispose()
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#E63850'))
    $e.Graphics.FillRectangle($brush, 0, 0, $sender.Width, 3)
    $brush.Dispose()
  })

  if (Test-Path $iconPath) {
    try {
      $pic = New-Object System.Windows.Forms.PictureBox
      $pic.Location = New-Object System.Drawing.Point(28, 28)
      $pic.Size = New-Object System.Drawing.Size(34, 34)
      $pic.SizeMode = 'StretchImage'
      $pic.BackColor = $cSpace
      $pic.Image = (New-Object System.Drawing.Icon($iconPath, 32, 32)).ToBitmap()
      $splash.Controls.Add($pic)
    } catch {}
  }

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = 'ZHEP STUDIO'
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = $cPaper
  $lblTitle.Location = New-Object System.Drawing.Point(72, 24)
  $lblTitle.AutoSize = $true
  $splash.Controls.Add($lblTitle)

  $lblSub = New-Object System.Windows.Forms.Label
  $lblSub.Text = 'ZHEP DEV · ATUALIZADOR AUTOMÁTICO'
  $lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 8, [System.Drawing.FontStyle]::Regular)
  $lblSub.ForeColor = $cQuiet
  $lblSub.Location = New-Object System.Drawing.Point(74, 49)
  $lblSub.AutoSize = $true
  $splash.Controls.Add($lblSub)

  $lblVersion = New-Object System.Windows.Forms.Label
  $lblVersion.Text = "v$localVersion"
  $lblVersion.Font = New-Object System.Drawing.Font('Consolas', 9, [System.Drawing.FontStyle]::Bold)
  $lblVersion.ForeColor = $cRed
  $lblVersion.BackColor = $cSurface
  $lblVersion.TextAlign = 'MiddleCenter'
  $lblVersion.Location = New-Object System.Drawing.Point(366, 28)
  $lblVersion.Size = New-Object System.Drawing.Size(66, 24)
  $splash.Controls.Add($lblVersion)

  $lblStatus = New-Object System.Windows.Forms.Label
  $lblStatus.Text = 'Verificando atualizações no GitHub...'
  $lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Regular)
  $lblStatus.ForeColor = $cPaper
  $lblStatus.Location = New-Object System.Drawing.Point(28, 96)
  $lblStatus.Size = New-Object System.Drawing.Size(404, 22)
  $splash.Controls.Add($lblStatus)

  $lblDetail = New-Object System.Windows.Forms.Label
  $lblDetail.Text = 'Conectando ao repositório oficial...'
  $lblDetail.Font = New-Object System.Drawing.Font('Segoe UI', 8.5, [System.Drawing.FontStyle]::Regular)
  $lblDetail.ForeColor = $cQuiet
  $lblDetail.Location = New-Object System.Drawing.Point(28, 120)
  $lblDetail.Size = New-Object System.Drawing.Size(404, 20)
  $splash.Controls.Add($lblDetail)

  $barTrack = New-Object System.Windows.Forms.Panel
  $barTrack.Location = New-Object System.Drawing.Point(28, 152)
  $barTrack.Size = New-Object System.Drawing.Size($barTrackWidth, 10)
  $barTrack.BackColor = $cTrack
  $splash.Controls.Add($barTrack)

  $barFill = New-Object System.Windows.Forms.Panel
  $barFill.Location = New-Object System.Drawing.Point(0, 0)
  $barFill.Size = New-Object System.Drawing.Size(40, 10)
  $barFill.BackColor = $cRed
  $barTrack.Controls.Add($barFill)

  $splash.Show()
  $splash.Refresh()
  [System.Windows.Forms.Application]::DoEvents()
} catch {
  $splash = $null
}

function Set-Splash {
  param([int]$Pct, [string]$Status, [string]$Detail = '')
  if ($null -eq $splash) { return }
  if ($Pct -lt 4) { $Pct = 4 }
  if ($Pct -gt 100) { $Pct = 100 }
  try {
    $lblStatus.Text = $Status
    if ($Detail -ne '') { $lblDetail.Text = $Detail }
    $barFill.Width = [int]([math]::Round(($barTrackWidth * $Pct) / 100.0))
    $splash.Refresh()
    [System.Windows.Forms.Application]::DoEvents()
  } catch {}
}

function Close-Splash {
  if ($null -eq $splash) { return }
  try {
    $splash.Close()
    $splash.Dispose()
  } catch {}
}

function Wait-Ui {
  param([int]$Ms)
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $Ms) {
    if ($null -ne $splash) { try { [System.Windows.Forms.Application]::DoEvents() } catch {} }
    Start-Sleep -Milliseconds 40
  }
}

# ===== 1. VERIFICAR E BAIXAR ATUALIZACAO (GIT + FALLBACK ZIP) =====
$updated = $false
$gitExe = if (Test-Path 'E:\Git\cmd\git.exe') { 'E:\Git\cmd\git.exe' } else { (Get-Command git -ErrorAction SilentlyContinue).Source }
$hasGitRepo = (Test-Path (Join-Path $repoDir '.git')) -and [bool]$gitExe

$localSha = ''
if (Test-Path $commitFile) {
  try { $localSha = (Get-Content $commitFile -Raw).Trim() } catch {}
}
if (-not $localSha -and $hasGitRepo) {
  try { $localSha = (& $gitExe -C $repoDir rev-parse HEAD 2>$null).Trim() } catch {}
}

if (-not $SkipUpdate) {
  Set-Splash 15 'Verificando atualizações no GitHub...' "Versão local: v$localVersion"

  $remoteSha = ''
  $remoteVersion = ''
  $headers = @{ 'User-Agent' = 'ZHEP-Studio-Updater' }

  try {
    $commitInfo = Invoke-RestMethod -Uri $commitApiUrl -Headers $headers -TimeoutSec 4
    if ($commitInfo.sha) { $remoteSha = [string]$commitInfo.sha }
  } catch {}

  try {
    $remotePkg = Invoke-RestMethod -Uri "$pkgRawUrl?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" -Headers $headers -TimeoutSec 4
    if ($remotePkg.version) { $remoteVersion = [string]$remotePkg.version }
  } catch {}

  $needsUpdate = $ForceUpdate -or ($remoteSha -and $remoteSha -ne $localSha) -or ($remoteVersion -and $remoteVersion -ne $localVersion)

  if (-not $remoteSha -and -not $remoteVersion -and -not $ForceUpdate) {
    Set-Splash 30 'Sem conexão com o GitHub — iniciando modo local...' "Versão local: v$localVersion"
  } elseif ($needsUpdate) {
    $targetLabel = if ($remoteVersion) { "v$remoteVersion" } else { 'nova versão' }
    Set-Splash 32 "Atualização disponível ($targetLabel)!" 'Baixando novidades do ZHEP Studio...'

    $syncDone = $false
    if ($hasGitRepo) {
      try {
        & $gitExe -C $repoDir fetch origin main --quiet 2>$null
        if ($LASTEXITCODE -eq 0) {
          & $gitExe -C $repoDir reset --hard origin/main --quiet 2>$null
          if ($LASTEXITCODE -eq 0) { $syncDone = $true }
        }
      } catch {}
    }

    if (-not $syncDone) {
      Set-Splash 45 "Baixando pacote oficial ($targetLabel)..." 'Transferindo arquivos atualizados do GitHub (ZIP)...'
      $tmpZip = Join-Path $env:TEMP 'zhep-studio-update.zip'
      $tmpExt = Join-Path $env:TEMP 'zhep-studio-update-ext'
      try {
        if (Test-Path $tmpExt) { Remove-Item $tmpExt -Recurse -Force -ErrorAction SilentlyContinue }
        if (Test-Path $tmpZip) { Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue }
        Invoke-WebRequest -Uri $zipUrl -Headers $headers -OutFile $tmpZip -UseBasicParsing -TimeoutSec 25
        Set-Splash 60 'Extraindo e aplicando atualização...' 'Preservando seus leads (data/) e configurações (.env)...'
        Expand-Archive -Path $tmpZip -DestinationPath $tmpExt -Force
        $srcDir = Join-Path $tmpExt 'zhephunter-main'
        if (Test-Path $srcDir) {
          & robocopy $srcDir $repoDir /E /XD .git data node_modules docs tasks /XF .env /NFL /NDL /NJH /NJS | Out-Null
          if ($LASTEXITCODE -lt 8) { $syncDone = $true }
        }
        Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
        Remove-Item $tmpExt -Recurse -Force -ErrorAction SilentlyContinue
      } catch {}
    }

    if ($syncDone) {
      $updated = $true
      if ($remoteSha) {
        try { Set-Content -Path $commitFile -Value $remoteSha -Encoding ASCII } catch {}
      }
      $localVersion = Get-LocalPkgVersion
      if ($null -ne $lblVersion) { try { $lblVersion.Text = "v$localVersion" } catch {} }
      Set-Splash 70 "Atualizado para v$localVersion!" 'Aplicando ajustes finais...'
      # Reinicia com o novo open-zhep-app.ps1 ja atualizado para aplicar melhorias do launcher imediatamente
      $selfScript = Join-Path $PSScriptRoot 'open-zhep-app.ps1'
      if (Test-Path $selfScript) {
        $relaunchArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', $selfScript, '-SkipUpdate', '-JustUpdated')
        if ($OfficeOnly) { $relaunchArgs += '-OfficeOnly' }
        if ($CubicleOnly) { $relaunchArgs += '-CubicleOnly' }
        Close-Splash
        Start-Process -FilePath 'powershell.exe' -ArgumentList $relaunchArgs -WindowStyle Hidden
        exit 0
      }
    } else {
      Set-Splash 65 'Não foi possível concluir o download agora.' 'Iniciando com a versão local instalada...'
    }
  } else {
    if ($remoteSha -and -not (Test-Path $commitFile)) {
      try { Set-Content -Path $commitFile -Value $remoteSha -Encoding ASCII } catch {}
    }
    Set-Splash 65 "Tudo atualizado (v$localVersion)!" 'Preparando serviços locais...'
  }
} else {
  if ($JustUpdated) { $updated = $true }
  Set-Splash 55 "Iniciando ZHEP Studio v$localVersion..." $(if ($JustUpdated) { 'Aplicando atualização recém-baixada...' } else { 'Verificação de atualização pulada.' })
}

# ===== 2. LIMPAR ICONES EXTRAS DA AREA DE TRABALHO =====
$needShortcutClean = $updated
if (-not $needShortcutClean) {
  try {
    $wshCheck = New-Object -ComObject WScript.Shell
    $deskDirs = @($wshCheck.SpecialFolders.Item('Desktop'), [Environment]::GetFolderPath('Desktop')) | Where-Object { $_ } | Select-Object -Unique
    foreach ($d in $deskDirs) {
      foreach ($old in @('ZHEP Office (Pixel Art).lnk', 'Atualizar ZHEP Studio.lnk', 'Conectar Agentes ZHEP.lnk')) {
        if (Test-Path (Join-Path $d $old)) { $needShortcutClean = $true }
      }
    }
  } catch {}
}
if ($needShortcutClean) {
  Set-Splash 74 'Organizando atalho único na Área de Trabalho...' 'Removendo ícones antigos extras...'
  $shortcutScript = Join-Path $PSScriptRoot 'install-desktop-shortcut.ps1'
  if (Test-Path $shortcutScript) { & $shortcutScript 2>$null | Out-Null }
}

# ===== 3. GARANTIR SERVIDOR NA VERSAO MAIS RECENTE =====
Set-Splash 82 "Verificando servidor local (porta $port)..." "Versão esperada: v$localVersion"
$pkgVersion = Get-LocalPkgVersion
$runningVersion = ''
$hunterUp = $false
try {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 1
  if ($health.ok) {
    $hunterUp = $true
    $runningVersion = [string]$health.version
  }
} catch {}

if ($hunterUp -and ($updated -or ($pkgVersion -and $runningVersion -ne $pkgVersion))) {
  Set-Splash 86 'Reiniciando servidor para aplicar nova versão...' "Substituindo instância antiga na porta $port..."
  try {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique |
      ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
  } catch {}
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*server.mjs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Wait-Ui 500
  $hunterUp = $false
}

# Paperclip (:3100) se instalado (em E:\dev\pc ou no PATH) e ja inicializado
$pcEntry = 'E:\dev\pc\node_modules\paperclipai\dist\index.js'
$hasPc = (Test-Path $pcEntry) -or [bool](Get-Command paperclipai -ErrorAction SilentlyContinue)
if ($hasPc -and (Test-Path "$env:PAPERCLIP_HOME\instances")) {
  $paperclipUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/health' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $paperclipUp = $true } } catch {}
  if (-not $paperclipUp) {
    if (Test-Path $pcEntry) {
      Start-Process -FilePath 'node' -ArgumentList "`"$pcEntry`"", 'run' -WindowStyle Hidden
    } else {
      Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'paperclipai run' -WindowStyle Hidden
    }
  }
}

# ZHEP Studio (:5050) — sobe ANTES do Cubicle para que /api/office/cubicle-feed ja responda no boot
if (-not $hunterUp) {
  Set-Splash 90 "Iniciando ZHEP Studio v$pkgVersion..." 'Aguardando resposta do servidor local...'
  Start-Process -FilePath 'node' -ArgumentList '--env-file-if-exists=.env', 'server.mjs' -WorkingDirectory $repoDir -WindowStyle Hidden
  for ($i = 0; $i -lt 30; $i++) {
    Wait-Ui 180
    try {
      $h = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 1
      if ($h.ok) { break }
    } catch {}
  }
}

# Cubicle Pixel Office (:3200) conectado aos 5 agentes ZHEP + Paperclip + Codex
$cubicleEntry = 'E:\dev\zhep\.tools\npm-global\node_modules\@caglarutkuguler\cubicle\bin\cubicle.js'
if ((Test-Path $cubicleEntry) -or (Get-Command cubicle -ErrorAction SilentlyContinue)) {
  $cubicleUp = $false
  try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3200/' -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $cubicleUp = $true } } catch {}
  if (-not $cubicleUp) {
    $cubArgs = @('--port', '3200', '--source', 'http://127.0.0.1:5050/api/office/cubicle-feed,paperclip,codex', '--paperclip', 'http://127.0.0.1:3100')
    if (Test-Path $cubicleEntry) {
      Start-Process -FilePath 'node' -ArgumentList (@("`"$cubicleEntry`"") + $cubArgs) -WindowStyle Hidden
    } else {
      Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', ("cubicle " + ($cubArgs -join ' ')) -WindowStyle Hidden
    }
  }
}

# ===== 4. ABRIR JANELA DESKTOP (GOOGLE CHROME EM 1o LUGAR) =====
Set-Splash 100 "Pronto! Abrindo ZHEP Studio v$pkgVersion no Chrome..." 'Bom trabalho, Pedro.'

$targetUrl = if ($CubicleOnly) {
  'http://127.0.0.1:3200/'
} elseif ($OfficeOnly) {
  "http://127.0.0.1:$port/?v=$pkgVersion#office"
} else {
  "http://127.0.0.1:$port/?v=$pkgVersion"
}

function Find-PreferredBrowser {
  $chromePaths = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
  )
  foreach ($regKey in @(
    'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe',
    'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe'
  )) {
    try {
      $regVal = (Get-ItemProperty -Path $regKey -ErrorAction SilentlyContinue).'(default)'
      if ($regVal) { $chromePaths += $regVal.Trim('"') }
    } catch {}
  }
  $chromeCmd = Get-Command chrome.exe -ErrorAction SilentlyContinue
  if ($chromeCmd -and $chromeCmd.Source) { $chromePaths += $chromeCmd.Source }

  foreach ($p in ($chromePaths | Where-Object { $_ } | Select-Object -Unique)) {
    if (Test-Path $p) { return $p }
  }

  $fallbacks = @(
    "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe",
    "$env:LocalAppData\BraveSoftware\Brave-Browser\Application\brave.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )
  foreach ($p in $fallbacks) {
    if (Test-Path $p) { return $p }
  }
  return $null
}

$browser = Find-PreferredBrowser

if ($browser) {
  Start-Process -FilePath $browser -ArgumentList "--app=$targetUrl", '--window-size=1400,880'
} else {
  Start-Process $targetUrl
}

Wait-Ui 450
Close-Splash
