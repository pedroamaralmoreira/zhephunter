@echo off
chcp 65001 >nul
title ZHEP DEV - Conectar Agentes (Codex + Paperclip + Cubicle)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\conectar-agentes.ps1"
exit /b %errorlevel%
