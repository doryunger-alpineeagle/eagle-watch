#!/bin/bash

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

VERSION="ukraine"
BROWSER="chromium"

while [[ $# -gt 0 ]]; do
    case $1 in
        --version)
            VERSION="$2"
            shift 2
            ;;
        *)
            print_message "$RED" "Unknown option: $1"
            print_message "$RED" "Usage: $0 [--version <version>]"
            exit 1
            ;;
    esac
done

print_message "$BLUE" "EagleGCS Auto-Startup Script"
print_message "$BLUE" "Version: $VERSION"
print_message "$BLUE" "Browser: $BROWSER"
echo ""

check_internet_connection() {
    print_message "$YELLOW" "Checking internet connection..."
    if ping -c 1 8.8.8.8 > /dev/null 2>&1; then
        print_message "$GREEN" "Internet connection available"
        return 0
    else
        print_message "$YELLOW" "No internet connection detected"
        return 1
    fi
}

check_eaglegcs_images() {
    print_message "$YELLOW" "Checking for EagleGCS Docker images..."
    
    local required_images=(
        "eaglegcs-agents_manager"
        "eaglegcs-silvus_manager"
        "eaglegcs-command_manager"
        "eaglegcs-gcs_be"
        "eaglegcs-gcs_fe"
        "eaglegcs-video"
        "eaglegcs-video_replay"
        "eaglegcs-chrony"
    )
    
    local missing_images=()
    
    for image in "${required_images[@]}"; do
        if ! docker images | grep -q "^$image.*latest"; then
            missing_images+=("$image")
        fi
    done
    
    if [ ${#missing_images[@]} -eq 0 ]; then
        print_message "$GREEN" "All EagleGCS images found"
        return 0
    else
        print_message "$RED" "Missing images: ${missing_images[*]}"
        return 1
    fi
}

pull_new_images() {
    print_message "$YELLOW" "Internet available - checking for new images..."
    
    if [ -f "./scripts/pull_images.sh" ]; then
        print_message "$YELLOW" "Pulling latest images from registry..."
        ./scripts/pull_images.sh
        print_message "$GREEN" "Image update completed"
    else
        print_message "$RED" "pull_images.sh not found"
        return 1
    fi
}

run_setup() {
    print_message "$YELLOW" "Running setup script..."
    
    if [ -f "./setup.sh" ]; then
        ./setup.sh
        print_message "$GREEN" "Setup completed"
    else
        print_message "$RED" "setup.sh not found in current directory"
        exit 1
    fi
}

check_services_running() {
    print_message "$YELLOW" "Checking if EagleGCS services are running..."
    
    if docker ps --format "table {{.Names}}" | grep -q "eaglegcs"; then
        print_message "$GREEN" "EagleGCS services are running"
        return 0
    else
        print_message "$RED" "EagleGCS services are not running"
        return 1
    fi
}

start_services() {
    print_message "$YELLOW" "Starting EagleGCS services..."
    if [ -f "./restart.sh" ]; then
        print_message "$YELLOW" "Running: ./restart.sh --skip-build $VERSION"
        if ./restart.sh --skip-build "$VERSION"; then
            print_message "$GREEN" "Services started successfully"
        else
            print_message "$RED" "Failed to start services with restart.sh"
            print_message "$YELLOW" "Trying alternative: ./run.sh $VERSION"
            if ./run.sh "$VERSION"; then
                print_message "$GREEN" "Services started with run.sh"
            else
                print_message "$RED" "Failed to start services with run.sh"
                exit 1
            fi
        fi
    else
        print_message "$RED" "restart.sh not found in current directory"
        print_message "$YELLOW" "Available files: $(ls -la *.sh 2>/dev/null || echo 'no .sh files found')"
        exit 1
    fi
}

check_browser_tab() {
    print_message "$YELLOW" "Checking for browser tab with localhost:3001..."
    
    if pgrep -f chromium > /dev/null; then
        if command -v wmctrl &> /dev/null; then
            if wmctrl -l | grep -q "localhost:3001"; then
                print_message "$GREEN" "Chromium tab with localhost:3001 found"
                return 0
            else
                print_message "$YELLOW" "Chromium is running but no localhost:3001 tab found"
                return 1
            fi
        else
            print_message "$YELLOW" "wmctrl not available - cannot check for existing tabs"
            return 1
        fi
    else
        print_message "$RED" "Chromium is not running"
        return 1
    fi
}


wait_for_services() {
    print_message "$YELLOW" "Waiting for EagleGCS frontend to be ready..."
    
    local max_attempts=15
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s http://localhost:3001 > /dev/null 2>&1; then
            print_message "$GREEN" "EagleGCS frontend is ready"
            return 0
        fi
        
        print_message "$YELLOW" "Attempt $attempt/$max_attempts - Frontend not ready yet..."
        sleep 2
        ((attempt++))
    done
    
    print_message "$RED" "Frontend did not become ready within expected time"
    print_message "$YELLOW" "Checking service logs for errors..."
    if command -v docker &> /dev/null; then
        docker compose -p eaglegcs logs --tail=20 2>/dev/null || print_message "$YELLOW" "Could not retrieve service logs"
    else
        print_message "$YELLOW" "Docker not available for log checking"
    fi
    return 1
}



main() {
    print_message "$BLUE" "Starting EagleGCS auto-startup process..."
    echo ""

    if [ -n "${EAGLEGCS_DIR:-}" ]; then
        EAGLEGCS_DIR="$EAGLEGCS_DIR"
        print_message "$YELLOW" "Using EAGLEGCS_DIR from environment: $EAGLEGCS_DIR"
    else
        EAGLEGCS_DIR=$(pwd)
        print_message "$YELLOW" "EAGLEGCS_DIR not set, using current directory: $EAGLEGCS_DIR"
    fi
    STARTUP_SCRIPT="$EAGLEGCS_DIR/scripts/ubuntu_startup.sh"



    if check_internet_connection; then
        if check_eaglegcs_images; then
            pull_new_images
        else
            print_message "$YELLOW" "No images found, running setup..."
            run_setup
        fi
    else
        if check_eaglegcs_images; then
            print_message "$GREEN" "Using existing images (no internet)"
        else
            print_message "$RED" "No images available and no internet connection"
            print_message "$RED" "Cannot proceed without images"
            print_message "$YELLOW" "Please ensure images are built during initial setup"
            exit 1
        fi
    fi
    
    if ! check_services_running; then
        print_message "$YELLOW" "Services not running, starting them..."
        start_services
    fi
    
    if ! wait_for_services; then
        print_message "$RED" "Services failed to start properly"
        print_message "$YELLOW" "Troubleshooting tips:"
        print_message "$YELLOW" "   - Check Docker is running: sudo systemctl status docker"
        print_message "$YELLOW" "   - Check service logs: docker compose -p eaglegcs logs"
        print_message "$YELLOW" "   - Verify port 3001 is not in use: sudo lsof -i :3001"
        exit 1
    fi
    
    if ! check_browser_tab; then
        print_message "$YELLOW" "Browser not found, opening new tab..."
        chromium --new-tab "http://localhost:3001" &
    fi
    
    echo ""
    print_message "$GREEN" "EagleGCS startup completed successfully!"
    print_message "$GREEN" "Frontend available at: http://localhost:3001"
    print_message "$GREEN" "To stop services: ./stop.sh"
}

main "$@"
