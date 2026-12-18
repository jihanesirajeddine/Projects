@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Installer Node.js 24 LTS puis relancer. & pause & exit /b 1)
if not exist node_modules\.bin\expo.cmd call npm.cmd ci
if errorlevel 1 (pause & exit /b 1)
call npm.cmd start
pause
