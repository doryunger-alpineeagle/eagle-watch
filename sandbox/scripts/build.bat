@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "SANDBOX_DIR=%SCRIPT_DIR%.."
set "PROJECT_ROOT=%SANDBOX_DIR%\.."

set "TAG=latest"
if not "%~1"=="" set "TAG=%~1"

echo ==============================================
echo Building Eagle GCS Sandbox Image
echo Tag: %TAG%
echo ==============================================
echo.

echo Generating configuration from version_configuration.json...
cd /d "%SANDBOX_DIR%"
python "%SCRIPT_DIR%generate_sandbox_compose.py"
if errorlevel 1 (
    echo Failed to generate configuration!
    exit /b 1
)
echo.

echo Building eaglegcs-sandbox image...
cd /d "%PROJECT_ROOT%"
docker build -t eaglegcs-sandbox:%TAG% -f "%SANDBOX_DIR%\Dockerfile" "%PROJECT_ROOT%"
if errorlevel 1 (
    echo Docker build failed!
    exit /b 1
)

echo.
echo ==============================================
echo Sandbox image built successfully!
echo ==============================================
echo.
echo Image: eaglegcs-sandbox:%TAG%
echo.
echo To start the sandbox:
echo   cd %SANDBOX_DIR%
echo   docker compose up -d
echo.
echo Built image:
docker images | findstr eaglegcs-sandbox

exit /b 0
