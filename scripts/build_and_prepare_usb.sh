#!/bin/bash

set -euo pipefail # Exit on any error, undefined variables, and pipe failures

echo "=== EagleGCS Build & Prepare USB Script ==="

# Function to show usage
show_usage() {
    echo "Usage: $0 <usb_path>"
    echo ""
    echo "Description:"
    echo "  Build Docker images and prepare USB stick for EagleGCS_POC deployment"
    echo "  This script performs the following steps:"
    echo "  1. Checks if USB stick is present and accessible"
    echo "  2. Saves Docker images to tarball"
    echo "  3. Prepares USB stick with all necessary files"
    echo ""
    echo "Arguments:"
    echo "  <usb_path>  Path where the USB stick is mounted (e.g., /media/usb, /mnt/usb)"
    echo ""
    echo "Examples:"
    echo "  $0 /media/usb"
    echo "  $0 /mnt/usb"
    echo ""
    echo "Prerequisites:"
    echo "  - USB stick must be mounted and accessible"
    echo "  - Docker must be running with all EagleGCS images built"
    echo "  - Sufficient disk space for Docker image tarball (~8GB)"
    echo "  - Write permissions to USB stick"
    echo ""
}

# Function to check USB stick accessibility
check_usb_accessibility() {
    local usb_path="$1"
    
    echo "[INFO] Checking USB stick accessibility..."
    
    # Check if path exists
    if [ ! -d "$usb_path" ]; then
        echo "[ERROR] USB path does not exist: $usb_path"
        return 1
    fi
    
    # Check if path is writable
    if [ ! -w "$usb_path" ]; then
        echo "[ERROR] USB path is not writable: $usb_path"
        echo "[ERROR] Please check permissions or remount the USB stick"
        return 1
    fi
    
    # Try to create a test file to verify write access
    local test_file="$usb_path/.write_test_$$"
    if ! touch "$test_file" 2>/dev/null; then
        echo "[ERROR] Cannot write to USB stick: $usb_path"
        echo "[ERROR] Please check if the USB stick is properly mounted and not read-only"
        return 1
    fi
    
    # Clean up test file
    rm -f "$test_file" 2>/dev/null || true
    
    # Check available space (require at least 5GB for safety)
    local available_space
    available_space=$(df "$usb_path" | awk 'NR==2 {print $4}')
    local required_space=$((5 * 1024 * 1024)) # 5GB in KB
    
    if [ "$available_space" -lt "$required_space" ]; then
        echo "[ERROR] Insufficient space on USB stick"
        echo "[ERROR] Available: $(($available_space / 1024 / 1024))GB, Required: 8GB"
        return 1
    fi
    
    echo "[OK] USB stick is accessible and has sufficient space"
    echo "[INFO] Available space: $(($available_space / 1024 / 1024))GB"
    return 0
}

