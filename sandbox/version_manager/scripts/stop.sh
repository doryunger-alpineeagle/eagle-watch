#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VM_DIR="$(dirname "$SCRIPT_DIR")"
SANDBOX_DIR="$(dirname "$VM_DIR")"
COMPOSE_FILE="${SANDBOX_DIR}/docker-compose.version-manager.yml"
SANDBOX_COMPOSE_FILE="${SANDBOX_DIR}/docker-compose.yml"

echo "Stopping EagleWatch Version Manager..."

cd "${SANDBOX_DIR}"

echo "Stopping sandbox containers (if running)..."
docker compose -p sandbox -f "${SANDBOX_COMPOSE_FILE}" down --remove-orphans 2>/dev/null || true

echo "Stopping version manager..."
docker compose -p sandbox-manager -f "${COMPOSE_FILE}" down --remove-orphans 2>/dev/null || true
docker rm -f eaglegcs-sandbox-manager 2>/dev/null || true

echo ""
echo "All services stopped."
