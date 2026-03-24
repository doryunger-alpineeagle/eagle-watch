#!/bin/bash
# Run a scenario and log everything to a file for analysis

SCENARIO=${1:-basic_single_uav}
DURATION=${2:-120}  # 2 minutes default
SKIP_SETUP=${SKIP_SETUP:-false}

# Get absolute paths
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SANDBOX_DIR="$SCRIPT_DIR"
SANDBOX_MANAGER_DIR="$SANDBOX_DIR/sandbox_manager"
SCENARIOS_DIR="$SANDBOX_DIR/scenarios"

# Setup services if not skipped
if [ "$SKIP_SETUP" != "true" ]; then
    echo "Setting up local services..."
    if ! "$(dirname "$0")/setup_local_services.sh"; then
        echo ""
        echo "❌ Error: Failed to setup required services"
        echo "   Please ensure Redis is installed and try again"
        echo "   Or run with SKIP_SETUP=true if services are already running"
        exit 1
    fi
    echo ""
fi

# Create logs directory (absolute path)
LOGS_DIR="$SANDBOX_DIR/logs"
mkdir -p "$LOGS_DIR"

LOG_FILE="$LOGS_DIR/scenario_${SCENARIO}_$(date +%Y%m%d_%H%M%S).log"

echo "=========================================="
echo "Running scenario: $SCENARIO"
echo "Duration: ${DURATION} seconds (2 minutes)"
echo "Log file: $LOG_FILE"
echo "=========================================="
echo ""

# Set environment for full debug logging
export LOG_LEVEL=DEBUG
export SCENARIO=$SCENARIO
export SCENARIOS_DIR="$SCENARIOS_DIR"

# Run sandbox manager from its directory (uses relative imports)
echo "Starting sandbox manager..."
cd "$SANDBOX_MANAGER_DIR"
python3 sandbox_manager.py > "$LOG_FILE" 2>&1 &
SANDBOX_MANAGER_PID=$!

echo "Sandbox manager started (PID: $SANDBOX_MANAGER_PID)"
echo "Running for ${DURATION} seconds..."
echo "Press Ctrl+C to stop early"
echo ""

# Wait for duration (or until interrupted)
trap "kill $SANDBOX_MANAGER_PID 2>/dev/null; exit" INT TERM
sleep "$DURATION"

# Stop sandbox manager
echo ""
echo "Stopping sandbox manager..."
kill $SANDBOX_MANAGER_PID 2>/dev/null || true
wait $SANDBOX_MANAGER_PID 2>/dev/null || true

echo ""
echo "=========================================="
echo "Scenario execution complete!"
echo "Log file: $LOG_FILE"
echo "=========================================="
echo ""
echo "Quick analysis commands:"
echo "  # Command starts and ends:"
echo "  grep 'COMMAND_START\|COMMAND_END' $LOG_FILE"
echo ""
echo "  # Waypoint injections:"
echo "  grep 'WAYPOINT_INJECT' $LOG_FILE | head -20"
echo ""
echo "  # Altitude progression:"
echo "  grep 'alt=' $LOG_FILE | grep WAYPOINT_INJECT"
