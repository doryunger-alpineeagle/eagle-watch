#!/bin/bash

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' 

print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}


PACKAGE_NAME="eaglegcs_ubuntu_deployment"
VERSION=${1:-local}

print_message "$GREEN" "Creating Ubuntu deployment package for version: $VERSION"


mkdir -p "$PACKAGE_NAME"

print_message "$YELLOW" "Copying essential files..."


cp -r config "$PACKAGE_NAME/"


cp run.sh "$PACKAGE_NAME/"
cp stop.sh "$PACKAGE_NAME/"

# Copy the eagle logo for desktop shortcut
if [ -f "ae_logo.png" ]; then
    cp ae_logo.png "$PACKAGE_NAME/"
    print_message "$GREEN" "Eagle logo copied to package"
else
    print_message "$YELLOW" "ae_logo.png not found, desktop shortcut will use default icon"
fi

mkdir -p "$PACKAGE_NAME/scripts"
cp scripts/validate_config.py "$PACKAGE_NAME/scripts/"
cp scripts/generate_compose.py "$PACKAGE_NAME/scripts/"
cp scripts/pull_images.sh "$PACKAGE_NAME/scripts/"
cat > "$PACKAGE_NAME/scripts/ubuntu_startup.sh" << 'EOF'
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

# Version is hardcoded during package creation
VERSION="VERSION_PLACEHOLDER"
BROWSER="chromium"  # Always use chromium

print_message "$BLUE" " EagleGCS Auto-Startup Script"
print_message "$BLUE" "Version: $VERSION (hardcoded)"
print_message "$BLUE" "Browser: $BROWSER (fixed)"
echo ""

# Show usage if help requested
if [[ "$1" == "-h" || "$1" == "--help" ]]; then
    echo "Usage: $0"
    echo ""
    echo "Start EagleGCS with the hardcoded version: $VERSION"
    echo ""
    echo "This script will:"
    echo "  1. Check for required Docker images"
    echo "  2. Run setup if images are missing"
    echo "  3. Start EagleGCS services"
    echo "  4. Wait for services to be ready"
    echo "  5. Open browser tab"
    echo ""
    echo "Note: Version is hardcoded during package creation and cannot be changed."
    echo "To use a different version, create a new deployment package."
    exit 0
fi

check_eaglegcs_images() {
    print_message "$YELLOW" " Checking for EagleGCS Docker images..."
    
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
        print_message "$GREEN" " All EagleGCS images found"
        return 0
    else
        print_message "$RED" " Missing images: ${missing_images[*]}"
        return 1
    fi
}

run_setup() {
    print_message "$YELLOW" " Running setup script..."
    print_message "$YELLOW" "Changing to EagleGCS directory: $EAGLEGCS_DIR"
    cd "$EAGLEGCS_DIR"
    
    if [ -f "./setup.sh" ]; then
        ./setup.sh
        print_message "$GREEN" " Setup completed"
    else
        print_message "$RED" " setup.sh not found in directory: $EAGLEGCS_DIR"
        print_message "$RED" " Available files: $(ls -la)"
        exit 1
    fi
}

check_services_running() {
    print_message "$YELLOW" " Checking if EagleGCS services are running..."
    
    if docker ps --format "table {{.Names}}" | grep -q "eaglegcs"; then
        print_message "$GREEN" " EagleGCS services are running"
        return 0
    else
        print_message "$RED" " EagleGCS services are not running"
        return 1
    fi
}

start_services() {
    print_message "$YELLOW" " Starting EagleGCS services..."
    print_message "$YELLOW" "Changing to EagleGCS directory: $EAGLEGCS_DIR"
    cd "$EAGLEGCS_DIR"
    
    if [ -f "./restart.sh" ]; then
        print_message "$YELLOW" "Opening browser while services initialize..."
        chromium &
        print_message "$GREEN" "Browser opened"
        
        ./restart.sh --skip-build "$VERSION"
        print_message "$GREEN" " Services started"
    else
        print_message "$RED" " restart.sh not found in directory: $EAGLEGCS_DIR"
        print_message "$RED" " Available files: $(ls -la)"
        exit 1
    fi
}


