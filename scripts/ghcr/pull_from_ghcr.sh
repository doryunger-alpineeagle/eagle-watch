#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Configuration
GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

# Default tag to pull (can be overridden with command line argument)
TAG=${1:-latest}

echo "Pulling EagleGCS images from GitHub Container Registry..."
echo "Tag: ${TAG}"
echo "Registry: ${IMAGE_PREFIX}"
echo ""

# Function to pull an image
pull_image() {
    local service_name=$1
    local local_tag=$2
    
    echo "Pulling ${service_name}:${TAG}..."
    
    # Pull the image from GHCR
    docker pull "${IMAGE_PREFIX}/${service_name}:${TAG}"
    
    # Tag it locally for use with docker-compose
    docker tag "${IMAGE_PREFIX}/${service_name}:${TAG}" "${local_tag}"
    
    echo "✅ ${service_name} pulled and tagged as ${local_tag}"
}

# Pull all services
echo "Starting pull process..."

# Pull all EagleGCS services
pull_image "eaglegcs-agents_manager" "eaglegcs-agents_manager:latest"
pull_image "eaglegcs-silvus_manager" "eaglegcs-silvus_manager:latest"
pull_image "eaglegcs-command_manager" "eaglegcs-command_manager:latest"
pull_image "eaglegcs-gcs_be" "eaglegcs-gcs_be:latest"
pull_image "eaglegcs-gcs_fe" "eaglegcs-gcs_fe:latest"
pull_image "eaglegcs-video" "eaglegcs-video:latest"
pull_image "eaglegcs-video_replay" "eaglegcs-video_replay:latest"
pull_image "eaglegcs-chrony" "eaglegcs-chrony:latest"

# Pull Redis (from Docker Hub)
echo "Pulling redis:latest..."
docker pull redis:latest

echo ""
echo "🎉 All images pulled successfully!"
echo ""
echo "Available images:"
docker images | grep -E "(eaglegcs|redis)" | head -10
echo ""
echo "You can now run: docker-compose -f docker-compose.prod.yml up -d" 