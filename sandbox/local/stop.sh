#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"

echo "Stopping Eagle GCS Sandbox..."

cd "${SANDBOX_DIR}"

# Stop log capture if running
LOG_DIR="${SANDBOX_DIR}/logs"
if [ -f "${LOG_DIR}/.log_pid" ]; then
    LOG_PID=$(cat "${LOG_DIR}/.log_pid" 2>/dev/null || echo "")
    if [ -n "$LOG_PID" ] && kill -0 "$LOG_PID" 2>/dev/null; then
        echo "Stopping log capture (PID: ${LOG_PID})..."
        kill "$LOG_PID" 2>/dev/null || true
        rm -f "${LOG_DIR}/.log_pid"
    fi
fi

docker compose down --remove-orphans

echo "✅ Sandbox stopped"
