#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

VERSION=${1:-latest}
OUTPUT_DIR="${SANDBOX_DIR}/dist"
PACKAGE_NAME="eagle-gcs-sandbox-${VERSION}"

echo "=============================================="
echo "Packaging Eagle GCS Sandbox"
echo "Version: ${VERSION}"
echo "=============================================="
echo ""

mkdir -p "${OUTPUT_DIR}"
rm -rf "${OUTPUT_DIR}/${PACKAGE_NAME}"
mkdir -p "${OUTPUT_DIR}/${PACKAGE_NAME}"

echo "Copying runtime files..."

cp "${SANDBOX_DIR}/context/README.md" "${OUTPUT_DIR}/${PACKAGE_NAME}/README.md"
cp -r "${SANDBOX_DIR}/scenarios" "${OUTPUT_DIR}/${PACKAGE_NAME}/"
mkdir -p "${OUTPUT_DIR}/${PACKAGE_NAME}/config"
cp "${SANDBOX_DIR}/config/version_configuration.json" "${OUTPUT_DIR}/${PACKAGE_NAME}/config/"
cp "${SANDBOX_DIR}/config/injection_presets.json" "${OUTPUT_DIR}/${PACKAGE_NAME}/config/"

if [ -z "${PAT_PACKAGES:-}" ]; then
    echo "Error: PAT_PACKAGES environment variable is not set"
    echo ""
    echo "Please set your GitHub Personal Access Token before running this script:"
    echo "  export PAT_PACKAGES=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
    echo ""
    echo "Generate a token at: https://github.com/settings/tokens"
    echo "Required permissions: read:packages"
    exit 1
fi

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/.env" << EOF
# EagleWatch Sandbox Environment Configuration
# PAT_PACKAGES is set by setup.sh during first run

# ============================================
# Version Manager Configuration
# ============================================
# VERSION_MANAGER_PORT=3003

# ============================================
# Sandbox Port Configuration (used by sandbox containers)
# ============================================
# SANDBOX_FRONTEND_PORT=3001
# SANDBOX_CONTROLLER_PORT=3002
# SANDBOX_WS_PORT=8765
EOF

REGISTRY=${REGISTRY:-ghcr.io}
ORG=${ORG:-alpine-eagle}
PROJECT_ROOT="$(dirname "$SANDBOX_DIR")"
VM_IMAGE="${REGISTRY}/${ORG}/ew-sandbox-manager:${VERSION}"

echo "Generating sandbox docker-compose.yml from version_configuration.json..."
cd "${SANDBOX_DIR}"
python3 scripts/generate_sandbox_compose.py

mkdir -p "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox"
cp "${SANDBOX_DIR}/.env" "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/.env"

sed -e "s|\${SANDBOX_IMAGE:-eaglegcs-sandbox:latest}|${REGISTRY}/${ORG}/ew-sandbox:${VERSION}|" \
    -e "s|\${SANDBOX_NODE_IMAGE:-eaglegcs-sandbox-node:latest}|${REGISTRY}/${ORG}/ew-sandbox-node:${VERSION}|" \
    "${SANDBOX_DIR}/docker-compose.yml" > "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/docker-compose.yml"

awk '
    /^[[:space:]]*build:/ { in_build=1; next }
    in_build && /^[[:space:]]*[a-zA-Z_-]+:/ && !/^[[:space:]]*(context|dockerfile|args):/ { in_build=0 }
    in_build && /^[[:space:]]*(context|dockerfile|args):/ { next }
    in_build && /^[[:space:]]{6,}/ { next }
    !in_build { print }
' "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/docker-compose.yml" > "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/docker-compose.tmp"
mv "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/docker-compose.tmp" "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/docker-compose.yml"

echo "Generating version manager docker-compose.yml..."
cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/docker-compose.yml" << VMEOF
services:
  sandbox-manager:
    image: ${VM_IMAGE}
    container_name: eaglegcs-sandbox-manager
    restart: unless-stopped
    network_mode: host
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./sandbox/docker-compose.yml:/app/sandbox/docker-compose.yml:ro
      - ./sandbox/.env:/app/sandbox/.env:ro
      - ./sandbox/scenarios:/app/sandbox/scenarios:ro
      - ./sandbox/config:/app/sandbox/config:ro
    environment:
      REGISTRY: ${REGISTRY}/${ORG}
      PAT_PACKAGES: \${PAT_PACKAGES:-}
      SANDBOX_COMPOSE_FILE: /app/sandbox/docker-compose.yml
      SANDBOX_HOST_DIR: \${SANDBOX_HOST_DIR:-}
      VERSION_MANAGER_PORT: \${VERSION_MANAGER_PORT:-3003}
      SANDBOX_FRONTEND_PORT: \${SANDBOX_FRONTEND_PORT:-3001}
      SANDBOX_CONTROLLER_PORT: \${SANDBOX_CONTROLLER_PORT:-3002}
      SANDBOX_WS_PORT: \${SANDBOX_WS_PORT:-8765}
VMEOF