wait_for_services() {
    print_message "$YELLOW" "Waiting for EagleGCS frontend to be ready..."
    
    local max_attempts=60
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s http://localhost:3001 > /dev/null 2>&1; then
            print_message "$GREEN" " EagleGCS frontend is ready"
            print_message "$YELLOW" "Navigating browser to localhost:3001..."
            chromium --new-tab "http://localhost:3001" &
            print_message "$GREEN" "Browser navigated to EagleGCS"
            return 0
        fi
        
        if [ $((attempt % 10)) -eq 0 ]; then
            print_message "$YELLOW" "Attempt $attempt/$max_attempts - Frontend not ready yet..."
            print_message "$YELLOW" " Checking Docker services status..."
            docker ps --format "table {{.Names}}\t{{.Status}}" | grep eaglegcs || print_message "$YELLOW" "   No EagleGCS containers found"
        fi
        
        sleep 2
        ((attempt++))
    done
    
    print_message "$RED" " Frontend did not become ready within expected time"
    print_message "$YELLOW" " Checking service logs for errors..."
    docker compose -p eaglegcs logs --tail=20
    return 1
}

main() {
    print_message "$BLUE" "Starting EagleGCS auto-startup process..."
    echo ""
    
    # Get the current directory (where EagleGCS is installed)
    # Use EAGLEGCS_DIR environment variable if set, otherwise use current directory
    if [ -n "${EAGLEGCS_DIR:-}" ]; then
        EAGLEGCS_DIR="$EAGLEGCS_DIR"
        print_message "$YELLOW" " Using EAGLEGCS_DIR from environment: $EAGLEGCS_DIR"
    else
        EAGLEGCS_DIR=$(pwd)
        print_message "$YELLOW" "EAGLEGCS_DIR not set, using current directory: $EAGLEGCS_DIR"
    fi
    STARTUP_SCRIPT="$EAGLEGCS_DIR/scripts/ubuntu_startup.sh"

    # Step 1: Check for images
    if ! check_eaglegcs_images; then
        print_message "$YELLOW" " Images missing, running setup..."
        run_setup
    fi
    
    # Step 2: Check if services are running
    if ! check_services_running; then
        print_message "$YELLOW" " Services not running, starting them..."
        start_services
    fi
    
    # Step 3: Wait for services to be ready
    if ! wait_for_services; then
        print_message "$RED" " Services failed to start properly"
        print_message "$YELLOW" " Troubleshooting tips:"
        print_message "$YELLOW" "   - Check Docker is running: sudo systemctl status docker"
        print_message "$YELLOW" "   - Check service logs: docker compose -p eaglegcs logs"
        print_message "$YELLOW" "   - Verify port 3001 is not in use: sudo lsof -i :3001"
        print_message "$YELLOW" "   - Try restarting: ./restart.sh --skip-build"
        exit 1
    fi
    
    # Browser is already opened in start_services and navigated in wait_for_services
    
    echo ""
    print_message "$GREEN" " EagleGCS startup completed successfully!"
    print_message "$GREEN" " Frontend available at: http://localhost:3001"
    print_message "$GREEN" " To stop services: ./stop.sh"
    print_message "$GREEN" " To restart services: ./restart.sh --skip-build"
    
    # Close the terminal window after a short delay
    print_message "$YELLOW" "Closing terminal window in 3 seconds..."
    sleep 3
    exit 0
}

# Run main function
main "$@"
EOF


sed -i "s/VERSION_PLACEHOLDER/$VERSION/g" "$PACKAGE_NAME/scripts/ubuntu_startup.sh"

chmod +x "$PACKAGE_NAME/scripts/ubuntu_startup.sh"


# Copy the original restart.sh script
echo "Copying original restart.sh script..."
cp restart.sh "$PACKAGE_NAME/"
chmod +x "$PACKAGE_NAME/restart.sh"
cp build.sh "$PACKAGE_NAME/" 2>/dev/null || echo "build.sh not found, skipping"
cp docker-compose.yml "$PACKAGE_NAME/" 2>/dev/null || echo "docker-compose.yml not found, skipping"


cat > "$PACKAGE_NAME/setup.sh" << EOF
#!/bin/bash

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_message() {
    local color=\$1
    local message=\$2
    echo -e "\${color}\${message}\${NC}"
}

