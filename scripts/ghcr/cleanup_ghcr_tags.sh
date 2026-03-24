#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Configuration
GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

echo "Cleaning up local GHCR tags..."

# Function to remove GHCR tags for a service
cleanup_service_tags() {
    local service_name=$1
    
    echo "Cleaning up ${service_name} tags..."
    
    # Remove GHCR tags (keep local tags)
    docker rmi "${IMAGE_PREFIX}/${service_name}:latest" 2>/dev/null || echo "  - latest tag not found"
    docker rmi "${IMAGE_PREFIX}/${service_name}:$(git rev-parse --short HEAD)" 2>/dev/null || echo "  - git hash tag not found"
    
    # Remove timestamp tags (find and remove all timestamp tags)
    docker images "${IMAGE_PREFIX}/${service_name}" --format "table {{.Repository}}:{{.Tag}}" | grep -E "${service_name}:[0-9]{8}_[0-9]{6}" | while read -r image; do
        docker rmi "$image" 2>/dev/null || echo "  - timestamp tag not found: $image"
    done
    
    echo "✅ ${service_name} tags cleaned up"
}

# Clean up all services
cleanup_service_tags "eaglegcs-agents_manager"
cleanup_service_tags "eaglegcs-silvus_manager"
cleanup_service_tags "eaglegcs-command_manager"
cleanup_service_tags "eaglegcs-gcs_be"
cleanup_service_tags "eaglegcs-gcs_fe"
cleanup_service_tags "eaglegcs-video"
cleanup_service_tags "eaglegcs-video_replay"
cleanup_service_tags "eaglegcs-chrony"

echo ""
echo "🎉 GHCR tags cleanup completed!"
echo "Local images with 'eaglegcs-' prefix are preserved." 