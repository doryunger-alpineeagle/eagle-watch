#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

show_help() {
    echo "Usage: $0 [<version>] [service names...]"
    echo ""
    echo "  No <version>  — start the default stack (docker-compose.yml)."
    echo "  <version>     — start docker-compose.<version>.yml (generate with ./build.sh <version> first)."
    echo ""
    echo "Examples:"
    echo "  $0"
    echo "  $0 ukraine"
    echo "  $0 ukraine gcs_be   # split layout: start only listed services"
    exit 0
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    show_help
fi

if [[ $# -ge 1 && "$1" != -* ]]; then
    VERSION="$1"
    shift
    COMPOSE_FILE="docker-compose.${VERSION}.yml"
    if [[ ! -f "$COMPOSE_FILE" ]]; then
        echo "Error: $COMPOSE_FILE not found. Run: ./build.sh $VERSION" >&2
        exit 1
    fi
    docker compose -f "$COMPOSE_FILE" up -d "$@"
else
    docker compose -f docker-compose.yml up -d "$@"
fi
