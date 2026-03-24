#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$SANDBOX_DIR")"

TAG=${1:-latest}

echo "=============================================="
echo "Building Eagle GCS Sandbox Image"
echo "Tag: ${TAG}"
echo "=============================================="
echo ""

echo "Generating configuration from version_configuration.json..."
python3 "${SCRIPT_DIR}/generate_sandbox_compose.py"
echo ""

NO_CACHE_FLAG=""
if [ "${NO_CACHE:-false}" = "true" ]; then
    NO_CACHE_FLAG="--no-cache"
fi

echo "Building eaglegcs-sandbox image..."
docker build \
    ${NO_CACHE_FLAG} \
    -t eaglegcs-sandbox:${TAG} \
    -f "${SANDBOX_DIR}/Dockerfile" \
    "${PROJECT_ROOT}"

echo ""
echo "Building eaglegcs-sandbox-node image..."
docker build \
    ${NO_CACHE_FLAG} \
    -t eaglegcs-sandbox-node:${TAG} \
    -f "${SANDBOX_DIR}/Dockerfile.sandbox_node" \
    "${PROJECT_ROOT}"

VM_DIR="${SANDBOX_DIR}/version_manager"
if [ -f "${VM_DIR}/Dockerfile" ]; then
    echo ""
    echo "Building eaglegcs-sandbox-manager image..."
    docker build \
        ${NO_CACHE_FLAG} \
        -t eaglegcs-sandbox-manager:${TAG} \
        -f "${VM_DIR}/Dockerfile" \
        "${PROJECT_ROOT}"
fi

echo ""
echo "=============================================="
echo "All images built successfully!"
echo "=============================================="
echo ""
echo "Images:"
echo "  eaglegcs-sandbox:${TAG}"
echo "  eaglegcs-sandbox-node:${TAG}"
echo "  eaglegcs-sandbox-manager:${TAG}"
echo ""
echo "To start locally:"
echo "  ${SANDBOX_DIR}/run_local.sh"
echo ""
