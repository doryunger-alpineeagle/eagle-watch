#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

show_help() {
    echo "Usage: $0 [OPTIONS] [<version>]"
    echo ""
    echo "Restart Eagle Watch using a versioned compose file (docker-compose.<version>.yml),"
    echo "or the default docker-compose.yml if <version> is omitted."
    echo ""
    echo "Options:"
    echo "  -h, --help       Show this help message and exit"
    echo "  --skip-build     Skip ./build.sh (only stop and start)"
    echo "  --layout <name>  monolith or split (only when building; default: monolith)"
    echo ""
    echo "Examples:"
    echo "  $0                    # legacy: default compose only"
    echo "  $0 ukraine"
    echo "  $0 --skip-build ukraine"
    echo "  $0 --layout split ukraine"
    echo ""
    echo "Steps:"
    echo "  1. ./stop.sh [<version>]"
    echo "  2. ./build.sh [<version>] [--layout ...]   (unless --skip-build)"
    echo "  3. ./run.sh [<version>]"
}

SKIP_BUILD=false
LAYOUT="monolith"
VERSION=""

while [[ $# -gt 0 ]]; do
    case $1 in
        -h|--help)
            show_help
            exit 0
            ;;
        --skip-build)
            SKIP_BUILD=true
            shift
            ;;
        --layout)
            if [[ -z "${2:-}" ]]; then
                echo "Error: --layout requires monolith or split" >&2
                exit 1
            fi
            LAYOUT="$2"
            shift 2
            ;;
        -*)
            echo "Error: Unknown option '$1'" >&2
            show_help
            exit 1
            ;;
        *)
            if [[ -z "$VERSION" ]]; then
                VERSION="$1"
            else
                echo "Error: Unexpected argument '$1'" >&2
                show_help
                exit 1
            fi
            shift
            ;;
    esac
done

if [[ "$LAYOUT" != "monolith" && "$LAYOUT" != "split" ]]; then
    echo "Error: --layout must be monolith or split" >&2
    exit 1
fi

if [[ -z "$VERSION" ]]; then
    echo "Restarting Eagle Watch (default docker-compose.yml)..."
    ./stop.sh
    if [[ "$SKIP_BUILD" == false ]]; then
        ./build.sh
    else
        echo "(Build skipped)"
    fi
    ./run.sh
    echo "Eagle Watch restarted (default stack)."
    exit 0
fi

echo "Restarting Eagle Watch with version: $VERSION (layout: $LAYOUT)"
if [[ "$SKIP_BUILD" == true ]]; then
    echo "(Build step skipped)"
fi
echo "=========================================="

echo "Step 1: Stopping..."
./stop.sh "$VERSION"

if [[ "$SKIP_BUILD" == false ]]; then
    echo "Step 2: Building..."
    ./build.sh "$VERSION" --layout "$LAYOUT"
    echo "Step 3: Starting..."
else
    echo "Step 2: Skipping build..."
    echo "Step 3: Starting..."
fi

./run.sh "$VERSION"

echo "Eagle Watch restarted with version: $VERSION"