# Version is hardcoded during package creation
VERSION="$VERSION"
SETUP_AUTOSTART=\${2:-true}

print_message "$BLUE" "EagleGCS Comprehensive Setup"
print_message "$BLUE" "Version: $VERSION (hardcoded)"
print_message "$BLUE" "Browser: chromium (fixed)"
print_message "$BLUE" "Setup Autostart: $SETUP_AUTOSTART"
print_message "$BLUE" "Parameter 1: ${1:-not provided}"
echo ""

# Install wmctrl for browser tab management (one-time installation, non-critical)
print_message "$YELLOW" " Installing wmctrl for browser tab management..."
if ! command -v wmctrl &> /dev/null; then
    print_message "$YELLOW" " Installing wmctrl..."
    if sudo apt-get update && sudo apt-get install -y wmctrl; then
        print_message "$GREEN" " wmctrl installed successfully"
    else
        print_message "$YELLOW" "  wmctrl installation failed (non-critical)"
        print_message "$YELLOW" " Browser tab management may not work properly"
        print_message "$YELLOW" " You can install it manually later: sudo apt-get install wmctrl"
    fi
else
    print_message "$GREEN" " wmctrl already installed"
fi
echo ""

print_message "$YELLOW" "Setting up EagleGCS minimal deployment for version: $VERSION..."