mv "${OUTPUT_DIR}/${PACKAGE_NAME}/scenarios" "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/scenarios"
mv "${OUTPUT_DIR}/${PACKAGE_NAME}/config" "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox/config"

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/setup.sh" << EOF
#!/bin/bash
#
# Setup EagleWatch Sandbox Version Manager
# Authenticates with registry and pulls the version manager image.
# Sandbox images are pulled on-demand via the Version Manager UI.
#

set -euo pipefail

SCRIPT_DIR="\$(cd "\$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
cd "\$SCRIPT_DIR"

PAT_PACKAGES="${PAT_PACKAGES}"

echo "=============================================="
echo "EagleWatch Sandbox Setup"
echo "=============================================="
echo ""

if ! command -v docker &> /dev/null; then
    echo "Error: Docker is not installed"
    exit 1
fi

echo "Authenticating with GitHub Container Registry..."
echo "\${PAT_PACKAGES}" | docker login ghcr.io -u _ --password-stdin

echo ""
echo "Pulling Version Manager image..."
docker compose pull

echo ""
echo "Saving PAT_PACKAGES for runtime use..."
grep -q "^PAT_PACKAGES=" .env 2>/dev/null && sed -i "s|^PAT_PACKAGES=.*|PAT_PACKAGES=\${PAT_PACKAGES}|" .env || echo "PAT_PACKAGES=\${PAT_PACKAGES}" >> .env

echo ""
echo "=============================================="
echo "Setup complete!"
echo "=============================================="
echo ""
echo "To start: ./start.sh"
echo "To stop:  ./stop.sh"
echo ""
echo "Open http://localhost:3003 in your browser"
echo ""
EOF
chmod +x "${OUTPUT_DIR}/${PACKAGE_NAME}/setup.sh"

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/start.sh" << 'EOF'
#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

export SANDBOX_HOST_DIR="${SCRIPT_DIR}/sandbox"

VM_PORT=${VERSION_MANAGER_PORT:-3003}

echo ""
echo "=============================================="
echo "Starting EagleWatch Version Manager"
echo "=============================================="
echo ""

docker compose up -d

sleep 2

echo ""
echo "=============================================="
echo "Version Manager is running!"
echo "=============================================="
echo ""
echo "Open in browser: http://localhost:${VM_PORT}"
echo ""
echo "From here you can:"
echo "  - Select a sandbox version to deploy"
echo "  - Launch, stop, or switch sandbox versions"
echo "  - Access frontend and controller through the proxy"
echo ""
echo "Logs:  docker compose logs -f"
echo "Stop:  ./stop.sh"
echo ""
EOF
chmod +x "${OUTPUT_DIR}/${PACKAGE_NAME}/start.sh"

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/stop.sh" << 'EOF'
#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "Stopping EagleWatch Sandbox..."

echo "Stopping sandbox containers (if running)..."
docker compose -p sandbox -f sandbox/docker-compose.yml down --remove-orphans 2>/dev/null || true

echo "Stopping version manager..."
docker compose down

echo ""
echo "All services stopped."
EOF
chmod +x "${OUTPUT_DIR}/${PACKAGE_NAME}/stop.sh"

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/launch.sh" << 'EOF'
#!/bin/bash
#
# Launch EagleWatch Sandbox Version Manager
# Stops existing containers, pulls latest version manager, then starts.
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=============================================="
echo "Launching EagleWatch Sandbox"
echo "=============================================="
echo ""

echo "Stopping any existing containers..."
./stop.sh 2>/dev/null || true
echo ""

if [ -f ./setup.sh ]; then
    echo "Running setup..."
    ./setup.sh
    echo ""
fi

if [ -f ./start.sh ]; then
    echo "Starting version manager..."
    ./start.sh
fi
EOF
chmod +x "${OUTPUT_DIR}/${PACKAGE_NAME}/launch.sh"

echo "Creating Windows batch files..."

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/setup.bat" << BATEOF
@echo off
setlocal

set "PAT_PACKAGES=${PAT_PACKAGES}"

echo ==============================================
echo EagleWatch Sandbox Setup
echo ==============================================
echo.

where docker >nul 2>&1
if errorlevel 1 (
    echo Error: Docker is not installed
    exit /b 1
)

echo Authenticating with GitHub Container Registry...
powershell -Command "Write-Output '%PAT_PACKAGES%' | docker login ghcr.io -u _ --password-stdin"
if errorlevel 1 (
    echo Login failed!
    exit /b 1
)

echo.
echo Pulling Version Manager image...
docker compose pull
if errorlevel 1 (
    echo Pull failed!
    exit /b 1
)

echo Saving PAT_PACKAGES for runtime...
echo PAT_PACKAGES=%PAT_PACKAGES%>> .env

echo.
echo ==============================================
echo Setup complete!
echo ==============================================
echo.
echo To start: start.bat
echo To stop: stop.bat
echo Open http://localhost:3003 in your browser
echo.
BATEOF

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/start.bat" << 'BATEOF'
@echo off
setlocal

set "SANDBOX_HOST_DIR=%~dp0sandbox"

