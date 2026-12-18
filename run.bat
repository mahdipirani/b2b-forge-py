@echo off
REM Quick-start script for Windows
REM Usage: run.bat

cd /d "%~dp0"

echo === B2B Extension Forge (Python) ===
echo.

REM Check python
where python >nul 2>&1
if errorlevel 1 (
  echo [X] Python not found. Please install Python 3.10+ from https://python.org
  pause
  exit /b 1
)

python --version

REM Create venv if not exists
if not exist ".venv" (
  echo [>] Creating virtual environment...
  python -m venv .venv
)

REM Activate venv
echo [>] Activating venv...
call .venv\Scripts\activate.bat

REM Install deps
echo [>] Installing dependencies...
python -m pip install -q --upgrade pip
python -m pip install -q -r requirements.txt
echo   [V] Dependencies installed

REM Start server - defaults to 0.0.0.0:8000 (accessible from internet)
set PORT=8000
set HOST=0.0.0.0
echo.
echo ==============================================
echo   B2B Extension Forge is starting
echo   -^> Local:   http://localhost:%PORT%
echo   -^> Network: http://0.0.0.0:%PORT%  (accessible from internet)
echo   -^> API:     /api/extensions, /api/build, /healthz
echo   -^> Press Ctrl+C to stop
echo ==============================================
echo.

python -m backend.app
