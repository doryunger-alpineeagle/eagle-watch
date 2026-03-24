#!/bin/bash


set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

SCENARIO=${1:-basic_single_uav}
BUILD_FLAG=${2:-}

echo "=============================================="
echo "Starting Eagle GCS Sandbox"
echo "Scenario: ${SCENARIO}"
echo "=============================================="
echo ""

if [[ ! -d "${SANDBOX_DIR}/scenarios/${SCENARIO}" ]]; then
    echo "Scenario '${SCENARIO}' not found!"
    echo ""
    echo "Available scenarios:"
    ls -1 "${SANDBOX_DIR}/scenarios/"
    exit 1
fi

cd "${SANDBOX_DIR}"

echo "Stopping any existing sandbox instance..."
docker compose down --remove-orphans 2>/dev/null || true
echo ""

export DISPLAY=${DISPLAY:-:0}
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

LOG_FILE="${LOG_DIR}/sandbox_$(date +%Y%m%d_%H%M%S).log"

echo ""
echo "=============================================="
echo "Sandbox started successfully!"
echo "=============================================="
echo ""
echo "Frontend URL: http://localhost:3001"
echo ""
echo "Container name: ${CONTAINER_NAME}"
echo "Log file: ${LOG_FILE}"
echo ""

if [ -z "${SANDBOX_NO_GUI:-}" ]; then
    echo "Waiting for frontend to load before opening control panel..."
    echo "  (Open http://localhost:3001 in your browser)"
    
    WAIT_TIMEOUT=120
    WAITED=0
    while [ $WAITED -lt $WAIT_TIMEOUT ]; do
        CONNECTED=$(docker exec "${CONTAINER_NAME}" redis-cli GET "sandbox:frontend_connected" 2>/dev/null | tr -d '\r\n' || echo "")
        if [ "$CONNECTED" = "1" ]; then
            break
        fi
        sleep 1
        WAITED=$((WAITED + 1))
    done
    
    if [ "$CONNECTED" = "1" ]; then
        echo "Frontend connected! Opening control panel..."
        sleep 1
        
        GUI_URL="http://localhost:3002"
        if command -v google-chrome &>/dev/null; then
            google-chrome --app="${GUI_URL}" --window-size=340,520 --window-position=50,50 2>/dev/null &
        elif command -v chromium &>/dev/null; then
            chromium --app="${GUI_URL}" --window-size=340,520 --window-position=50,50 2>/dev/null &
        elif command -v chromium-browser &>/dev/null; then
            chromium-browser --app="${GUI_URL}" --window-size=340,520 --window-position=50,50 2>/dev/null &
        elif command -v firefox &>/dev/null; then
            firefox --width=340 --height=520 "${GUI_URL}" 2>/dev/null &
        else
            xdg-open "${GUI_URL}" 2>/dev/null &
        fi
        echo "  Control panel opened at ${GUI_URL}"
    else
        echo "  Timeout waiting for frontend. Open control panel manually at http://localhost:3002"
    fi
    echo "  Set SANDBOX_NO_GUI=1 to skip the control panel."
    echo ""
fi

echo "Starting log capture in background..."
echo "  (Logs are being saved to: ${LOG_FILE})"
echo ""

nohup docker logs -f "${CONTAINER_NAME}" >> "${LOG_FILE}" 2>&1 &
LOG_PID=$!

disown $LOG_PID

echo "${LOG_PID}" > "${LOG_DIR}/.log_pid"

echo "Log capture started (PID: ${LOG_PID})"
echo ""
echo "To view logs in real-time:"
echo "  tail -f ${LOG_FILE}"
echo ""
echo "To view logs via Docker:"
echo "  docker compose logs -f"
echo ""
echo "To stop:"
echo "  docker compose down"
echo ""
echo "To stop log capture:"
echo "  kill ${LOG_PID} 2>/dev/null || true"
