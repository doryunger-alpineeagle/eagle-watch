#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# Get the latest git hash
GITHASH=$(git rev-parse HEAD)

echo "Saving video Docker image with git hash: $GITHASH"

# Save the video Docker image
docker save -o gcs_video_image-${GITHASH}.tar \
  eaglegcs-video:latest

# Set proper permissions so the file can be read by all users
chmod 644 gcs_video_image-${GITHASH}.tar

echo "Video Docker image saved to: gcs_video_image-${GITHASH}.tar"













