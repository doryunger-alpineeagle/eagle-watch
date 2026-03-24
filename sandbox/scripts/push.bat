@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "SANDBOX_DIR=%SCRIPT_DIR%.."
set "PROJECT_ROOT=%SANDBOX_DIR%\.."

set "GITHUB_ORG=alpine-eagle"
set "REGISTRY=ghcr.io"
set "IMAGE_PREFIX=%REGISTRY%/%GITHUB_ORG%"
set "LOCAL_IMAGE=eaglegcs-sandbox"
set "REMOTE_IMAGE=ew-sandbox"

set "VERSION=latest"
if not "%~1"=="" set "VERSION=%~1"

cd /d "%PROJECT_ROOT%"
for /f "tokens=*" %%i in ('git rev-parse --short HEAD') do set "GITHASH=%%i"
for /f "tokens=2 delims==" %%i in ('wmic os get localdatetime /value') do set "DT=%%i"
set "TIMESTAMP=%DT:~0,8%_%DT:~8,6%"

echo ==============================================
echo Pushing Eagle GCS Sandbox to GHCR
echo ==============================================
echo.
echo Local image:  %LOCAL_IMAGE%:%VERSION%
echo Remote:       %IMAGE_PREFIX%/%REMOTE_IMAGE%
echo Git hash:     %GITHASH%
echo Timestamp:    %TIMESTAMP%
echo.

if "%PAT%"=="" (
    echo Error: PAT environment variable is not set
    echo.
    echo Please set your GitHub Personal Access Token:
    echo   set PAT=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
    echo.
    echo Generate a token at: https://github.com/settings/tokens
    echo Required permissions: write:packages
    exit /b 1
)

docker image inspect "%LOCAL_IMAGE%:%VERSION%" >nul 2>&1
if errorlevel 1 (
    echo Error: Local image %LOCAL_IMAGE%:%VERSION% not found
    echo.
    echo Build it first with:
    echo   build.bat %VERSION%
    exit /b 1
)

echo Logging in to GitHub Container Registry...
powershell -Command "Write-Output '%PAT%' | docker login ghcr.io -u _ --password-stdin"
if errorlevel 1 (
    echo Login failed!
    exit /b 1
)

echo.
echo Tagging image...

docker tag "%LOCAL_IMAGE%:%VERSION%" "%IMAGE_PREFIX%/%REMOTE_IMAGE%:latest"
docker tag "%LOCAL_IMAGE%:%VERSION%" "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%GITHASH%"
docker tag "%LOCAL_IMAGE%:%VERSION%" "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%TIMESTAMP%"

if not "%VERSION%"=="latest" (
    docker tag "%LOCAL_IMAGE%:%VERSION%" "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%VERSION%"
)

echo Pushing to GHCR...

docker push "%IMAGE_PREFIX%/%REMOTE_IMAGE%:latest"
if errorlevel 1 (
    echo Push failed!
    exit /b 1
)
docker push "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%GITHASH%"
docker push "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%TIMESTAMP%"

if not "%VERSION%"=="latest" (
    docker push "%IMAGE_PREFIX%/%REMOTE_IMAGE%:%VERSION%"
)

echo.
echo ==============================================
echo Push complete!
echo ==============================================
echo.
echo Image pushed to:
echo   - %IMAGE_PREFIX%/%REMOTE_IMAGE%:latest
echo   - %IMAGE_PREFIX%/%REMOTE_IMAGE%:%GITHASH%
echo   - %IMAGE_PREFIX%/%REMOTE_IMAGE%:%TIMESTAMP%
if not "%VERSION%"=="latest" (
    echo   - %IMAGE_PREFIX%/%REMOTE_IMAGE%:%VERSION%
)
echo.

exit /b 0
