#!/bin/bash

set -e

echo "Running sandbox tests..."
echo "========================"

if command -v pytest &> /dev/null; then
    pytest tests/ -v "$@"
else
    echo "Error: pytest not found. Install with: pip install pytest"
    exit 1
fi
