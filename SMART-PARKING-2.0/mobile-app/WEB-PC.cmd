@echo off
cd /d "%~dp0"
if not exist node_modules\expo\package.json (
 call npm.cmd ci
 if errorlevel 1 goto fin
)
call npm.cmd run web
:fin
pause
