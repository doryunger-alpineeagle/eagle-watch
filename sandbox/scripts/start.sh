#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

echo "=============================================="
echo "Starting Eagle GCS Sandbox Services"
echo "=============================================="
echo ""

cd "$SANDBOX_DIR"

docker compose up -d

echo ""
echo "=============================================="
echo "Sandbox services started successfully!"
echo "=============================================="
echo ""
echo "Services:"
echo "  - sandbox (FE: ${FE_PORT:-3001}, GUI: ${GUI_WEB_PORT:-3002}, WS: ${WS_PORT:-8765})"
echo "  - sandbox_node (ROS2 bridge)"
echo ""
echo "Logs:  docker compose -f ${SANDBOX_DIR}/docker-compose.yml logs -f"
echo "Stop:  docker compose -f ${SANDBOX_DIR}/docker-compose.yml down"
