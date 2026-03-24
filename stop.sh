#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

show_help() {
    echo "Usage: $0 [<version>] [docker compose down options...]"
    echo ""
    echo "  No <version>  — stop the default stack (docker-compose.yml)."
    echo "  <version>     — stop docker-compose.<version>.yml (e.g. ukraine)."
    echo ""
    echo "Examples:"
    echo "  $0"
    echo "  $0 ukraine"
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
        echo "Warning: $COMPOSE_FILE not found; skipping stop for version '$VERSION'." >&2
        exit 0
    fi
    docker compose -f "$COMPOSE_FILE" down --timeout 2 "$@"
else
    docker compose -f docker-compose.yml down --timeout 2 "$@"
fi
