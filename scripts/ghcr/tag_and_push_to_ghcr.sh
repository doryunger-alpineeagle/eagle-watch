#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Configuration
GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

# Get the latest git hash for tagging
GITHASH=$(git rev-parse --short HEAD)
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Check if PAT is set
if [ -z "${PAT:-}" ]; then
    echo "Error: PAT (Personal Access Token) environment variable is not set"
    echo "Please set it with: export PAT=your_github_pat_here"
    exit 1
fi

# Login to GitHub Container Registry
echo "Logging in to GitHub Container Registry..."
echo "$PAT" | docker login ghcr.io -u USERNAME --password-stdin

# Function to tag and push an image
tag_and_push() {
    local local_image=$1
    local service_name=$2
    
    echo "Processing ${local_image}..."
    
    # Check if local image exists
    if ! docker image inspect "$local_image" >/dev/null 2>&1; then
        echo "❌ Local image ${local_image} not found. Skipping..."
        return 1
    fi
    
    # Tag the image for GHCR
    echo "Tagging ${local_image} for GHCR..."
    docker tag "$local_image" "${IMAGE_PREFIX}/${service_name}:latest"
    docker tag "$local_image" "${IMAGE_PREFIX}/${service_name}:${GITHASH}"
    docker tag "$local_image" "${IMAGE_PREFIX}/${service_name}:${TIMESTAMP}"
    
    echo "Pushing ${service_name} to GHCR..."
    
    # Push all tags
    docker push "${IMAGE_PREFIX}/${service_name}:latest"
    docker push "${IMAGE_PREFIX}/${service_name}:${GITHASH}"
    docker push "${IMAGE_PREFIX}/${service_name}:${TIMESTAMP}"
    
    echo "✅ ${service_name} tagged and pushed successfully"
}

# Tag and push all services
echo "Starting tag and push process..."
echo "Git hash: ${GITHASH}"
echo "Timestamp: ${TIMESTAMP}"
echo ""

# Tag and push all EagleGCS services
tag_and_push "eaglegcs-agents_manager:latest" "eaglegcs-agents_manager"
tag_and_push "eaglegcs-silvus_manager:latest" "eaglegcs-silvus_manager"
tag_and_push "eaglegcs-command_manager:latest" "eaglegcs-command_manager"
tag_and_push "eaglegcs-gcs_be:latest" "eaglegcs-gcs_be"
tag_and_push "eaglegcs-gcs_fe:latest" "eaglegcs-gcs_fe"
tag_and_push "eaglegcs-video:latest" "eaglegcs-video"
tag_and_push "eaglegcs-video_replay:latest" "eaglegcs-video_replay"
tag_and_push "eaglegcs-chrony:latest" "eaglegcs-chrony"

echo ""
echo "🎉 All images tagged and pushed successfully!"
echo ""
echo "Images pushed to:"
echo "  - ${IMAGE_PREFIX}/eaglegcs-agents_manager:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-silvus_manager:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-command_manager:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-gcs_be:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-gcs_fe:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-video:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-video_replay:latest, ${GITHASH}, ${TIMESTAMP}"
echo "  - ${IMAGE_PREFIX}/eaglegcs-chrony:latest, ${GITHASH}, ${TIMESTAMP}"
echo ""
echo "Git hash: ${GITHASH}"
echo "Timestamp: ${TIMESTAMP}" 