#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

validate_version() {
    local version=$1
    local config_file="config/version_configuration.json"

    if ! jq -e --arg version "$version" '.versions | has($version)' "$config_file" > /dev/null; then
        print_message "$RED" "Error: Invalid version '$version'. Valid versions are:"
        jq -r '.versions | keys[]' "$config_file" | while read -r valid_version; do
            echo "  - $valid_version"
        done
        exit 1
    fi
}

show_usage() {
    print_message "$RED" "Usage: $0 [<version>] [--layout monolith|split]"
    print_message "$RED" "  With <version>: generate docker-compose.<version>.yml (gcs_be/gcs_fe env only) and build it."
    print_message "$RED" "  With no arguments: build the default docker-compose.yml (legacy)."
    print_message "$RED" "Examples:"
    print_message "$RED" "  $0"
    print_message "$RED" "  $0 ukraine"
    print_message "$RED" "  $0 ukraine --layout split"
    exit 1
}

if ! command -v jq &> /dev/null; then
    print_message "$RED" "Error: jq is not installed."
    print_message "$RED" "  Ubuntu/Debian: sudo apt-get install jq"
    exit 1
fi

if ! command -v python3 &> /dev/null; then
    print_message "$RED" "Error: python3 is not installed."
    exit 1
fi

VERSION=""
LAYOUT="monolith"

while [[ $# -gt 0 ]]; do
    case $1 in
        --layout)
            LAYOUT="$2"
            shift 2
            ;;
        -*)
            print_message "$RED" "Unknown option: $1"
            show_usage
            ;;
        *)
            if [[ -z "$VERSION" ]]; then
                VERSION="$1"
            else
                print_message "$RED" "Error: Multiple versions specified."
                show_usage
            fi
            shift
            ;;
    esac
done

if [[ "$LAYOUT" != "monolith" && "$LAYOUT" != "split" ]]; then
    print_message "$RED" "Error: --layout must be monolith or split"
    exit 1
fi

# Legacy: no version → default stack only (used by restart.sh).
if [[ -z "$VERSION" ]]; then
    if [[ "$LAYOUT" != "monolith" ]]; then
        print_message "$RED" "Error: --layout requires a <version> (e.g. ./build.sh ukraine --layout split)"
        show_usage
    fi
    docker compose -f docker-compose.yml build
    exit 0
fi

validate_version "$VERSION"

if [[ ! -f "config/version_configuration.json" ]]; then
    print_message "$RED" "Error: config/version_configuration.json not found" >&2
    exit 1
fi

print_message "$GREEN" "Validating configuration for version: $VERSION"
./scripts/validate_config.py "$VERSION"

COMPOSE_OUT="docker-compose.${VERSION}.yml"

print_message "$GREEN" "Generating Docker Compose ($LAYOUT) → $COMPOSE_OUT"
python3 ./scripts/generate_compose.py "$VERSION" --layout "$LAYOUT" -o "$COMPOSE_OUT"

if [[ ! -f "$COMPOSE_OUT" ]]; then
    print_message "$RED" "Error: Failed to generate $COMPOSE_OUT"
    exit 1
fi

if ! docker compose -f "$COMPOSE_OUT" config > /dev/null 2>&1; then
    print_message "$RED" "Error: Invalid generated compose file: $COMPOSE_OUT" >&2
    exit 1
fi

print_message "$GREEN" "Building images from $COMPOSE_OUT..."
docker compose -f "$COMPOSE_OUT" build

print_message "$GREEN" "Build completed successfully."
