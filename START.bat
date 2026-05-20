@echo off
title Smart Attendance System - Launcher
color 0A

echo.
echo  ================================================
echo     SMART ATTENDANCE SYSTEM
echo     Production Launcher
echo  ================================================
echo.

REM ================================================
REM STEP 0: Kill anything on ports 8000 and 5173
REM ================================================
echo [CLEANUP] Stopping old processes...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":8000" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":5173" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)
timeout /t 2 /nobreak >nul
echo [OK] Ports cleared.

REM ================================================
REM STEP 1: Check prerequisites
REM ================================================
echo.
echo [CHECK] Verifying prerequisites...

where python >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Python not found! Install Python 3.10+
    pause
    exit /b 1
)
echo   [OK] Python found

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js not found! Install Node.js 18+
    pause
    exit /b 1
)
echo   [OK] Node.js found

REM ================================================
REM STEP 2: Ensure Python venv exists
REM ================================================
echo.
echo [STEP 1/3] Preparing Python Backend...

if not exist "%~dp0backend\venv\Scripts\python.exe" (
    echo   Creating virtual environment...
    python -m venv "%~dp0backend\venv"
    echo   Installing Python dependencies...
    call "%~dp0backend\venv\Scripts\pip.exe" install -r "%~dp0backend\requirements.txt" 2>nul
    call "%~dp0backend\venv\Scripts\pip.exe" install openai-whisper resemblyzer librosa imageio-ffmpeg 2>nul
)
echo   [OK] Python environment ready.

REM ================================================
REM STEP 3: Ensure frontend node_modules exist
REM ================================================
echo.
echo [STEP 2/3] Preparing Frontend...

if not exist "%~dp0frontend\node_modules" (
    echo   Installing frontend dependencies...
    pushd "%~dp0frontend"
    call npm install
    popd
)
echo   [OK] Frontend dependencies ready.

REM ================================================
REM STEP 4: Launch Backend in a new window
REM ================================================
echo.
echo [STEP 3/3] Launching servers...

start "OREVO Backend [8000]" cmd /k "cd /d "%~dp0backend" && call venv\Scripts\activate.bat && python main.py"

echo   [OK] Backend starting on http://localhost:8000
echo   Waiting for backend to load AI models (this may take a moment)...
timeout /t 8 /nobreak >nul

REM ================================================
REM STEP 5: Launch Frontend in a new window
REM ================================================
start "OREVO Frontend [5173]" cmd /k "cd /d "%~dp0frontend" && npm run dev -- --host --port 5173"

echo   [OK] Frontend starting on http://localhost:5173
timeout /t 4 /nobreak >nul

REM ================================================
REM STEP 6: Open browser
REM ================================================
echo.
echo Opening browser...
start "" http://localhost:5173

REM ================================================
REM DONE
REM ================================================
echo.
echo  ================================================
echo     ALL SERVICES STARTED SUCCESSFULLY!
echo  ================================================
echo.
echo   Frontend UI:  http://localhost:5173
echo   Backend API:  http://localhost:8000
echo   API Docs:     http://localhost:8000/docs
echo.
echo   Admin Login:  admin / admin123
echo.
echo   To stop: Close the [OREVO Backend] and
echo            [OREVO Frontend] terminal windows.
echo  ================================================
echo.
pause
