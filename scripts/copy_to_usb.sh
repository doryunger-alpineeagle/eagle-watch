#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

# EagleGCS Copy to USB Script
# This script copies all necessary files from the project to a USB stick for deployment

# Check if correct number of arguments provided
if [ $# -ne 2 ]; then
    echo "Usage: $0 <tarball_path> <usb_path>"
    echo ""
    echo "Description:"
    echo "  Copies EagleGCS_POC files and Docker images to USB stick for deployment"
    echo ""
    echo "Arguments:"
    echo "  <tarball_path>  Path to the Docker images tarball"
    echo "  <usb_path>      Path where the USB stick is mounted"
    echo ""
    echo "Example: $0 gcs_production_images-a95a4ea.tar /media/usb"
    exit 1
fi

TARBALL_PATH="$1"
USB_PATH="$2"

# Get the directory where this script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Get the project root directory (parent of scripts directory)
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Convert tarball path to absolute path if it's relative
if [[ "$TARBALL_PATH" != /* ]]; then
    TARBALL_PATH="$(cd "$(dirname "$TARBALL_PATH")" && pwd)/$(basename "$TARBALL_PATH")"
fi

# Check if tarball exists
if [ ! -f "$TARBALL_PATH" ]; then
    echo "Error: Tarball '$TARBALL_PATH' not found!"
    exit 1
fi

# Check if USB path exists
if [ ! -d "$USB_PATH" ]; then
    echo "Error: USB path '$USB_PATH' not found!"
    exit 1
fi

echo "Copying EagleGCS files to USB stick at: $USB_PATH"
echo "Using tarball: $TARBALL_PATH"
echo "Project root: $PROJECT_ROOT"

# Change to project root directory
cd "$PROJECT_ROOT"

# Create directory structure
echo "Creating directory structure..."
mkdir -p "$USB_PATH/EagleGCS_POC"
mkdir -p "$USB_PATH/images"

# Copy directories
echo "Copying directories..."
cp -r config/ "$USB_PATH/EagleGCS_POC/"
cp -r scripts/ "$USB_PATH/EagleGCS_POC/"
cp -r deployment_setup/ "$USB_PATH/EagleGCS_POC/"

# Copy files
echo "Copying files..."
cp docker-compose.prod.yml "$USB_PATH/EagleGCS_POC/"
cp docker-compose.yml "$USB_PATH/EagleGCS_POC/"
cp run.sh "$USB_PATH/EagleGCS_POC/"

# Copy management scripts (excluding build.sh as building is not done on deployed systems)
echo "Copying management scripts..."
cp restart.sh "$USB_PATH/EagleGCS_POC/"
cp stop.sh "$USB_PATH/EagleGCS_POC/"
cp start.sh "$USB_PATH/EagleGCS_POC/"

# Copy tarball to images directory
echo "Copying Docker images tarball..."
cp "$TARBALL_PATH" "$USB_PATH/images/"

# Sync to ensure all data is written to USB
echo "Syncing data to USB stick..."
sync

echo ""
echo "USB copy operation complete!"
echo ""
echo "USB structure:"
echo "$USB_PATH/"
echo "├── EagleGCS_POC/"
echo "│   ├── config/"
echo "│   ├── scripts/"
echo "│   ├── deployment_setup/"
echo "│   │   └── wsl_setup/"
echo "│   │       └── install.sh       (main installation script)"
echo "│   ├── docker-compose.prod.yml"
echo "│   ├── docker-compose.yml"
echo "│   ├── run.sh"
echo "│   ├── restart.sh"
echo "│   ├── stop.sh"
echo "│   └── start.sh"
echo "└── images/"
echo "    └── $(basename "$TARBALL_PATH")"
echo ""
echo "Installation Instructions:"
echo "  1. Run the master installation script: ./EagleGCS_POC/deployment_setup/wsl_setup/install.sh <usb_mount_path>"
echo "  2. The script will automatically handle the complete installation process"
echo ""
echo "Installation Process:"
echo "  1. Copy files from USB to target machine"
echo "  2. Set up execution rights for all scripts"
echo "  3. Load Docker images"
echo "  4. [WSL Only] Set up WSL environment"
echo "  5. [WSL Only] Create desktop shortcut"
echo ""
echo "Management scripts available:"
echo "  ./run.sh <environment>            - Run application"
echo "  ./stop.sh                         - Stop application"
echo "  ./restart.sh --skip-build <env>   - Restart application (build step skipped)"
echo ""
echo "Note: Build functionality is not available on deployed systems."
echo "All images are pre-built and included in the tarball."
echo ""
echo "Ready for deployment!" 