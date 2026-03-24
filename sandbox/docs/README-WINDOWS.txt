================================================================================
                    EAGLE GCS SANDBOX - WINDOWS INSTALLATION GUIDE
================================================================================

OVERVIEW
--------
Eagle GCS Sandbox is a demonstration and testing environment for the Eagle 
Ground Control Station (GCS). It allows you to explore the GCS interface and 
simulate drone operations without requiring actual hardware or a full deployment.

The sandbox runs pre-recorded scenarios that simulate real-world drone missions:
  - UAV telemetry and positioning
  - Radar detection data
  - Mission control operations


================================================================================
                              SYSTEM REQUIREMENTS
================================================================================

DOCKER DESKTOP (Required)
-------------------------
The sandbox runs inside Docker containers. You must install Docker Desktop 
for Windows before using this application.

Installation:
  1. Download Docker Desktop from:
     https://docs.docker.com/desktop/setup/install/windows-install/
  
  2. Run the installer and follow the setup wizard
  
  3. When prompted, select "Use WSL 2 instead of Hyper-V" (recommended)
  
  4. After installation, start Docker Desktop and wait for it to fully initialize

Windows Requirements:
  - Windows 10/11 Pro, Enterprise, or Education (64-bit)
  - WSL 2 enabled (the Docker installer will guide you)
  - 4GB RAM minimum (8GB recommended)
  - Hardware virtualization enabled in BIOS/UEFI

Note: Windows Home edition can also run Docker Desktop with WSL 2 backend.

Verifying Docker Installation:
  Open Command Prompt or PowerShell and run:
    docker --version
  
  You should see output like "Docker version 24.x.x" or similar.


================================================================================
                                 QUICK START
================================================================================

STEP 1: Extract the Package
---------------------------
Extract the downloaded ZIP file to a folder of your choice (e.g., C:\EagleGCS).

STEP 2: Launch the Application
------------------------------
  1. Open the extracted folder
  2. Double-click "launch.bat"

This will:
  - Pull the required Docker images (first run only)
  - Start the sandbox containers
  - Open the GCS frontend in your browser
  - Open the control panel for simulation control

Note: The initial launch may take several minutes to download Docker images 
(~2GB). Subsequent launches will be much faster.

STEP 3: Access the Application
------------------------------
Once launched, two browser windows/tabs will open:

  GCS Frontend    http://localhost:3001    Main Ground Control Station interface
  Control Panel   http://localhost:3002    Simulation controls


================================================================================
                            CONTROL PANEL FEATURES
================================================================================

The Control Panel allows you to manage the simulation:

SIMULATION CONTROLS
  - Start/Stop Simulation   Begin or pause the scenario playback
  - Loop                    Toggle continuous replay of the scenario
  - Speed Control           Adjust playback speed (0.5x to 4x)

AGENT CONTROLS
  - Arm/Disarm              Toggle the drone's armed state
  - Flight Mode             Switch between modes (Loiter, Mission, RTL, Land)
  - Takeoff/Land            Command the drone to take off or land

RADAR & DETECTION
  - Radar Beams             Toggle radar beam visualization
  - Detections              Add simulated target detections


================================================================================
                          STOPPING THE APPLICATION
================================================================================

To stop the sandbox:
  - Double-click "stop.bat"

Or run from Command Prompt:
  stop.bat


================================================================================
                              TROUBLESHOOTING
================================================================================

DOCKER IS NOT RUNNING
---------------------
Error: "error during connect: This error may indicate that the docker daemon 
        is not running"

Solution: Start Docker Desktop from the Windows Start menu and wait for it to 
fully initialize (the whale icon in the system tray should stop animating).


PORT ALREADY IN USE
-------------------
Error: "Bind for 0.0.0.0:3001 failed: port is already allocated"

Solution: Another application is using port 3001 or 3002. Either close that 
application or edit the .env file to use different ports:
  FE_PORT=3011
  GUI_WEB_PORT=3012


BROWSER DOESN'T OPEN AUTOMATICALLY
----------------------------------
If the browser windows don't open automatically:
  1. Wait for the command prompt to show "Frontend connected!"
  2. Manually open http://localhost:3001 in your browser
  3. Open http://localhost:3002 for the control panel


CONTAINERS FAIL TO START
------------------------
Solution: Try running these commands in Command Prompt:
  docker compose down
  docker compose up -d


RESET EVERYTHING
----------------
To completely reset and re-download images:
  stop.bat
  docker compose down --volumes --rmi all
  launch.bat


================================================================================
                               CONFIGURATION
================================================================================

ENVIRONMENT VARIABLES
---------------------
Edit the .env file to customize:

  Variable         Default            Description
  ----------------------------------------------------------------
  SCENARIO         basic_single_uav   Scenario to run
  PLAYBACK_SPEED   1.0                Simulation speed multiplier
  LOOP             true               Loop the scenario
  FE_PORT          3001               Frontend port
  GUI_WEB_PORT     3002               Control panel port

AVAILABLE SCENARIOS
-------------------
Check the "scenarios" folder for available scenarios. Each scenario contains 
a plan.json file defining the simulation timeline.


================================================================================
                                  SUPPORT
================================================================================

For issues or questions, please contact your system administrator or refer 
to the main project documentation.

================================================================================
