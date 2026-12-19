@echo off
cd /d "%~dp0"
python demo_pc.py
if errorlevel 1 py demo_pc.py
pause
