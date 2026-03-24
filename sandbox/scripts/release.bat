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
set "SKIP_BUILD=false"
set "SKIP_PUSH=false"

:parse_args
if "%~1"=="" goto :after_args
if "%~1"=="--skip-build" (
    set "SKIP_BUILD=true"
    shift
    goto :parse_args
)
if "%~1"=="--skip-push" (
    set "SKIP_PUSH=true"
    shift
    goto :parse_args
)
if "%~1"=="-h" goto :show_usage
if "%~1"=="--help" goto :show_usage
if "%~1:~0,1%"=="-" (
    echo Unknown option: %~1
    goto :show_usage
)
set "VERSION=%~1"
shift
goto :parse_args

:after_args

cd /d "%PROJECT_ROOT%"

for /f "tokens=*" %%i in ('git rev-parse --short HEAD') do set "GITHASH=%%i"
for /f "tokens=2 delims==" %%i in ('wmic os get localdatetime /value') do set "DT=%%i"
set "TIMESTAMP=%DT:~0,8%_%DT:~8,6%"

echo ==============================================
echo Eagle GCS Sandbox Release (Windows)
echo ==============================================
echo.
echo Version:      %VERSION%
echo Git hash:     %GITHASH%
echo Timestamp:    %TIMESTAMP%
echo Skip build:   %SKIP_BUILD%
echo Skip push:    %SKIP_PUSH%
echo.

if "%SKIP_PUSH%"=="false" (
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
)

if "%PAT_PACKAGES%"=="" (
    if not "%PAT%"=="" (
        set "PAT_PACKAGES=%PAT%"
    ) else (
        echo Error: PAT_PACKAGES environment variable is not set
        echo.
        echo Please set your GitHub Personal Access Token:
        echo   set PAT_PACKAGES=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
        echo.
        echo Or set PAT and it will be used for both pushing and packaging.
        exit /b 1
    )
)

if "%SKIP_BUILD%"=="false" (
    echo ==============================================
    echo Step 1/3: Building Image
    echo ==============================================
    echo.
    
    call "%SCRIPT_DIR%build.bat" %VERSION%
    if errorlevel 1 (
        echo Build failed!
        exit /b 1
    )
    
    echo.
    echo Build complete!
    echo.
) else (
    echo ==============================================
    echo Step 1/3: Skipping Build (--skip-build)
    echo ==============================================
    echo.
    
    docker image inspect "%LOCAL_IMAGE%:%VERSION%" >nul 2>&1
    if errorlevel 1 (
        echo Error: Local image %LOCAL_IMAGE%:%VERSION% not found
        echo Remove --skip-build to build the image first
        exit /b 1
    )
    
    echo Using existing image: %LOCAL_IMAGE%:%VERSION%
    echo.
)

if "%SKIP_PUSH%"=="false" (
    echo ==============================================
    echo Step 2/3: Pushing to GHCR
    echo ==============================================
    echo.
    
    call "%SCRIPT_DIR%push.bat" %VERSION%
    if errorlevel 1 (
        echo Push failed!
        exit /b 1
    )
    
    echo.
    echo Push complete!
    echo.
) else (
    echo ==============================================
    echo Step 2/3: Skipping Push (--skip-push)
    echo ==============================================
    echo.
    echo Image will not be pushed to GHCR
    echo Note: End users won't be able to pull this package
    echo.
)

echo ==============================================
echo Step 3/3: Creating Package
echo ==============================================
echo.

call "%SCRIPT_DIR%package.bat" %VERSION%
if errorlevel 1 (
    echo Package creation failed!
    exit /b 1
)

echo.
echo ==============================================
echo Release Complete!
echo ==============================================
echo.
echo Summary:
echo   Version:     %VERSION%
echo   Git hash:    %GITHASH%
echo   Image:       %IMAGE_PREFIX%/%REMOTE_IMAGE%:%VERSION%
echo.
echo Package created:
echo   Windows: %SANDBOX_DIR%\dist\eagle-gcs-sandbox-%VERSION%-windows.zip
echo.
echo To distribute:
echo   Share the Windows .zip with Windows users
echo.

exit /b 0

:show_usage
echo Usage: %~nx0 [VERSION] [OPTIONS]
echo.
echo Create a complete Eagle GCS Sandbox release: build, push, and package.
echo.
echo Arguments:
echo   VERSION          Version tag (default: latest)
echo.
echo Options:
echo   --skip-build     Skip building the image (use existing local image)
echo   --skip-push      Skip pushing to GHCR (for local testing)
echo   -h, --help       Show this help message
echo.
echo Environment variables:
echo   PAT              GitHub Personal Access Token for pushing (write:packages)
echo   PAT_PACKAGES     GitHub PAT for end-user package (read:packages)
echo                    If not set, falls back to PAT
echo.
echo Examples:
echo   %~nx0 v1.0.0                    Full release
echo   %~nx0 v1.0.0 --skip-build       Push existing image and package
echo   %~nx0 v1.0.0 --skip-push        Build and package only (local testing)
echo.
exit /b 0
