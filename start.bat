@echo off
title SRMAP Graduate Outcomes Website
echo ================================================
echo   SRMAP Graduate Outcomes - Starting Website
echo ================================================
echo.

echo [1/2] Starting Backend API on http://localhost:5000 ...
start "Backend API" cmd /k "cd /d "%~dp0backend" && npm run dev"

echo Waiting for backend to initialize...
timeout /t 4 /nobreak > nul

echo [2/2] Starting Frontend on http://localhost:5173 ...
start "Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo ================================================
echo   Both servers are starting up!
echo   Website: http://localhost:5173
echo   API Docs: http://localhost:5000/api-docs
echo ================================================
echo.
echo You can close this window. The two server
echo windows must stay open while using the site.
echo.
pause
