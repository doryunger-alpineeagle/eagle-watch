#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="$(dirname "$SCRIPT_DIR")"
PROJECT_ROOT="$(dirname "$SANDBOX_DIR")"

GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"
LOCAL_IMAGE="eaglegcs-sandbox"
REMOTE_IMAGE="ew-sandbox"
LOCAL_IMAGE_NODE="eaglegcs-sandbox-node"
REMOTE_IMAGE_NODE="ew-sandbox-node"
LOCAL_IMAGE_VM="eaglegcs-sandbox-manager"
REMOTE_IMAGE_VM="ew-sandbox-manager"

VERSION=${1:-latest}

cd "${PROJECT_ROOT}"
GITHASH=$(git rev-parse --short HEAD)
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=============================================="
echo "Pushing Eagle GCS Sandbox to GHCR"
echo "=============================================="
echo ""
echo "Local images: ${LOCAL_IMAGE}:${VERSION}, ${LOCAL_IMAGE_NODE}:${VERSION}, ${LOCAL_IMAGE_VM}:${VERSION}"
echo "Remote:       ${IMAGE_PREFIX}/${REMOTE_IMAGE}, ${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}, ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}"
echo "Git hash:     ${GITHASH}"
echo "Timestamp:    ${TIMESTAMP}"
echo ""

if [ -z "${PAT:-}" ]; then
    echo "Error: PAT environment variable is not set"
    echo ""
    echo "Please set your GitHub Personal Access Token:"
    echo "  export PAT=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
    echo ""
    echo "Generate a token at: https://github.com/settings/tokens"
    echo "Required permissions: write:packages"
    exit 1
fi

if ! docker image inspect "${LOCAL_IMAGE}:${VERSION}" >/dev/null 2>&1; then
    echo "Error: Local image ${LOCAL_IMAGE}:${VERSION} not found"
    echo ""
    echo "Build it first with:"
    echo "  ./build.sh ${VERSION}"
    exit 1
fi

if ! docker image inspect "${LOCAL_IMAGE_NODE}:${VERSION}" >/dev/null 2>&1; then
    echo "Error: Local image ${LOCAL_IMAGE_NODE}:${VERSION} not found"
    echo ""
    echo "Build it first with:"
    echo "  ./build.sh ${VERSION}"
    exit 1
fi

if ! docker image inspect "${LOCAL_IMAGE_VM}:${VERSION}" >/dev/null 2>&1; then
    echo "Error: Local image ${LOCAL_IMAGE_VM}:${VERSION} not found"
    echo ""
    echo "Build it first with:"
    echo "  ./build.sh ${VERSION}"
    exit 1
fi

echo "Logging in to GitHub Container Registry..."
echo "${PAT}" | docker login ghcr.io -u _ --password-stdin

echo ""
echo "Tagging sandbox image..."

docker tag "${LOCAL_IMAGE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE}:latest"
docker tag "${LOCAL_IMAGE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${GITHASH}"
docker tag "${LOCAL_IMAGE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker tag "${LOCAL_IMAGE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${VERSION}"
fi

echo "Tagging sandbox-node image..."

docker tag "${LOCAL_IMAGE_NODE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:latest"
docker tag "${LOCAL_IMAGE_NODE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${GITHASH}"
docker tag "${LOCAL_IMAGE_NODE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker tag "${LOCAL_IMAGE_NODE}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${VERSION}"
fi

echo "Pushing sandbox to GHCR..."

docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE}:latest"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${GITHASH}"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE}:${VERSION}"
fi

echo "Pushing sandbox-node to GHCR..."

docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:latest"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${GITHASH}"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${VERSION}"
fi

echo ""
echo "Tagging version-manager image..."

docker tag "${LOCAL_IMAGE_VM}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:latest"
docker tag "${LOCAL_IMAGE_VM}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${GITHASH}"
docker tag "${LOCAL_IMAGE_VM}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker tag "${LOCAL_IMAGE_VM}:${VERSION}" "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${VERSION}"
fi

echo "Pushing version-manager to GHCR..."

docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:latest"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${GITHASH}"
docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${TIMESTAMP}"

if [ "${VERSION}" != "latest" ]; then
    docker push "${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${VERSION}"
fi

echo ""
echo "=============================================="
echo "Push complete!"
echo "=============================================="
echo ""
echo "Images pushed to:"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE}:latest"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE}:${GITHASH}"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE}:${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:latest"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${GITHASH}"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:latest"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${GITHASH}"
echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${TIMESTAMP}"
if [ "${VERSION}" != "latest" ]; then
    echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE}:${VERSION}"
    echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_NODE}:${VERSION}"
    echo "  - ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${VERSION}"
fi
echo ""
