#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Configuration
GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

# Check if PAT is set for authentication
if [ -z "${PAT:-}" ]; then
    echo "Warning: PAT not set. Some operations may fail without authentication."
    echo "Set it with: export PAT=your_github_pat_here"
    echo ""
fi

echo "Available tags in GitHub Container Registry for ${GITHUB_ORG}:"
echo "=================================================="
echo ""

# Function to list tags for a specific image
list_image_tags() {
    local service_name=$1
    
    echo "📦 ${service_name}:"
    
    if [ -n "${PAT:-}" ]; then
        # Use GitHub API to list tags (requires authentication)
        echo "  Fetching tags via GitHub API..."
        curl -s -H "Authorization: token $PAT" \
             "https://api.github.com/orgs/${GITHUB_ORG}/packages/container/${service_name}/versions" \
             | jq -r '.[] | .metadata.container.tags[]' 2>/dev/null | sort -V | head -10 || \
        echo "  Could not fetch via API, trying docker..."
    fi
    
    # Fallback: try to pull tags from registry
    echo "  Available tags:"
    docker pull "${IMAGE_PREFIX}/${service_name}:latest" >/dev/null 2>&1 && echo "    - latest" || echo "    - latest (not available)"
    
    # Try some common tag patterns
    for tag in "main" "master" "develop" "staging"; do
        docker pull "${IMAGE_PREFIX}/${service_name}:${tag}" >/dev/null 2>&1 && echo "    - ${tag}" || true
    done
    
    echo ""
}

# List tags for all services
list_image_tags "eaglegcs-agents_manager"
list_image_tags "eaglegcs-silvus_manager"
list_image_tags "eaglegcs-command_manager"
list_image_tags "eaglegcs-gcs_be"
list_image_tags "eaglegcs-gcs_fe"
list_image_tags "eaglegcs-video"
list_image_tags "eaglegcs-video_replay"
list_image_tags "eaglegcs-chrony"

echo "To pull a specific tag, use:"
echo "  ./scripts/pull_from_ghcr.sh <tag>"
echo ""
echo "To pull latest:"
echo "  ./scripts/pull_from_ghcr.sh"
echo ""
echo "To see all available tags for a specific image:"
echo "  docker search ghcr.io/alpine-eagle/eaglegcs-agents_manager" 