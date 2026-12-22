@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
title ZHEP DEV - Instalador e Atualizador 1-Clique
color 0F

set "BASE_DIR=E:\dev\zhep"
set "TARGET_DIR=E:\dev\zhep\zhephunter"
set "GIT_EXE=E:\Git\cmd\git.exe"
set "REPO_URL=https://github.com/pedroamaralmoreira/zhephunter.git"
set "ZIP_URL=https://github.com/pedroamaralmoreira/zhephunter/archive/refs/heads/main.zip"

echo.
echo ====================================================================
echo   ZHEP DEV  -  INSTALADOR E ATUALIZADOR 1-CLIQUE (DISCO E:)
echo ====================================================================
echo   Pasta alvo: %TARGET_DIR%
echo.

if not exist "%BASE_DIR%" mkdir "%BASE_DIR%"

echo [1/6] Encerrando instancia antiga do ZHEP Radar (se houver)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Get-NetTCPConnection -LocalPort 5050 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } } catch {}; Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*server.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo       OK.
echo.

echo [2/6] Baixando / atualizando codigo do GitHub...
set "SYNC_OK=0"

if not exist "%GIT_EXE%" (
  for /f "delims=" %%G in ('where git 2^>nul') do (
    if not defined FOUND_GIT set "FOUND_GIT=%%G"
  )
  if defined FOUND_GIT set "GIT_EXE=!FOUND_GIT!"
)

if exist "%GIT_EXE%" (
  echo       Usando Git: %GIT_EXE%
  if exist "%TARGET_DIR%\.git" (
    "%GIT_EXE%" -C "%TARGET_DIR%" fetch origin main
    "%GIT_EXE%" -C "%TARGET_DIR%" reset --hard origin/main
    if !errorlevel! equ 0 set "SYNC_OK=1"
  ) else (
    "%GIT_EXE%" clone "%REPO_URL%" "%TARGET_DIR%"
    if !errorlevel! equ 0 set "SYNC_OK=1"
  )
)

if "%SYNC_OK%"=="0" (
  echo       Git indisponivel ou com conflito local; atualizando via ZIP oficial do GitHub...
  set "TMP_ZIP=%TEMP%\zhephunter-main.zip"
  set "TMP_EXT=%TEMP%\zhephunter-ext"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; if(Test-Path $env:TMP_EXT){Remove-Item $env:TMP_EXT -Recurse -Force}; Invoke-WebRequest -Uri '%ZIP_URL%' -OutFile $env:TMP_ZIP -UseBasicParsing; Expand-Archive -Path $env:TMP_ZIP -DestinationPath $env:TMP_EXT -Force"
  if errorlevel 1 (
    echo [ERRO] Falha ao baixar ZIP do GitHub. Verifique sua internet.
    pause
    exit /b 1
  )
  if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"
  robocopy "%TMP_EXT%\zhephunter-main" "%TARGET_DIR%" /E /XD .git data /XF .env /NFL /NDL /NJH /NJS >nul
  if !errorlevel! geq 8 (
    echo [ERRO] Falha ao copiar arquivos atualizados para %TARGET_DIR%.
    pause
    exit /b 1
  )
  del /Q "%TMP_ZIP%" 2>nul
  rmdir /S /Q "%TMP_EXT%" 2>nul
)
echo       Codigo sincronizado em %TARGET_DIR%.
echo.

echo [3/6] Garantindo arquivo .env local...
if not exist "%TARGET_DIR%\.env" (
  if exist "%TARGET_DIR%\.env.example" (
    copy /Y "%TARGET_DIR%\.env.example" "%TARGET_DIR%\.env" >nul
    echo       Arquivo .env criado.
  )
) else (
  echo       Arquivo .env preservado.
)
echo.

echo [4/6] Configurando disco E: e instalando Codex + Paperclip + Cubicle...
if exist "%TARGET_DIR%\scripts\setup-zhep-windows.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%\scripts\setup-zhep-windows.ps1"
) else (
  echo       [ERRO] scripts\setup-zhep-windows.ps1 nao encontrado em %TARGET_DIR%!
)
echo.

echo [5/6] Verificando / criando atalhos na Area de Trabalho...
if exist "%TARGET_DIR%\scripts\install-desktop-shortcut.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%\scripts\install-desktop-shortcut.ps1"
) else (
  echo       [ERRO] scripts\install-desktop-shortcut.ps1 nao encontrado em %TARGET_DIR%!
)
echo.

echo [6/6] Abrindo ZHEP Studio em janela de aplicativo...
if exist "%TARGET_DIR%\Abrir ZHEP Studio.vbs" (
  start "" wscript.exe "%TARGET_DIR%\Abrir ZHEP Studio.vbs"
) else (
  echo       [ERRO] Abrir ZHEP Studio.vbs nao encontrado em %TARGET_DIR%!
)

echo.
echo ====================================================================
echo   CONCLUIDO! Procure o icone "ZHEP Studio" na sua Area de Trabalho.
echo ====================================================================
echo.
pause
exit /b 0