chmod +x *.sh
chmod +x scripts/*.py

./scripts/validate_config.py "$VERSION"

echo "Generating docker-compose files..."
./build.sh "$VERSION" --use-images --tag latest

echo "Checking for required Docker images..."
if ! docker images | grep -q "eaglegcs-agents_manager"; then
    echo "EagleGCS images not found locally."
    echo "You can pull them using: ./scripts/pull_images.sh"
    echo "Or ensure they are available before running the application."
else
    echo "EagleGCS images found locally."
fi

print_message "$GREEN" " Basic setup completed!"

# Set fixed installation directory
print_message "$YELLOW" " Setting up fixed installation directory..."
EAGLEGCS_DIR="\$HOME/gcs"
SHELL_PROFILE=""
if [ -f "\$HOME/.bashrc" ]; then
    SHELL_PROFILE="\$HOME/.bashrc"
elif [ -f "\$HOME/.zshrc" ]; then
    SHELL_PROFILE="\$HOME/.zshrc"
elif [ -f "\$HOME/.profile" ]; then
    SHELL_PROFILE="\$HOME/.profile"
fi

    if [ -n "\$SHELL_PROFILE" ]; then
        print_message "$YELLOW" " Checking shell profile: \$SHELL_PROFILE"
        print_message "$YELLOW" " Shell profile permissions: \$(ls -la "\$SHELL_PROFILE")"
        
        # Check if EAGLEGCS_DIR is already set
        if ! grep -q "EAGLEGCS_DIR=" "\$SHELL_PROFILE"; then
            print_message "$YELLOW" " EAGLEGCS_DIR not found in shell profile, adding..."
            echo "" >> "\$SHELL_PROFILE"
            echo "# EagleGCS Environment Variables" >> "\$SHELL_PROFILE"
            echo "export EAGLEGCS_DIR=\"\$EAGLEGCS_DIR\"" >> "\$SHELL_PROFILE"
            print_message "$GREEN" " Added EAGLEGCS_DIR=\$EAGLEGCS_DIR to \$SHELL_PROFILE"
            print_message "$YELLOW" " Shell profile updated successfully"
        else
            print_message "$YELLOW" " EAGLEGCS_DIR already exists in shell profile, updating..."
            # Update existing EAGLEGCS_DIR
            sed -i "s|export EAGLEGCS_DIR=.*|export EAGLEGCS_DIR=\"\$EAGLEGCS_DIR\"|" "\$SHELL_PROFILE"
            print_message "$GREEN" " Updated EAGLEGCS_DIR=\$EAGLEGCS_DIR in \$SHELL_PROFILE"
            print_message "$YELLOW" " Shell profile updated successfully"
        fi
else
    print_message "$RED" " No shell profile found (.bashrc, .zshrc, or .profile)"
fi

# Update the default version in ubuntu_startup.sh
print_message "$YELLOW" " Updating default version in startup script..."
if [ -f "./scripts/ubuntu_startup.sh" ]; then
    # Update the DEFAULT_VERSION in ubuntu_startup.sh
    sed -i "s/DEFAULT_VERSION=\"local\"/DEFAULT_VERSION=\"$VERSION\"/" ./scripts/ubuntu_startup.sh
    print_message "$GREEN" " Updated startup script with version: $VERSION, browser: chromium"
else
    print_message "$YELLOW" "  ubuntu_startup.sh not found, skipping version update"
fi



if [ "\$SETUP_AUTOSTART" = "true" ]; then
    echo ""
    print_message "$BLUE" " Setting up auto-startup..."
    print_message "$YELLOW" " Autostart parameter: \$SETUP_AUTOSTART"
    print_message "$YELLOW" " First parameter: \$1"
    print_message "$YELLOW" " Current user: \$(whoami)"
    print_message "$YELLOW" " Home directory: \$HOME"
    
    # Use fixed installation directory
    EAGLEGCS_DIR="\$HOME/gcs"
    STARTUP_SCRIPT="\$EAGLEGCS_DIR/scripts/ubuntu_startup.sh"
    
    print_message "$YELLOW" " EagleGCS Directory: \$EAGLEGCS_DIR"
    print_message "$YELLOW" " Startup Script: \$STARTUP_SCRIPT"
    echo ""
    
    # Check if installation directory exists
    print_message "$YELLOW" " Checking if installation directory exists..."
    if [ ! -d "\$EAGLEGCS_DIR" ]; then
        print_message "$RED" " Installation directory not found: \$EAGLEGCS_DIR"
        print_message "$RED" "Please extract the package to \$HOME/gcs first"
        print_message "$RED" "Run: tar -xzf eaglegcs_minimal_deployment.tar.gz -C \$HOME"
        print_message "$RED" "Then run: mv \$HOME/eaglegcs_minimal_deployment \$HOME/gcs"
        exit 1
    fi
    
    # Check if startup script exists
    print_message "$YELLOW" " Checking if startup script exists..."
    if [ ! -f "\$STARTUP_SCRIPT" ]; then
        print_message "$RED" " Startup script not found: \$STARTUP_SCRIPT"
        print_message "$RED" "Please ensure the package is extracted to \$HOME/gcs"
        print_message "$RED" "Available files in \$EAGLEGCS_DIR: \$(ls -la "\$EAGLEGCS_DIR" 2>/dev/null || echo 'directory not accessible')"
        exit 1
    fi
    
    print_message "$GREEN" " Startup script found and accessible"
    print_message "$YELLOW" " Startup script permissions: \$(ls -la "\$STARTUP_SCRIPT")"
    
    # Ensure startup script is executable
    chmod +x "\$STARTUP_SCRIPT"
    print_message "$GREEN" " Startup script made executable"
    echo ""
    
    # Method 1: Desktop Entry (Recommended for GUI)
    print_message "$BLUE" " Method 1: Desktop Entry (Recommended for GUI users)"
    print_message "$YELLOW" "This creates an autostart entry that runs when you log in to the desktop"
    
    AUTOSTART_DIR="\$HOME/.config/autostart"
    DESKTOP_FILE="\$AUTOSTART_DIR/eaglegcs.desktop"
    
    print_message "$YELLOW" " Creating autostart directory: \$AUTOSTART_DIR"
    print_message "$YELLOW" " Current autostart directory status: \$(ls -la \$HOME/.config/ 2>/dev/null | grep autostart || echo 'autostart directory does not exist')"
    
    if mkdir -p "\$AUTOSTART_DIR"; then
        print_message "$GREEN" " Autostart directory created successfully"
        print_message "$YELLOW" " Directory permissions: \$(ls -la \$HOME/.config/ | grep autostart)"
    else
        print_message "$RED" " Failed to create autostart directory: \$AUTOSTART_DIR"
        print_message "$RED" " Error details: \$?"
        print_message "$RED" " Home directory permissions: \$(ls -la \$HOME/.config/ 2>/dev/null || echo 'Cannot access .config directory')"
        exit 1
    fi
    
    cat > "\$DESKTOP_FILE" << 'DESKTOP_EOF'
[Desktop Entry]
Type=Application
Name=EagleGCS Auto-Startup
Comment=Automatically start EagleGCS on login
Exec=bash -c "cd ~/gcs && ./scripts/ubuntu_startup.sh > ~/eaglegcs_startup.log 2>&1"
Terminal=false
Hidden=false
NoDisplay=false
X-GNOME-Autostart-enabled=true
DESKTOP_EOF
    
    if [ -f "\$DESKTOP_FILE" ]; then
        chmod +x "\$DESKTOP_FILE"
        
        # Trust the autostart desktop file using multiple methods
        if command -v gio &> /dev/null; then
            gio set "\$DESKTOP_FILE" metadata::trusted true
            print_message "$GREEN" "Autostart desktop entry trusted with gio"
        fi
        
        # Alternative trust method using dbus
        if command -v dbus-send &> /dev/null; then
            dbus-send --session --dest=org.freedesktop.FileManager1 --type=method_call --print-reply /org/freedesktop/FileManager1 org.freedesktop.FileManager1.SetMetadata string:"file://\$DESKTOP_FILE" dict:string:string:"metadata::trusted","true" 2>/dev/null || true
        fi
        
        # Set proper permissions
        chmod 644 "\$DESKTOP_FILE"
        print_message "$GREEN" "Autostart desktop entry permissions set"
        
        print_message "$GREEN" " Desktop entry created successfully: \$DESKTOP_FILE"
        print_message "$YELLOW" " Desktop entry permissions: \$(ls -la "\$DESKTOP_FILE")"
        print_message "$YELLOW" " Desktop entry content:"
        cat "\$DESKTOP_FILE" | sed 's/^/    /'
    else
        print_message "$RED" " Failed to create desktop entry: \$DESKTOP_FILE"
        print_message "$RED" " Error details: \$?"
        exit 1
    fi
    echo ""
    
    # Note: Only using desktop entry method for GUI autostart
    print_message "$YELLOW" " Note: Using desktop entry method only for GUI autostart"
    print_message "$YELLOW" " Shell profile method skipped to avoid terminal-triggered autostart"
    echo ""
    
    # Method 3: Systemd User Service (Advanced)
    print_message "$BLUE" " Method 3: Systemd User Service (Advanced)"
    print_message "$YELLOW" "This creates a systemd service that starts after login"
    
    SYSTEMD_USER_DIR="\$HOME/.config/systemd/user"
    SERVICE_FILE="\$SYSTEMD_USER_DIR/eaglegcs.service"
    
    print_message "$YELLOW" " Creating systemd user directory: \$SYSTEMD_USER_DIR"
    print_message "$YELLOW" " Current systemd user directory status: \$(ls -la \$HOME/.config/ 2>/dev/null | grep systemd || echo 'systemd directory does not exist')"
    
    if mkdir -p "\$SYSTEMD_USER_DIR"; then
        print_message "$GREEN" " Systemd user directory created successfully"
        print_message "$YELLOW" " Directory permissions: \$(ls -la \$HOME/.config/ | grep systemd)"
    else
        print_message "$RED" " Failed to create systemd user directory: \$SYSTEMD_USER_DIR"
        print_message "$RED" " Error details: \$?"
        exit 1
    fi
    
    cat > "\$SERVICE_FILE" << 'SERVICE_EOF'
[Unit]
Description=EagleGCS Auto-Startup
After=graphical-session.target
Wants=graphical-session.target

[Service]
Type=oneshot
WorkingDirectory=~/gcs
ExecStart=/bin/bash -c 'cd ~/gcs && nohup ./scripts/ubuntu_startup.sh > /dev/null 2>&1 &'
RemainAfterExit=yes
Environment=DISPLAY=:0
Environment=EAGLEGCS_DIR=~/gcs

[Install]
WantedBy=graphical-session.target
SERVICE_EOF
    
    if [ -f "\$SERVICE_FILE" ]; then
        print_message "$GREEN" " Systemd service created successfully: \$SERVICE_FILE"
        print_message "$YELLOW" " Service file permissions: \$(ls -la "\$SERVICE_FILE")"
        print_message "$YELLOW" " Service file content:"
        cat "\$SERVICE_FILE" | sed 's/^/    /'
        print_message "$YELLOW" "To enable: systemctl --user enable eaglegcs.service"
        print_message "$YELLOW" "To start: systemctl --user start eaglegcs.service"
    else
        print_message "$RED" " Failed to create systemd service: \$SERVICE_FILE"
        print_message "$RED" " Error details: \$?"
        exit 1
    fi
    echo ""
    
    # Summary
    print_message "$GREEN" " Auto-startup setup completed!"
    echo ""
    print_message "$BLUE" " Summary of what was created:"
    print_message "$YELLOW" "1. Desktop Entry: \$DESKTOP_FILE (Primary method - runs on login)"
    print_message "$YELLOW" "2. Systemd Service: \$SERVICE_FILE (Alternative method)"
    echo ""
    
    print_message "$BLUE" " Next steps:"
    print_message "$YELLOW" "1. Log out and log back in to test auto-startup"
    print_message "$YELLOW" "2. Or test immediately: \$STARTUP_SCRIPT"
    print_message "$YELLOW" "3. Check logs if startup fails: cat ~/eaglegcs_startup.log"
    print_message "$YELLOW" "4. Run diagnostic script: ~/gcs/test_autostart.sh"
    print_message "$YELLOW" "5. Check system logs: journalctl --user | grep -i eaglegcs"
    print_message "$YELLOW" "6. If autostart doesn't work, manually trust: right-click \$DESKTOP_FILE and select 'Allow Launching'"
    print_message "$YELLOW" "7. To disable: remove the created files or disable the service"
    echo ""
else
    print_message "$YELLOW" "  Autostart setup skipped (SETUP_AUTOSTART='$SETUP_AUTOSTART')"
    print_message "$YELLOW" " To enable autostart, run: ./setup.sh true"
fi

# Create desktop shortcut
print_message "$BLUE" "Setting up desktop shortcut..."
DESKTOP_SHORTCUT="\$HOME/Desktop/EagleGCS.desktop"
ICON_DIR="\$HOME/.local/share/icons"
ICON_FILE="\$ICON_DIR/ae_logo.png"

# Create icons directory if it doesn't exist
mkdir -p "\$ICON_DIR"

# Copy the eagle logo to the icons directory
if [ -f "ae_logo.png" ]; then
    cp "ae_logo.png" "\$ICON_FILE"
    print_message "$GREEN" "Eagle logo copied to: \$ICON_FILE"
elif [ -f "gcs_fe/public/icons/eaglewatch-logo.png" ]; then
    cp "gcs_fe/public/icons/eaglewatch-logo.png" "\$ICON_FILE"
    print_message "$GREEN" "Eagle logo copied to: \$ICON_FILE"
else
    print_message "$YELLOW" "Eagle logo not found, using default system icon"
    ICON_FILE="applications-system"
fi

if [ ! -f "\$DESKTOP_SHORTCUT" ]; then
    print_message "$YELLOW" "Creating desktop shortcut..."
    
    cat > "\$DESKTOP_SHORTCUT" << DESKTOP_EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=EagleGCS
Comment=Start EagleGCS Ground Control System
Exec=bash -c "cd \$HOME/gcs && nohup ./scripts/ubuntu_startup.sh > /dev/null 2>&1 &"
Icon=\$ICON_FILE
Terminal=false
Categories=System;
StartupNotify=true
MimeType=
NoDisplay=false
DESKTOP_EOF
    
    # Set proper ownership and permissions for desktop shortcut
    chown "\$(whoami):\$(whoami)" "\$DESKTOP_SHORTCUT" 2>/dev/null || true
    chmod 755 "\$DESKTOP_SHORTCUT"
    print_message "$GREEN" "Desktop shortcut ownership and permissions set"
    
    # Trust the desktop file so it can be launched
    if command -v gio &> /dev/null; then
        gio set "\$DESKTOP_SHORTCUT" metadata::trusted true
        print_message "$GREEN" "Desktop shortcut trusted with gio"
    fi
    
    # Alternative trust method using dbus
    if command -v dbus-send &> /dev/null; then
        dbus-send --session --dest=org.freedesktop.FileManager1 --type=method_call --print-reply /org/freedesktop/FileManager1 org.freedesktop.FileManager1.SetMetadata string:"file://\$DESKTOP_SHORTCUT" dict:string:string:"metadata::trusted","true" 2>/dev/null || true
        print_message "$GREEN" "Desktop shortcut trusted with dbus"
    fi
    
    # Validate the desktop file
    if command -v desktop-file-validate &> /dev/null; then
        desktop-file-validate "\$DESKTOP_SHORTCUT" 2>/dev/null || print_message "$YELLOW" "Desktop file validation failed"
    fi
    
    print_message "$GREEN" "Desktop shortcut trusted and ready to launch"
    
    print_message "$GREEN" "Desktop shortcut created: \$DESKTOP_SHORTCUT"
    print_message "$GREEN" "You can now double-click 'EagleGCS' on your desktop to start the system"
    if [ -f "\$ICON_FILE" ]; then
        print_message "$GREEN" "Using custom eagle logo as icon"
    fi
else
    print_message "$GREEN" "Desktop shortcut already exists: \$DESKTOP_SHORTCUT"
fi

# Create a test script for debugging autostart
cat > "\$HOME/gcs/test_autostart.sh" << 'TEST_EOF'
#!/bin/bash
echo "=== EagleGCS Autostart Test ==="
echo "Date: \$(date)"
echo "User: \$(whoami)"
echo "Home: \$HOME"
echo "Current directory: \$(pwd)"
echo ""
echo "=== Checking autostart file ==="
if [ -f "\$HOME/.config/autostart/eaglegcs.desktop" ]; then
    echo "Autostart file exists: \$HOME/.config/autostart/eaglegcs.desktop"
    echo "Permissions: \$(ls -la "\$HOME/.config/autostart/eaglegcs.desktop")"
    echo "Content:"
    cat "\$HOME/.config/autostart/eaglegcs.desktop"
else
    echo "Autostart file NOT found: \$HOME/.config/autostart/eaglegcs.desktop"
fi
echo ""
echo "=== Checking startup script ==="
if [ -f "\$HOME/gcs/scripts/ubuntu_startup.sh" ]; then
    echo "Startup script exists: \$HOME/gcs/scripts/ubuntu_startup.sh"
    echo "Permissions: \$(ls -la "\$HOME/gcs/scripts/ubuntu_startup.sh")"
    echo "Executable: \$([ -x "\$HOME/gcs/scripts/ubuntu_startup.sh" ] && echo "YES" || echo "NO")"
else
    echo "Startup script NOT found: \$HOME/gcs/scripts/ubuntu_startup.sh"
fi
echo ""
echo "=== Checking logs ==="
if [ -f "\$HOME/eaglegcs_startup.log" ]; then
    echo "Startup log exists: \$HOME/eaglegcs_startup.log"
    echo "Last 20 lines:"
    tail -20 "\$HOME/eaglegcs_startup.log"
else
    echo "No startup log found: \$HOME/eaglegcs_startup.log"
fi
echo ""
echo "=== Test complete ==="
echo ""
echo "=== System Logs Check ==="
echo "Checking system logs for autostart issues..."
echo ""
echo "1. GNOME Session Logs (last 10 lines):"
journalctl --user -u gnome-session.target --no-pager -n 10 2>/dev/null || echo "   No GNOME session logs found"
echo ""
echo "2. Desktop/Autostart related logs:"
journalctl --user --no-pager | grep -i "desktop\|autostart\|eaglegcs" | tail -5 || echo "   No desktop/autostart logs found"
echo ""
echo "3. System logs (last 5 lines):"
journalctl --no-pager -n 5 2>/dev/null || echo "   No system logs accessible"
echo ""
echo "4. Check if autostart directory exists:"
if [ -d "~/.config/autostart" ]; then
    echo "   Autostart directory exists: ~/.config/autostart"
    echo "   Contents:"
    ls -la ~/.config/autostart/ 2>/dev/null || echo "   Cannot list autostart directory"
else
    echo "   Autostart directory does NOT exist: ~/.config/autostart"
fi
echo ""
echo "=== Log Check Complete ==="
TEST_EOF

chmod +x "\$HOME/gcs/test_autostart.sh"
print_message "$GREEN" "Debug test script created: \$HOME/gcs/test_autostart.sh"
print_message "$YELLOW" "Run it with: \$HOME/gcs/test_autostart.sh"
echo ""

print_message "$GREEN" "Comprehensive setup complete!"
print_message "$GREEN" " You can now run: ./run.sh $VERSION"
print_message "$GREEN" " Or use auto-startup: ./scripts/ubuntu_startup.sh"
print_message "$GREEN" "   (Version $VERSION is now configured as default)"
echo ""

# Auto-start EagleGCS after successful setup
print_message "$BLUE" "Auto-starting EagleGCS after successful setup..."
if [ -f "./scripts/ubuntu_startup.sh" ] && [ -x "./scripts/ubuntu_startup.sh" ]; then
    print_message "$YELLOW" "Starting EagleGCS in background..."
    nohup ./scripts/ubuntu_startup.sh > /dev/null 2>&1 &
    print_message "$GREEN" "EagleGCS startup initiated in background"
    print_message "$YELLOW" "EagleGCS will open in your browser when ready"
    print_message "$YELLOW" "Check startup logs: cat ~/eaglegcs_startup.log"
else
    print_message "$YELLOW" "Startup script not found, you can manually run: ./scripts/ubuntu_startup.sh"
fi

echo ""
print_message "$GREEN" "If you need to pull images, run: ./scripts/pull_images.sh"
EOF

chmod +x "$PACKAGE_NAME/setup.sh"

cat > "$PACKAGE_NAME/PACKAGE_INFO.txt" << EOF
EagleGCS Ubuntu Deployment Package
==================================
Version: $VERSION
Created: $(date)

Files included:
- config/ (configuration files)
- run.sh, stop.sh, restart.sh, build.sh (core scripts)
- scripts/ (pull_images.sh, validate_config.py, generate_compose.py, ubuntu_startup.sh)
- setup.sh (setup script)

To deploy:
1. Extract this package
2. Run: ./setup.sh [autostart]
   - Basic setup: ./setup.sh
   - Disable autostart: ./setup.sh false
3. Run: ./run.sh (version is hardcoded)
4. For auto-startup: ./scripts/ubuntu_startup.sh (no parameters needed)
5. To restart without rebuilding: ./restart.sh --skip-build

Key improvements:
- restart.sh now includes --skip-build option for production use
- ubuntu_startup.sh has better service readiness checking
- Version is automatically handled - no need to specify it manually
- Enhanced error handling and troubleshooting tips
- Completely self-contained deployment with hardcoded version
EOF

print_message "$GREEN" "Package created successfully!"
print_message "$YELLOW" "Package location: $PACKAGE_NAME/"
print_message "$YELLOW" "Package contents:"
ls -la "$PACKAGE_NAME/"

print_message "$GREEN" "Compressing package for direct extraction to ~/gcs..."
cd "$PACKAGE_NAME"
tar -czf "../${PACKAGE_NAME}.tar.gz" .
cd ..

print_message "$GREEN" "Cleaning up temporary folder..."
rm -rf "$PACKAGE_NAME/"

print_message "$GREEN" "Package compressed successfully!"
print_message "$YELLOW" "Compressed package: ${PACKAGE_NAME}.tar.gz"

print_message "$GREEN" "To deploy on Ubuntu:"
print_message "$YELLOW" "1. Extract directly to ~/gcs: mkdir -p \$HOME/gcs && tar -xzf ${PACKAGE_NAME}.tar.gz -C \$HOME/gcs"
print_message "$YELLOW" "2. Change to directory: cd \$HOME/gcs"
print_message "$YELLOW" "3. Run: ./setup.sh [autostart]"
print_message "$YELLOW" "4. Run: ./run.sh (version is hardcoded)"
print_message "$YELLOW" "5. For auto-startup: ./scripts/ubuntu_startup.sh (no parameters needed)"
print_message "$YELLOW" "6. To restart without rebuilding: ./restart.sh --skip-build"
print_message "$YELLOW" ""
print_message "$YELLOW" "Examples:"
print_message "$YELLOW" "  Basic setup: ./setup.sh"
print_message "$YELLOW" "  Disable autostart: ./setup.sh false"
print_message "$YELLOW" "  Auto-startup: ./scripts/ubuntu_startup.sh"
print_message "$YELLOW" "  Restart without rebuild: ./restart.sh --skip-build"
print_message "$YELLOW" ""
print_message "$YELLOW" "Note: Version $VERSION is hardcoded in this package and will be used automatically."
