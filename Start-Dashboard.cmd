@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
 echo Setup Python virtual environment and install requirements first.
 pause
 exit /b 1
)
echo CytoNex AI research dashboard: http://127.0.0.1:5055
".venv\Scripts\python.exe" server.py
pause
