#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Get the latest git hash
GITHASH=$(git rev-parse HEAD)

echo "Saving Docker images with git hash: $GITHASH"

# Save all Docker images
docker save -o gcs_production_images-${GITHASH}.tar \
  eaglegcs-agents_manager:latest \
  eaglegcs-silvus_manager:latest \
  eaglegcs-command_manager:latest \
  eaglegcs-gcs_be:latest \
  eaglegcs-gcs_fe:latest \
  redis:latest

# Set proper permissions so the file can be read by all users
chmod 644 gcs_production_images-${GITHASH}.tar

echo "Docker images saved to: gcs_production_images-${GITHASH}.tar" 
