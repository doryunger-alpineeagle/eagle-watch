#!/bin/bash

set -euo pipefail

GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

GITHASH=$(git rev-parse --short HEAD)
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
CUSTOM_TAG=""

if [[ $# -gt 0 ]]; then
    CUSTOM_TAG="$1"
fi

if [ -z "${PAT:-}" ]; then
    echo "Error: PAT (Personal Access Token) environment variable is not set"
    echo "Please set it with: export PAT=your_github_pat_here"
    exit 1
fi

echo "Logging in to GitHub Container Registry..."
echo "$PAT" | docker login ghcr.io -u USERNAME --password-stdin

tag_and_push() {
    local local_image=$1
    local service_name=$2

    echo "Processing ${local_image}..."

    if ! docker image inspect "$local_image" >/dev/null 2>&1; then
        echo "❌ Local image ${local_image} not found. Skipping..."
        return 1
    fi

    local tags=("${GITHASH}" "${TIMESTAMP}")

    if [[ -n "$CUSTOM_TAG" ]]; then
        tags+=("${CUSTOM_TAG}")
    else
        tags+=("latest")
    fi

    echo "Tagging ${local_image} for GHCR..."
    for tag in "${tags[@]}"; do
        docker tag "$local_image" "${IMAGE_PREFIX}/${service_name}:${tag}"
    done

    echo "Pushing ${service_name} to GHCR..."
    for tag in "${tags[@]}"; do
        docker push "${IMAGE_PREFIX}/${service_name}:${tag}"
    done

    echo "✅ ${service_name} tagged and pushed successfully"
}

DISPLAY_TAG="${CUSTOM_TAG:-latest}"

echo "Starting tag and push process (core services only)..."
echo "Tag: ${DISPLAY_TAG}"
echo "Git hash: ${GITHASH}"
echo "Timestamp: ${TIMESTAMP}"
echo ""

tag_and_push "eaglegcs-gcs_fe:latest" "eaglegcs-gcs_fe"
tag_and_push "eaglegcs-agents_manager:latest" "eaglegcs-agents_manager"
tag_and_push "eaglegcs-gcs_be:latest" "eaglegcs-gcs_be"
tag_and_push "eaglegcs-video:latest" "eaglegcs-video"

echo ""
echo "🎉 Core images tagged and pushed successfully!"
echo ""
echo "Images pushed to:"
echo "  - ${IMAGE_PREFIX}/eaglegcs-gcs_fe:${DISPLAY_TAG}, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-agents_manager:${DISPLAY_TAG}, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-gcs_be:${DISPLAY_TAG}, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-video:${DISPLAY_TAG}, ${GITHASH}, ${TIMESTAMP}"
echo ""
echo "Git hash: ${GITHASH}"
echo "Timestamp: ${TIMESTAMP}"
