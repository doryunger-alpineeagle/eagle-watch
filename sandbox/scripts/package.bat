@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "SANDBOX_DIR=%SCRIPT_DIR%.."

set "VERSION=latest"
if not "%~1"=="" set "VERSION=%~1"

set "OUTPUT_DIR=%SANDBOX_DIR%\dist"
set "PACKAGE_NAME=eagle-gcs-sandbox-%VERSION%"

echo ==============================================
echo Packaging Eagle GCS Sandbox
echo Version: %VERSION%
echo ==============================================
echo.

if not exist "%OUTPUT_DIR%" mkdir "%OUTPUT_DIR%"
if exist "%OUTPUT_DIR%\%PACKAGE_NAME%" rmdir /s /q "%OUTPUT_DIR%\%PACKAGE_NAME%"
mkdir "%OUTPUT_DIR%\%PACKAGE_NAME%"

echo Copying runtime files...

copy "%SANDBOX_DIR%\context\README.md" "%OUTPUT_DIR%\%PACKAGE_NAME%\README.md" >nul
xcopy /e /i /q "%SANDBOX_DIR%\scenarios" "%OUTPUT_DIR%\%PACKAGE_NAME%\scenarios"
mkdir "%OUTPUT_DIR%\%PACKAGE_NAME%\config"
copy "%SANDBOX_DIR%\config\version_configuration.json" "%OUTPUT_DIR%\%PACKAGE_NAME%\config\" >nul
copy "%SANDBOX_DIR%\config\injection_presets.json" "%OUTPUT_DIR%\%PACKAGE_NAME%\config\" >nul

if "%PAT_PACKAGES%"=="" (
    echo Error: PAT_PACKAGES environment variable is not set
    echo.
    echo Please set your GitHub Personal Access Token before running this script:
    echo   set PAT_PACKAGES=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
    echo.
    echo Generate a token at: https://github.com/settings/tokens
    echo Required permissions: read:packages
    exit /b 1
)

echo Creating .env file...
(
echo # Eagle GCS Sandbox Environment Configuration
echo # All values below can be customized - defaults are already set in docker-compose.yml
echo # Note: PAT_PACKAGES is embedded in setup.bat during packaging
echo.
echo # ============================================
echo # Scenario Configuration
echo # ============================================
echo # SCENARIO=basic_single_uav
echo # PLAYBACK_SPEED=1.0
echo # LOOP=true
echo.
echo # ============================================
echo # Port Configuration
echo # ============================================
echo # FE_PORT=3001
echo # GUI_WEB_PORT=3002
echo # WS_PORT=8765
) > "%OUTPUT_DIR%\%PACKAGE_NAME%\.env"

set "REGISTRY=ghcr.io"
set "ORG=alpine-eagle"

echo Generating docker-compose.yml from version_configuration.json...
cd /d "%SANDBOX_DIR%"
python scripts\generate_sandbox_compose.py
if errorlevel 1 (
    echo Failed to generate docker-compose.yml!
    exit /b 1
)

echo Processing docker-compose.yml...
powershell -Command "(Get-Content '%SANDBOX_DIR%\docker-compose.yml') -replace 'image: eaglegcs-sandbox:latest', 'image: %REGISTRY%/%ORG%/ew-sandbox:%VERSION%' | Set-Content '%OUTPUT_DIR%\%PACKAGE_NAME%\docker-compose.yml'"

echo Creating setup.bat...
(
echo @echo off
echo setlocal
echo.
echo REM Token injected during packaging
echo set "PAT_PACKAGES=%PAT_PACKAGES%"
echo.
echo echo ==============================================
echo echo Eagle GCS Sandbox Setup
echo echo ==============================================
echo echo.
echo.
echo where docker ^>nul 2^>^&1
echo if errorlevel 1 ^(
echo     echo Error: Docker is not installed
echo     exit /b 1
echo ^)
echo.
echo echo Authenticating with GitHub Container Registry...
echo REM Use PowerShell for reliable stdin piping on Windows
echo powershell -Command "Write-Output '%%PAT_PACKAGES%%' ^| docker login ghcr.io -u _ --password-stdin"
echo if errorlevel 1 ^(
echo     echo Login failed!
echo     exit /b 1
echo ^)
echo.
echo echo.
echo echo Pulling Docker image...
echo docker compose pull
echo if errorlevel 1 ^(
echo     echo Pull failed!
echo     exit /b 1
echo ^)
echo.
echo echo.
echo echo ==============================================
echo echo Setup complete!
echo echo ==============================================
echo echo.
echo echo To start the sandbox: start.bat
echo echo To view logs: docker compose logs -f
echo echo To stop: stop.bat
echo echo.
echo echo Open http://localhost:3001 in your browser
echo echo.
) > "%OUTPUT_DIR%\%PACKAGE_NAME%\setup.bat"

