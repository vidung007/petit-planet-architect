@echo off
setlocal
cd /d "%~dp0"

echo ==============================================================
echo  Petit Planet Architect - Phase 3B Tracing-Paper Overlay
echo  Passive visual-only click-through overlay (No game hooks)
echo ==============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python 3.10+ not found on PATH. Install Python from python.org first.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo Creating isolated Python environment (.venv)...
    python -m venv .venv
)

echo Installing / verifying PySide6...
".venv\Scripts\pip.exe" install -q -r requirements.txt

set "STUDIO_URL=%~1"
if "%STUDIO_URL%"=="" (
    set /p STUDIO_URL="Enter your MacBook Studio LAN URL (e.g. http://172.20.10.2:5173): "
)

echo.
echo Launching Tracing-Paper Overlay connected to %STUDIO_URL% ...
echo Hotkeys: F8 = Lock/Unlock Click-Through | F9 = Show/Hide | F6/F7 = Opacity | Alt+Left/Right = Prev/Next Step
".venv\Scripts\python.exe" petit_planet_overlay.py --url "%STUDIO_URL%"
endlocal