# Function to check Docker prerequisites
check_docker_prerequisites() {
    echo "[INFO] Checking Docker prerequisites..."
    
    # Check if Docker is running
    if ! docker info >/dev/null 2>&1; then
        echo "[ERROR] Docker is not running or not accessible"
        echo "[ERROR] Please start Docker and ensure you have proper permissions"
        return 1
    fi
    
    # Check if required images exist
    local required_images=(
        "eaglegcs-agents_manager:latest"
        "eaglegcs-silvus_manager:latest"
        "eaglegcs-command_manager:latest"
        "eaglegcs-gcs_be:latest"
        "eaglegcs-gcs_fe:latest"
        "eaglegcs-video:latest"
        "eaglegcs-chrony:latest"
        "redis:latest"
    )
    
    local missing_images=()
    for image in "${required_images[@]}"; do
        if ! docker image inspect "$image" >/dev/null 2>&1; then
            missing_images+=("$image")
        fi
    done
    
    if [ ${#missing_images[@]} -gt 0 ]; then
        echo "[ERROR] Missing Docker images:"
        for image in "${missing_images[@]}"; do
            echo "  - $image"
        done
        echo "[ERROR] Please build all required images first using: ./build.sh"
        return 1
    fi
    
    echo "[OK] All required Docker images are available"
    return 0
}

# Function to execute script with error handling
execute_script() {
    local script_path="$1"
    local script_name="$(basename "$script_path")"
    local description="$2"
    shift 2  # Remove first two arguments, rest are script arguments
    
    echo ""
    echo "[INFO] Executing: $description"
    echo "[INFO] Script: $script_path"
    
    if [ ! -f "$script_path" ]; then
        echo "[ERROR] Script not found: $script_path"
        exit 1
    fi
    
    if [ ! -x "$script_path" ]; then
        echo "[INFO] Making script executable: $script_path"
        chmod +x "$script_path"
    fi
    
    echo "[INFO] Running: $script_name $*"
    if bash "$script_path" "$@"; then
        echo "[OK] Successfully completed: $description"
    else
        echo "[ERROR] Failed to execute: $description"
        echo "[ERROR] Script: $script_path"
        exit 1
    fi
}

# Check for help flag
if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
    show_usage
    exit 0
fi

# Check if correct number of arguments provided
if [ $# -ne 1 ]; then
    echo "[ERROR] Incorrect number of arguments provided"
    echo ""
    show_usage
    exit 1
fi

USB_PATH="$1"

# Get the directory where this script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "[INFO] Script directory: $SCRIPT_DIR"
echo "[INFO] Project root: $PROJECT_ROOT"
echo "[INFO] Target USB path: $USB_PATH"

# Step 1: Check USB stick accessibility
echo ""
echo "=== Step 1: USB Accessibility Check ==="
if ! check_usb_accessibility "$USB_PATH"; then
    echo "[ERROR] USB accessibility check failed"
    exit 1
fi

# Step 2: Check Docker prerequisites
echo ""
echo "=== Step 2: Docker Prerequisites Check ==="
if ! check_docker_prerequisites; then
    echo "[ERROR] Docker prerequisites check failed"
    exit 1
fi

# Step 3: Save Docker images
echo ""
echo "=== Step 3: Saving Docker Images ==="
cd "$PROJECT_ROOT"
execute_script "$SCRIPT_DIR/save_docker_images.sh" "Save Docker images to tarball"

# Find the generated tarball
GITHASH=$(git rev-parse HEAD)
TARBALL_NAME="gcs_production_images-${GITHASH}.tar"
TARBALL_PATH="$PROJECT_ROOT/$TARBALL_NAME"

if [ ! -f "$TARBALL_PATH" ]; then
    echo "[ERROR] Docker images tarball not found: $TARBALL_PATH"
    exit 1
fi

echo "[OK] Docker images saved to: $TARBALL_PATH"
TARBALL_SIZE=$(du -h "$TARBALL_PATH" | cut -f1)
echo "[INFO] Tarball size: $TARBALL_SIZE"

# Step 4: Prepare USB stick
echo ""
echo "=== Step 4: Preparing USB Stick ==="
execute_script "$SCRIPT_DIR/copy_to_usb.sh" "Prepare USB stick with all files" "$TARBALL_PATH" "$USB_PATH"

# Step 5: Verification
echo ""
echo "=== Step 5: Final Verification ==="
echo "[INFO] Verifying USB stick contents..."

# Check if key files exist on USB
KEY_FILES=(
    "$USB_PATH/EagleGCS_POC/deployment_setup/wsl_setup/install.sh"
    "$USB_PATH/EagleGCS_POC/docker-compose.yml"
    "$USB_PATH/EagleGCS_POC/run.sh"
    "$USB_PATH/images/$TARBALL_NAME"
)

for file in "${KEY_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "[OK] Found: $(basename "$file")"
    else
        echo "[ERROR] Missing: $(basename "$file")"
        exit 1
    fi
done

# Check USB space after preparation
echo "[INFO] USB space after preparation:"
df -h "$USB_PATH" | tail -n 1

echo ""
echo "=== Build & USB Preparation Complete ==="
echo "[OK] Docker images built and USB stick successfully prepared for deployment!"
echo ""
echo "USB Contents Summary:"
echo "  Location: $USB_PATH"
echo "  Install script: EagleGCS_POC/deployment_setup/wsl_setup/install.sh"
echo "  Docker images: images/$TARBALL_NAME ($TARBALL_SIZE)"
echo "  EagleGCS_POC: Complete application files"
echo ""
echo "Deployment Instructions:"
echo "  1. Take the USB stick to the target machine"
echo "  2. Mount the USB stick (e.g., to /mnt/usb)"
echo "  3. Run: ./EagleGCS_POC/deployment_setup/wsl_setup/install.sh /mnt/usb"
echo "  4. Follow the installation prompts"
echo ""
echo "The installation script will automatically:"
echo "  - Copy all files to the target machine"
echo "  - Set up execution rights"
echo "  - Load Docker images"
echo "  - Configure WSL environment (if applicable)"
echo "  - Create desktop shortcuts (if applicable)"
echo ""
echo "Build and USB preparation completed successfully!" 
