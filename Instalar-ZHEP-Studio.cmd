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

echo [1/5] Baixando / atualizando codigo do GitHub...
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
    "%GIT_EXE%" -C "%TARGET_DIR%" pull --ff-only origin main
    if !errorlevel! equ 0 set "SYNC_OK=1"
  ) else (
    "%GIT_EXE%" clone "%REPO_URL%" "%TARGET_DIR%"
    if !errorlevel! equ 0 set "SYNC_OK=1"
  )
)

if "%SYNC_OK%"=="0" (
  echo       Git indisponivel ou divergente; baixando ZIP oficial do GitHub...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; $zip=Join-Path $env:TEMP 'zhephunter-main.zip'; $ext=Join-Path $env:TEMP 'zhephunter-ext'; if(Test-Path $ext){Remove-Item $ext -Recurse -Force}; Invoke-WebRequest -Uri '%ZIP_URL%' -OutFile $zip -UseBasicParsing; Expand-Archive -Path $zip -DestinationPath $ext -Force; $src=Join-Path $ext 'zhephunter-main'; if(-not(Test-Path '%TARGET_DIR%')){New-Item -ItemType Directory -Force '%TARGET_DIR%'|Out-Null}; Get-ChildItem -Path $src -Force | ForEach-Object { if($_.Name -ne '.env' -and $_.Name -ne 'data'){ Copy-Item $_.FullName (Join-Path '%TARGET_DIR%' $_.Name) -Recurse -Force } }; Remove-Item $zip -Force -ErrorAction SilentlyContinue; Remove-Item $ext -Recurse -Force -ErrorAction SilentlyContinue"
  if errorlevel 1 (
    echo.
    echo [ERRO] Nao foi possivel baixar o projeto do GitHub. Verifique sua internet.
    echo.
    pause
    exit /b 1
  )
)
echo       Codigo sincronizado em %TARGET_DIR%.
echo.

echo [2/5] Garantindo arquivo .env local...
if not exist "%TARGET_DIR%\.env" (
  if exist "%TARGET_DIR%\.env.example" (
    copy /Y "%TARGET_DIR%\.env.example" "%TARGET_DIR%\.env" >nul
    echo       Arquivo .env criado a partir de .env.example.
  )
) else (
  echo       Arquivo .env ja existe (preservado).
)
echo.

echo [3/5] Configurando disco E: e instalando Codex + Paperclip + Cubicle...
if exist "%TARGET_DIR%\scripts\setup-zhep-windows.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%\scripts\setup-zhep-windows.ps1"
  if errorlevel 1 (
    echo       [Aviso] Alguma etapa das CLIs retornou aviso, continuando instalacao do app...
  )
) else (
  echo       [Aviso] scripts\setup-zhep-windows.ps1 nao encontrado.
)
echo.

echo [4/5] Criando atalhos na Area de Trabalho com icone oficial ZHEP...
if exist "%TARGET_DIR%\scripts\install-desktop-shortcut.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%\scripts\install-desktop-shortcut.ps1"
)
echo.

echo [5/5] Abrindo ZHEP Studio em janela de aplicativo...
if exist "%TARGET_DIR%\Abrir ZHEP Studio.vbs" (
  start "" wscript.exe "%TARGET_DIR%\Abrir ZHEP Studio.vbs"
) else (
  echo       [Aviso] Abrir ZHEP Studio.vbs nao encontrado em %TARGET_DIR%.
)

echo.
echo ====================================================================
echo   CONCLUIDO! Use o atalho "ZHEP Studio" na sua Area de Trabalho.
echo ====================================================================
echo.
pause
exit /b 0
