#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS_DIR="${SCRIPT_DIR}/scripts"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
VM_DIR="${SCRIPT_DIR}/version_manager"

LOCAL=false
REBUILD=false

show_usage() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Run the Eagle GCS Sandbox via the Version Manager."
    echo ""
    echo "Options:"
    echo "  --local           Build and use local images (no GHCR pull)"
    echo "  --rebuild         Force rebuild of all Docker images (implies --local)"
    echo "  -h, --help        Show this help message"
    echo ""
    echo "Modes:"
    echo "  Default:           Version Manager pulls images from GHCR (needs PAT_PACKAGES)"
    echo "  --local:           Build images from source, Version Manager uses them directly"
    echo ""
    echo "Examples:"
    echo "  $0                # Start, pull sandbox versions from GHCR"
    echo "  $0 --local        # Build from source and start"
    echo "  $0 --rebuild      # Force rebuild all images and start"
    echo ""
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --local)
            LOCAL=true
            shift
            ;;
        --rebuild|rebuild)
            LOCAL=true
            REBUILD=true
            shift
            ;;
        -h|--help)
            show_usage
            exit 0
            ;;
        -*)
            echo "Unknown option: $1"
            show_usage
            exit 1
            ;;
        *)
            echo "Unknown argument: $1"
            show_usage
            exit 1
            ;;
    esac
done

echo "=============================================="
echo "Eagle GCS Sandbox - Local Runner"
echo "=============================================="
echo ""
echo "Mode:    $([ "$LOCAL" = true ] && echo "Local (build from source)" || echo "Remote (pull from GHCR)")"
echo ""

if [ -n "${DISPLAY:-}" ] && command -v xhost &>/dev/null; then
    xhost +local: 2>/dev/null || true
fi

if ! command -v docker &> /dev/null; then
    echo "Error: Docker is not installed or not in PATH"
    echo "   Please install Docker: https://docs.docker.com/get-docker/"
    exit 1
fi

if ! docker compose version &> /dev/null && ! docker-compose version &> /dev/null; then
    echo "Error: Docker Compose is not available"
    echo "   Please install Docker Compose"
    exit 1
fi

echo "Stopping any existing containers..."
"${VM_DIR}/scripts/stop.sh" 2>/dev/null || true
echo ""

if [ "$LOCAL" = true ]; then
    SANDBOX_IMAGE_EXISTS=$(docker images -q eaglegcs-sandbox:latest 2>/dev/null || echo "")

    if [ "$REBUILD" = true ] || [ -z "$SANDBOX_IMAGE_EXISTS" ]; then
        echo "Building all Docker images locally..."
        echo ""
        "${SCRIPTS_DIR}/build.sh" latest
        echo ""
    else
        echo "Sandbox images exist. To force full rebuild: $0 --rebuild"
        echo ""
    fi

    echo "Building Version Manager image (picks up latest code)..."
    echo ""
    "${VM_DIR}/scripts/build.sh" latest
    echo ""

    export LOCAL_MODE=true
else
    if [ -z "${PAT_PACKAGES:-}" ]; then
        echo "Warning: PAT_PACKAGES is not set."
        echo "The version manager needs it to pull images from GHCR."
        echo ""
        echo "Set it with: export PAT_PACKAGES=ghp_your_token"
        echo "Or use --local to build from source instead."
        echo ""
    fi

    VM_IMAGE_EXISTS=$(docker images -q eaglegcs-sandbox-manager:latest 2>/dev/null || echo "")
    if [ -z "$VM_IMAGE_EXISTS" ]; then
        echo "Version Manager image not found. Building..."
        echo ""
        "${VM_DIR}/scripts/build.sh" latest
        echo ""
    fi
fi

echo "Generating sandbox configuration..."
python3 "${SCRIPTS_DIR}/generate_sandbox_compose.py"
echo ""

export SANDBOX_HOST_DIR="${SCRIPT_DIR}"

echo "Starting Version Manager..."
echo ""
"${VM_DIR}/scripts/start.sh"

echo ""
echo "=============================================="
echo "Sandbox is ready!"
echo "=============================================="
echo ""
VM_PORT="${VERSION_MANAGER_PORT:-3003}"

echo "Open Version Manager: http://localhost:${VM_PORT}"
echo ""
if [ "$LOCAL" = true ]; then
    echo "Local mode: select a version and launch from the UI."
else
    echo "Select a version to pull from GHCR and launch from the UI."
fi
echo ""
echo "To stop everything:"
echo "  ${VM_DIR}/scripts/stop.sh"
echo ""
