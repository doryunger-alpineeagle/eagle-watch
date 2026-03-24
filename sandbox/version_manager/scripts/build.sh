#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
VM_DIR="$(dirname "$SCRIPT_DIR")"
SANDBOX_DIR="$(dirname "$VM_DIR")"
PROJECT_ROOT="$(dirname "$SANDBOX_DIR")"

TAG=${1:-latest}

echo "=============================================="
echo "Building Version Manager Image"
echo "Tag: ${TAG}"
echo "=============================================="
echo ""

docker build \
    -t eaglegcs-sandbox-manager:${TAG} \
    -f "${VM_DIR}/Dockerfile" \
    "${PROJECT_ROOT}"

echo ""
echo "=============================================="
echo "Version Manager image built successfully!"
echo "=============================================="
echo ""
echo "Image: eaglegcs-sandbox-manager:${TAG}"
echo ""
echo "To start:"
echo "  cd ${SANDBOX_DIR}"
echo "  docker compose -f docker-compose.version-manager.yml up -d"
echo ""
