@echo off
echo ========================================
echo   Anime Themes Rating Website Starter
echo ========================================
echo.

:: Change to the script's directory
cd /d "%~dp0"

:: Check if Node.js is installed
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js is not installed or not in PATH!
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] Checking dependencies...
echo.

:: Install root dependencies if node_modules doesn't exist
if not exist "node_modules" (
    echo Installing root dependencies...
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Failed to install root dependencies!
        pause
        exit /b 1
    )
)

:: Install backend dependencies if node_modules doesn't exist
if not exist "backend\node_modules" (
    echo Installing backend dependencies...
    cd backend
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Failed to install backend dependencies!
        pause
        exit /b 1
    )
    cd ..
)

:: Install frontend dependencies if node_modules doesn't exist
if not exist "frontend\node_modules" (
    echo Installing frontend dependencies...
    cd frontend
    call npm install
    if %ERRORLEVEL% NEQ 0 (
        echo ERROR: Failed to install frontend dependencies!
        pause
        exit /b 1
    )
    cd ..
)

echo.
echo [2/4] Dependencies installed!
echo.
echo [3/4] Starting backend server...
start "Anime Themes - Backend Server" cmd /k "cd /d %~dp0backend && npm run dev"

:: Wait a moment for backend to start
timeout /t 3 /nobreak >nul

echo [4/4] Starting frontend server...
start "Anime Themes - Frontend Server" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo ========================================
echo   Servers are starting up!
echo ========================================
echo.
echo Backend:  http://localhost:3001
echo Frontend: http://localhost:3000
echo.
echo Two windows have opened - one for backend, one for frontend.
echo The website will be available at http://localhost:3000
echo once the frontend finishes compiling (about 30-60 seconds).
echo.
echo To stop the servers, close the two server windows.
echo.
pause

