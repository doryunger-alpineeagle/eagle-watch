#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

show_usage() {
    echo "Usage: $0 <version> [--layout monolith|split]"
    echo ""
    echo "Uses docker-compose.<version>.yml (generates via build.sh if missing)."
    echo "Compose includes only eagle-watch GCS services (monolith or gcs_be/gcs_fe split)."
    echo ""
    echo "Available versions:"
    jq -r '.versions | keys[]' config/version_configuration.json 2>/dev/null || true
    exit 1
}

if [[ $# -lt 1 ]]; then
    show_usage
fi

VERSION="$1"
shift

LAYOUT="monolith"
while [[ $# -gt 0 ]]; do
    case $1 in
        --layout)
            LAYOUT="${2:-}"
            if [[ -z "$LAYOUT" ]]; then
                echo "Error: --layout requires monolith or split" >&2
                exit 1
            fi
            shift 2
            ;;
        *)
            echo "Error: Unknown option '$1'" >&2
            show_usage
            ;;
    esac
done

if [[ "$LAYOUT" != "monolith" && "$LAYOUT" != "split" ]]; then
    echo "Error: --layout must be monolith or split" >&2
    exit 1
fi

if ! command -v jq &> /dev/null; then
    echo "Error: jq is not installed." >&2
    exit 1
fi

if ! jq -e ".versions[\"$VERSION\"]" config/version_configuration.json > /dev/null 2>&1; then
    echo "Error: Version '$VERSION' not found in config/version_configuration.json" >&2
    show_usage
fi

COMPOSE_FILE="docker-compose.${VERSION}.yml"

if [[ -f "$COMPOSE_FILE" ]]; then
    echo "Using existing $COMPOSE_FILE"
    docker compose -f "$COMPOSE_FILE" up -d
else
    echo "No $COMPOSE_FILE found; generating and building (layout: $LAYOUT)..."
    ./build.sh "$VERSION" --layout "$LAYOUT"
    if [[ ! -f "$COMPOSE_FILE" ]]; then
        echo "Error: Failed to generate $COMPOSE_FILE" >&2
        exit 1
    fi
    docker compose -f "$COMPOSE_FILE" up -d
fi
