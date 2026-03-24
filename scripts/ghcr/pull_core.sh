#!/bin/bash

set -euo pipefail

GITHUB_ORG="alpine-eagle"
REGISTRY="ghcr.io"
IMAGE_PREFIX="${REGISTRY}/${GITHUB_ORG}"

CORE_TAG="latest"
DRY_RUN=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        *)
            CORE_TAG="$1"
            shift
            ;;
    esac
done

CORE_SERVICES=("eaglegcs-gcs_fe" "eaglegcs-gcs_be" "eaglegcs-agents_manager")
OTHER_SERVICES=("eaglegcs-silvus_manager" "eaglegcs-command_manager" "eaglegcs-video" "eaglegcs-video_replay" "eaglegcs-chrony")

check_docker_installation() {
    if ! command -v docker &> /dev/null; then
        echo "❌ Docker is not installed."
        echo "Installing Docker..."

        sudo apt-get update

        sudo apt-get install -y apt-transport-https ca-certificates curl gnupg lsb-release

        curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

        echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

        sudo apt-get update

        sudo apt-get install -y docker-ce docker-ce-cli containerd.io

        sudo usermod -aG docker $USER

        echo "✅ Docker installed successfully!"
        echo "⚠️  Please log out and log back in, or run 'newgrp docker' to use Docker without sudo"
        echo "Alternatively, you can run this script with sudo"

        if groups $USER | grep -q docker; then
            echo "✅ User is already in docker group"
        else
            echo "⚠️  User needs to be added to docker group. Please run:"
            echo "   sudo usermod -aG docker $USER"
            echo "   Then log out and log back in"
            exit 1
        fi
    else
        echo "✅ Docker is installed"
    fi
}

validate_and_get_pat() {
    if [[ -n "${PAT:-}" ]]; then
        echo "✅ PAT found in environment variable"
        return 0
    fi

    if [[ -f ".env" ]]; then
        source .env
        if [[ -n "${PAT:-}" ]]; then
            echo "✅ PAT found in .env file"
            return 0
        fi
    fi

    GIT_PAT=$(git config --global --get github.token 2>/dev/null || echo "")
    if [[ -n "$GIT_PAT" ]]; then
        echo "✅ PAT found in git config"
        export PAT="$GIT_PAT"
        return 0
    fi

    echo "❌ No valid PAT found."
    echo "To pull images from GitHub Container Registry, you need a Personal Access Token (PAT)."
    echo ""
    echo "You can provide the PAT in several ways:"
    echo "1. Set the PAT environment variable: export PAT=your_token_here"
    echo "2. Add PAT to .env file: echo 'PAT=your_token_here' >> .env"
    echo "3. Set git config: git config --global github.token your_token_here"
    echo "4. Enter it now (will be stored temporarily for this session)"
    echo ""
    echo "To create a PAT:"
    echo "1. Go to GitHub Settings > Developer settings > Personal access tokens"
    echo "2. Generate a new token with 'read:packages' scope"
    echo ""

    read -p "Enter your GitHub PAT (or press Enter to cancel): " USER_PAT

    if [[ -z "$USER_PAT" ]]; then
        echo "❌ No PAT provided. Canceling image pull."
        exit 1
    fi

    echo "Testing PAT..."
    if curl -H "Authorization: token $USER_PAT" -s "https://api.github.com/user" | grep -q '"login"'; then
        echo "✅ PAT is valid"
        export PAT="$USER_PAT"
    else
        echo "❌ Invalid PAT. Please check your token and try again."
        exit 1
    fi
}

login_to_ghcr() {
    if [[ -n "${PAT:-}" ]]; then
        echo "Logging in to GitHub Container Registry..."
        echo "$PAT" | docker login ghcr.io -u $USER --password-stdin
        echo "✅ Logged in to GHCR"
    else
        echo "❌ No PAT available for GHCR login"
        exit 1
    fi
}

pull_image() {
    local service_name=$1
    local pull_tag=$2

    echo "Pulling ${service_name}:${pull_tag}..."

    if [ "$DRY_RUN" = true ]; then
        echo "  Would pull: ${IMAGE_PREFIX}/${service_name}:${pull_tag}"
        echo "  Would tag as: ${service_name}:latest"
        echo "✅ ${service_name} (dry run)"
    else
        docker pull "${IMAGE_PREFIX}/${service_name}:${pull_tag}"

        docker tag "${IMAGE_PREFIX}/${service_name}:${pull_tag}" "${service_name}:latest"

        echo "✅ ${service_name} pulled (${pull_tag}) and tagged as ${service_name}:latest"
    fi
}

echo "Pulling EagleGCS images from GitHub Container Registry..."
echo "Core services (gcs_fe, gcs_be, agents_manager) tag: ${CORE_TAG}"
echo "Other services tag: latest"
echo "Registry: ${IMAGE_PREFIX}"
if [ "$DRY_RUN" = true ]; then
    echo "DRY RUN MODE - No images will be pulled"
fi
echo ""

check_docker_installation

validate_and_get_pat

if [ "$DRY_RUN" = false ]; then
    login_to_ghcr
fi

echo "Pulling core services with tag: ${CORE_TAG}..."
echo ""

for service in "${CORE_SERVICES[@]}"; do
    pull_image "$service" "$CORE_TAG"
done

echo ""
echo "Pulling other services with tag: latest..."
echo ""

for service in "${OTHER_SERVICES[@]}"; do
    pull_image "$service" "latest"
done

echo ""
echo "Pulling redis:latest..."
if [ "$DRY_RUN" = true ]; then
    echo "  Would pull: redis:latest"
    echo "✅ redis (dry run)"
else
    docker pull redis:latest
    echo "✅ redis pulled successfully"
fi

echo ""
if [ "$DRY_RUN" = true ]; then
    echo "🎉 Dry run completed - no images were pulled!"
else
    echo "🎉 All images pulled successfully!"
    echo ""
    echo "Available images:"
    docker images | grep -E "(eaglegcs|redis)" | head -12
fi
echo ""
echo "You can now run: docker-compose -f docker-compose.prod.yml up -d"
