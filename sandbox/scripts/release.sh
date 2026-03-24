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
LOCAL_IMAGE_VM="eaglegcs-sandbox-manager"
REMOTE_IMAGE_VM="ew-sandbox-manager"

VERSION=${1:-latest}
SKIP_BUILD=false
SKIP_PUSH=false

show_usage() {
    echo "Usage: $0 [VERSION] [OPTIONS]"
    echo ""
    echo "Create a complete Eagle GCS Sandbox release: build, push, and package."
    echo ""
    echo "Arguments:"
    echo "  VERSION          Version tag (default: latest)"
    echo ""
    echo "Options:"
    echo "  --skip-build     Skip building the image (use existing local image)"
    echo "  --skip-push      Skip pushing to GHCR (for local testing)"
    echo "  -h, --help       Show this help message"
    echo ""
    echo "Environment variables:"
    echo "  PAT              GitHub Personal Access Token for pushing (write:packages)"
    echo "  PAT_PACKAGES     GitHub PAT for end-user package (read:packages)"
    echo "                   If not set, falls back to PAT"
    echo ""
    echo "Examples:"
    echo "  $0 v1.0.0                    # Full release"
    echo "  $0 v1.0.0 --skip-build       # Push existing image and package"
    echo "  $0 v1.0.0 --skip-push        # Build and package only (local testing)"
    echo ""
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --skip-build)
            SKIP_BUILD=true
            shift
            ;;
        --skip-push)
            SKIP_PUSH=true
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
            VERSION="$1"
            shift
            ;;
    esac
done

cd "${PROJECT_ROOT}"
GITHASH=$(git rev-parse --short HEAD)
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "=============================================="
echo "Eagle GCS Sandbox Release"
echo "=============================================="
echo ""
echo "Version:      ${VERSION}"
echo "Git hash:     ${GITHASH}"
echo "Timestamp:    ${TIMESTAMP}"
echo "Skip build:   ${SKIP_BUILD}"
echo "Skip push:    ${SKIP_PUSH}"
echo ""

if [ "$SKIP_PUSH" = false ]; then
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
fi

PAT_PACKAGES=${PAT_PACKAGES:-${PAT:-}}
if [ -z "${PAT_PACKAGES}" ]; then
    echo "Error: PAT_PACKAGES environment variable is not set"
    echo ""
    echo "Please set your GitHub Personal Access Token:"
    echo "  export PAT_PACKAGES=ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
    echo ""
    echo "Or set PAT and it will be used for both pushing and packaging."
    exit 1
fi

if [ "$SKIP_BUILD" = false ]; then
    echo "=============================================="
    echo "Step 1/3: Building Image"
    echo "=============================================="
    echo ""
    
    bash "${SCRIPT_DIR}/build.sh" "${VERSION}"
    
    echo ""
    echo "Build complete!"
    echo ""
else
    echo "=============================================="
    echo "Step 1/3: Skipping Build (--skip-build)"
    echo "=============================================="
    echo ""
    
    if ! docker image inspect "${LOCAL_IMAGE}:${VERSION}" >/dev/null 2>&1; then
        echo "Error: Local image ${LOCAL_IMAGE}:${VERSION} not found"
        echo "Remove --skip-build to build the image first"
        exit 1
    fi
    
    if ! docker image inspect "${LOCAL_IMAGE_VM}:${VERSION}" >/dev/null 2>&1; then
        echo "Error: Local image ${LOCAL_IMAGE_VM}:${VERSION} not found"
        echo "Remove --skip-build to build the image first"
        exit 1
    fi
    
    echo "Using existing images: ${LOCAL_IMAGE}:${VERSION}, ${LOCAL_IMAGE_VM}:${VERSION}"
    echo ""
fi

if [ "$SKIP_PUSH" = false ]; then
    echo "=============================================="
    echo "Step 2/3: Pushing to GHCR"
    echo "=============================================="
    echo ""
    
    bash "${SCRIPT_DIR}/push.sh" "${VERSION}"
    
    echo ""
    echo "Push complete!"
    echo ""
else
    echo "=============================================="
    echo "Step 2/3: Skipping Push (--skip-push)"
    echo "=============================================="
    echo ""
    echo "Image will not be pushed to GHCR"
    echo "Note: End users won't be able to pull this package"
    echo ""
fi

echo "=============================================="
echo "Step 3/3: Creating Package"
echo "=============================================="
echo ""

export PAT_PACKAGES
bash "${SCRIPT_DIR}/package.sh" "${VERSION}"

echo ""
echo "=============================================="
echo "Release Complete!"
echo "=============================================="
echo ""
echo "Summary:"
echo "  Version:     ${VERSION}"
echo "  Git hash:    ${GITHASH}"
echo "  Sandbox:     ${IMAGE_PREFIX}/${REMOTE_IMAGE}:${VERSION}"
echo "  VM:          ${IMAGE_PREFIX}/${REMOTE_IMAGE_VM}:${VERSION}"
echo ""
echo "Packages created:"
echo "  Linux/Mac: ${SANDBOX_DIR}/dist/eagle-gcs-sandbox-${VERSION}-linux.tar.gz"
echo "  Windows:   ${SANDBOX_DIR}/dist/eagle-gcs-sandbox-${VERSION}-windows.zip"
echo ""
echo "To distribute:"
echo "  - Share the Linux .tar.gz with Linux/Mac users"
echo "  - Share the Windows .zip with Windows users"
echo ""
