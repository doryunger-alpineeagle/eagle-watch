#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VM_DIR="$(dirname "$SCRIPT_DIR")"
SANDBOX_DIR="$(dirname "$VM_DIR")"
PROJECT_ROOT="$(dirname "$SANDBOX_DIR")"
COMPOSE_FILE="${SANDBOX_DIR}/docker-compose.version-manager.yml"

echo "=============================================="
echo "Starting EagleWatch Version Manager"
echo "=============================================="
echo ""

if [ "${LOCAL_MODE:-false}" = "true" ]; then
    echo "Mode: Local (using locally built images)"
    echo ""
elif [ -z "${PAT_PACKAGES:-}" ]; then
    echo "Warning: PAT_PACKAGES is not set."
    echo "The version manager will not be able to pull images from GHCR."
    echo ""
    echo "Set it with: export PAT_PACKAGES=ghp_your_token"
    echo ""
fi

SANDBOX_COMPOSE_FILE="${SANDBOX_DIR}/docker-compose.yml"

echo "Stopping any existing containers..."
docker compose -p sandbox -f "${SANDBOX_COMPOSE_FILE}" down --remove-orphans 2>/dev/null || true
docker compose -p sandbox-manager -f "${COMPOSE_FILE}" down --remove-orphans 2>/dev/null || true
docker rm -f eaglegcs-sandbox-manager 2>/dev/null || true
echo ""

IMAGE_EXISTS=$(docker images -q eaglegcs-sandbox-manager:latest 2>/dev/null || echo "")
if [ -z "$IMAGE_EXISTS" ]; then
    echo "Version Manager image not found. Building..."
    echo ""
    "${SCRIPT_DIR}/build.sh" latest
    echo ""
fi

export SANDBOX_HOST_DIR="${SANDBOX_HOST_DIR:-${SANDBOX_DIR}}"

cd "${SANDBOX_DIR}"
LOCAL_MODE=${LOCAL_MODE:-false} SANDBOX_HOST_DIR=${SANDBOX_HOST_DIR} docker compose -p sandbox-manager -f "${COMPOSE_FILE}" up -d

echo ""
echo "=============================================="
echo "Version Manager is running!"
echo "=============================================="
echo ""
echo "Open in browser: http://localhost:${VERSION_MANAGER_PORT:-3003}"
echo ""
echo "From here you can:"
echo "  - Select and pull a sandbox version"
echo "  - Launch the sandbox"
echo "  - Access the frontend and controller through the proxy"
echo ""
echo "Logs:  docker compose -p sandbox-manager -f ${COMPOSE_FILE} logs -f"
echo "Stop:  ${SCRIPT_DIR}/stop.sh"
echo ""
