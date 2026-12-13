@echo off
setlocal
cd /d "%~dp0"

echo ==============================================================
echo  Petit Planet Architect - Phase 3B Tracing-Paper Overlay
echo  Passive visual-only click-through overlay (No game hooks)
echo ==============================================================
echo.

REM Detect a real Python 3 interpreter (avoids the fake Windows Store python.exe stub)
set "PY_CMD="
py -3 -c "import sys" >nul 2>nul
if not errorlevel 1 set "PY_CMD=py -3"
if not defined PY_CMD python -c "import sys" >nul 2>nul && set "PY_CMD=python"

if not defined PY_CMD (
    echo [ERROR] Real Python 3.10+ not found.
    echo Install Python from https://www.python.org/downloads/ and check "Add python.exe to PATH".
    echo.
    pause
    exit /b 1
)

if not exist "petit_planet_overlay.py" (
    echo [ERROR] petit_planet_overlay.py is missing from this folder.
    echo Make sure petit_planet_overlay.py, homography.py, requirements.txt, and run_overlay.bat are together.
    echo.
    pause
    exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
    echo Creating isolated Python environment in .venv ...
    %PY_CMD% -m venv .venv
    if errorlevel 1 goto :venv_err
)

echo Installing / verifying PySide6...
".venv\Scripts\pip.exe" install -r requirements.txt
if errorlevel 1 goto :pip_err

set "STUDIO_URL=%~1"
if "%STUDIO_URL%"=="" set /p STUDIO_URL="Enter MacBook Studio URL, e.g. http://10.0.0.3:5173/companion : "

echo.
echo Launching Tracing-Paper Overlay connected to %STUDIO_URL% ...
echo Hotkeys: F8 Lock/Unlock Click-Through / F9 Show/Hide / F6-F7 Opacity / Alt+Left-Right Step
".venv\Scripts\python.exe" petit_planet_overlay.py --url "%STUDIO_URL%"
if errorlevel 1 goto :run_err
endlocal
exit /b 0

:venv_err
echo [ERROR] Failed to create .venv.
pause
exit /b 1

:pip_err
echo [ERROR] Failed to install PySide6 from requirements.txt.
pause
exit /b 1

:run_err
echo.
echo [ERROR] Overlay exited with error code %errorlevel%.
pause
exit /b 1
