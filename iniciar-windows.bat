@echo off
title Painel da TV - Global Care
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Node.js nao esta instalado neste computador.
  echo  Baixe e instale a versao LTS em https://nodejs.org e rode este arquivo de novo.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Instalando pela primeira vez, aguarde...
  call npm install --omit=dev
)

:loop
node server.js
echo.
echo O painel parou. Reiniciando em 5 segundos...
timeout /t 5 /nobreak >nul
goto loop
