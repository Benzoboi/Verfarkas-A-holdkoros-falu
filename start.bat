@echo off
chcp 65001 >nul
title Verfarkas: A holdkoros falu
cd /d "%~dp0"
echo.
echo   Szerver indul... (bezarashoz: Ctrl+C)
echo.
set PORT=4600
start "" http://localhost:4600
node server.js
pause