echo ==============================================
echo Starting EagleWatch Version Manager
echo ==============================================
echo.

docker compose up -d
if errorlevel 1 (
    echo Failed to start!
    exit /b 1
)

timeout /t 2 /nobreak >nul

echo.
echo ==============================================
echo Version Manager is running!
echo ==============================================
echo.
echo Open in browser: http://localhost:3003
echo.
echo To view logs: docker compose logs -f
echo To stop: stop.bat
echo.
BATEOF

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/stop.bat" << 'BATEOF'
@echo off
setlocal

echo Stopping EagleWatch Sandbox...

echo Stopping sandbox containers...
docker compose -p sandbox -f sandbox\docker-compose.yml down --remove-orphans 2>nul

echo Stopping version manager...
docker compose down

echo.
echo All services stopped.
BATEOF

cat > "${OUTPUT_DIR}/${PACKAGE_NAME}/launch.bat" << 'BATEOF'
@echo off
setlocal

echo ==============================================
echo Launching EagleWatch Sandbox
echo ==============================================
echo.

if exist stop.bat (
    echo Stopping existing containers...
    call stop.bat 2>nul
    echo.
)

if exist setup.bat (
    echo Running setup...
    call setup.bat
    if errorlevel 1 exit /b 1
    echo.
)

if exist start.bat (
    echo Starting version manager...
    call start.bat
    if errorlevel 1 exit /b 1
)
BATEOF

echo "Creating platform-specific packages..."

LINUX_PACKAGE="${PACKAGE_NAME}-linux"
WINDOWS_PACKAGE="${PACKAGE_NAME}-windows"

mkdir -p "${OUTPUT_DIR}/${LINUX_PACKAGE}"
mkdir -p "${OUTPUT_DIR}/${WINDOWS_PACKAGE}"

cp "${OUTPUT_DIR}/${PACKAGE_NAME}/README.md" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"

if [ -f "${SANDBOX_DIR}/docs/README-WINDOWS.txt" ]; then
    cp "${SANDBOX_DIR}/docs/README-WINDOWS.txt" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/README.txt"
else
    cp "${OUTPUT_DIR}/${PACKAGE_NAME}/README.md" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
fi

cp -r "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
cp -r "${OUTPUT_DIR}/${PACKAGE_NAME}/sandbox" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/docker-compose.yml" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/docker-compose.yml" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
if [ -f "${OUTPUT_DIR}/${PACKAGE_NAME}/.env" ]; then
    cp "${OUTPUT_DIR}/${PACKAGE_NAME}/.env" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
    cp "${OUTPUT_DIR}/${PACKAGE_NAME}/.env" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
fi

cp "${OUTPUT_DIR}/${PACKAGE_NAME}/setup.sh" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/start.sh" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/stop.sh" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/launch.sh" "${OUTPUT_DIR}/${LINUX_PACKAGE}/"

cp "${OUTPUT_DIR}/${PACKAGE_NAME}/setup.bat" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/start.bat" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/stop.bat" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"
cp "${OUTPUT_DIR}/${PACKAGE_NAME}/launch.bat" "${OUTPUT_DIR}/${WINDOWS_PACKAGE}/"

echo "Creating Linux/Mac package (.tar.gz)..."
cd "${OUTPUT_DIR}"
tar -czf "${LINUX_PACKAGE}.tar.gz" "${LINUX_PACKAGE}"

echo "Creating Windows package (.zip)..."
cd "${OUTPUT_DIR}"
zip -rq "${WINDOWS_PACKAGE}.zip" "${WINDOWS_PACKAGE}"

rm -rf "${OUTPUT_DIR}/${PACKAGE_NAME}"
rm -rf "${OUTPUT_DIR}/${LINUX_PACKAGE}"
rm -rf "${OUTPUT_DIR}/${WINDOWS_PACKAGE}"

echo ""
echo "=============================================="
echo "Packages created successfully!"
echo "=============================================="
echo ""
echo "Linux/Mac package: ${OUTPUT_DIR}/${LINUX_PACKAGE}.tar.gz"
echo "Windows package:   ${OUTPUT_DIR}/${WINDOWS_PACKAGE}.zip"
echo ""
echo "Linux/Mac contents:"
tar -tzf "${OUTPUT_DIR}/${LINUX_PACKAGE}.tar.gz"
echo ""
echo "Windows contents:"
unzip -l "${OUTPUT_DIR}/${WINDOWS_PACKAGE}.zip" 2>/dev/null | tail -n +4 | head -n -2 || true
echo ""
echo "End users:"
echo ""
echo "  Linux/Mac:"
echo "    tar -xzf ${LINUX_PACKAGE}.tar.gz"
echo "    cd ${LINUX_PACKAGE}"
echo "    ./launch.sh"
echo "    Open http://localhost:3003 in browser"
echo ""
echo "  Windows:"
echo "    Extract ${WINDOWS_PACKAGE}.zip"
echo "    Run launch.bat"
echo "    Open http://localhost:3003 in browser"
echo ""