echo Creating start.bat...
(
echo @echo off
echo setlocal EnableDelayedExpansion
echo.
echo echo ==============================================
echo echo Starting Eagle GCS Sandbox
echo echo ==============================================
echo echo.
echo.
echo docker compose up -d
echo if errorlevel 1 ^(
echo     echo Failed to start sandbox!
echo     exit /b 1
echo ^)
echo.
echo timeout /t 2 /nobreak ^>nul
echo.
echo REM Get container name
echo for /f "tokens=*" %%%%i in ^('docker compose ps --format "{{.Name}}" 2^^^>nul'^) do ^(
echo     set "CONTAINER_NAME=%%%%i"
echo     goto :got_container
echo ^)
echo :got_container
echo if not defined CONTAINER_NAME set "CONTAINER_NAME=eaglegcs-sandbox"
echo.
echo echo.
echo echo ==============================================
echo echo Sandbox started successfully!
echo echo ==============================================
echo echo.
echo echo Frontend URL: http://localhost:3001
echo echo.
echo.
echo if defined SANDBOX_NO_GUI goto :skip_gui
echo.
echo echo Opening browser...
echo start "" http://localhost:3001
echo echo   Frontend: http://localhost:3001
echo echo.
echo echo Waiting for frontend to connect...
echo.
echo set WAITED=0
echo :wait_loop
echo if ^^!WAITED^^! GEQ 120 goto :wait_timeout
echo for /f "tokens=*" %%%%c in ^('docker exec %%CONTAINER_NAME%% redis-cli GET "sandbox:frontend_connected" 2^^^>nul'^) do set "CONNECTED=%%%%c"
echo if "^^!CONNECTED^^!"=="1" goto :open_control
echo timeout /t 1 /nobreak ^^^>nul
echo set /a WAITED+=1
echo goto :wait_loop
echo.
echo :wait_timeout
echo echo   Timeout waiting for frontend connection.
echo echo   Open control panel manually at http://localhost:3002
echo goto :skip_gui
echo.
echo :open_control
echo echo Frontend connected^^! Opening control panel...
echo timeout /t 1 /nobreak ^^^>nul
echo.
echo REM Try Chrome app mode first
echo where chrome ^^^>nul 2^^^>^^^&1
echo if not errorlevel 1 ^(
echo     start "" chrome --app=http://localhost:3002 --window-size=340,520
echo     goto :gui_done
echo ^)
echo.
echo REM Try Edge app mode
echo where msedge ^^^>nul 2^^^>^^^&1
echo if not errorlevel 1 ^(
echo     start "" msedge --app=http://localhost:3002 --window-size=340,520
echo     goto :gui_done
echo ^)
echo.
echo REM Fallback to default browser
echo start "" http://localhost:3002
echo.
echo :gui_done
echo echo   Control Panel: http://localhost:3002
echo echo.
echo.
echo :skip_gui
echo.
echo echo To view logs: docker compose logs -f
echo echo To stop: stop.bat
echo echo.
) > "%OUTPUT_DIR%\%PACKAGE_NAME%\start.bat"

echo Creating stop.bat...
(
echo @echo off
echo setlocal
echo.
echo echo Stopping Eagle GCS Sandbox...
echo.
echo docker compose down
echo.
echo echo Sandbox stopped
) > "%OUTPUT_DIR%\%PACKAGE_NAME%\stop.bat"

echo Creating launch.bat...
(
echo @echo off
echo setlocal
echo.
echo echo ==============================================
echo echo Launching Eagle GCS Sandbox
echo echo ==============================================
echo echo.
echo.
echo if exist setup.bat ^(
echo     echo Running setup...
echo     call setup.bat
echo     if errorlevel 1 exit /b 1
echo     echo.
echo ^)
echo.
echo if exist start.bat ^(
echo     echo Starting sandbox...
echo     call start.bat
echo     if errorlevel 1 exit /b 1
echo ^)
) > "%OUTPUT_DIR%\%PACKAGE_NAME%\launch.bat"

set "WINDOWS_PACKAGE=%PACKAGE_NAME%-windows"

echo Creating Windows package structure...
mkdir "%OUTPUT_DIR%\%WINDOWS_PACKAGE%"
xcopy /e /i /q "%OUTPUT_DIR%\%PACKAGE_NAME%\scenarios" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\scenarios"
xcopy /e /i /q "%OUTPUT_DIR%\%PACKAGE_NAME%\config" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\config"

REM Copy Windows-specific README if it exists, otherwise use generic README
if exist "%SANDBOX_DIR%\docs\README-WINDOWS.txt" (
    copy "%SANDBOX_DIR%\docs\README-WINDOWS.txt" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\README.txt" >nul
) else (
    copy "%OUTPUT_DIR%\%PACKAGE_NAME%\README.md" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
)
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\docker-compose.yml" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\.env" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\setup.bat" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\start.bat" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\stop.bat" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul
copy "%OUTPUT_DIR%\%PACKAGE_NAME%\launch.bat" "%OUTPUT_DIR%\%WINDOWS_PACKAGE%\" >nul

echo Creating Windows package (.zip)...
cd /d "%OUTPUT_DIR%"
powershell -Command "Compress-Archive -Path '%WINDOWS_PACKAGE%' -DestinationPath '%WINDOWS_PACKAGE%.zip' -Force"
if errorlevel 1 (
    echo Failed to create zip archive!
    exit /b 1
)

rmdir /s /q "%OUTPUT_DIR%\%PACKAGE_NAME%"
rmdir /s /q "%OUTPUT_DIR%\%WINDOWS_PACKAGE%"

echo.
echo ==============================================
echo Package created successfully!
echo ==============================================
echo.
echo Package location: %OUTPUT_DIR%\%WINDOWS_PACKAGE%.zip
echo.
echo End users can:
echo   1. Extract the zip file
echo   2. Run setup.bat
echo   3. Run start.bat
echo   4. Or use launch.bat (does all steps)
echo.

exit /b 0
