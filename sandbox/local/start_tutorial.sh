#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

SCENARIO="basic_single_uav"
BUILD_FLAG=${1:-}

echo "=============================================="
echo "Starting Eagle GCS Sandbox - TUTORIAL MODE"
echo "Scenario: ${SCENARIO}"
echo "=============================================="
echo ""
echo "Tutorial mode bypasses the controller and auto-starts"
echo "the scenario with guided UI walkthrough."
echo ""

if [[ ! -d "${SANDBOX_DIR}/scenarios/${SCENARIO}" ]]; then
    echo "Scenario '${SCENARIO}' not found!"
    exit 1
fi

cd "${SANDBOX_DIR}"

echo "Stopping any existing sandbox instance..."
docker compose down --remove-orphans 2>/dev/null || true
echo ""

export DISPLAY=${DISPLAY:-:0}
export TUTORIAL_MODE=true
export REACT_APP_TUTORIAL_MODE=true
export SCENARIO="${SCENARIO}"

if [ "$BUILD_FLAG" = "--build" ]; then
    echo "Building and starting with local image (no pull from registry)..."
    docker compose up -d --build --pull never
else
    echo "Starting with local image (no pull from registry)..."
    docker compose up -d --pull never
fi

sleep 2

CONTAINER_NAME=$(docker compose ps --format '{{.Name}}' 2>/dev/null | head -1)
if [ -z "$CONTAINER_NAME" ]; then
    CONTAINER_NAME="eaglegcs-sandbox"
fi

LOG_DIR="${SANDBOX_DIR}/logs"
mkdir -p "${LOG_DIR}"

LOG_FILE="${LOG_DIR}/sandbox_tutorial_$(date +%Y%m%d_%H%M%S).log"

echo ""
echo "=============================================="
echo "Sandbox Tutorial started successfully!"
echo "=============================================="
echo ""
echo "Frontend URL: http://localhost:3001"
echo ""
echo "No controller needed - the scenario will auto-start"
echo "when you open the frontend in your browser."
echo ""
echo "Container name: ${CONTAINER_NAME}"
echo "Log file: ${LOG_FILE}"
echo ""

echo "Starting log capture in background..."
nohup docker logs -f "${CONTAINER_NAME}" >> "${LOG_FILE}" 2>&1 &
LOG_PID=$!
disown $LOG_PID
echo "${LOG_PID}" > "${LOG_DIR}/.log_pid"

echo "Log capture started (PID: ${LOG_PID})"
echo ""
echo "To view logs in real-time:"
echo "  tail -f ${LOG_FILE}"
echo ""
echo "To stop:"
echo "  docker compose down"
echo ""
