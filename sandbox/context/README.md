# Eagle GCS Sandbox

Interactive demo environment for the Eagle GCS frontend with mocked UAV data. This sandbox allows you to test and demonstrate the frontend without requiring actual UAV hardware or the full backend infrastructure.

## Demo Location: Erding, Germany

All scenarios are configured for the **Erding area** in Germany (northeast of Munich). This provides a consistent location with offline map tile support.

| Parameter | Value |
|-----------|-------|
| **Center** | 48.306°N, 11.907°E |
| **Coverage Area** | 20km x 20km |
| **Bounding Box** | `[11.772, 48.216, 12.042, 48.396]` |
| **Format** | `[minLon, minLat, maxLon, maxLat]` |

## Architecture

The sandbox uses Docker Compose with separate containers for each service:

```
┌─────────────────────────────────────────────────────────────────────┐
│                     docker-compose services                          │
│                                                                      │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐       │
│  │sandbox_  │───▶│  redis   │◀───│  gcs_be  │◀───│  gcs_fe  │       │
│  │ manager  │    │          │    │          │    │ +tiles   │       │
│  └──────────┘    └──────────┘    └──────────┘    └──────────┘       │
│       ↑                                              │               │
│   scenarios/                                    :3000 (frontend)     │
│   config/                                       :3001 (tile server)  │
│   mbtiles/                                                           │
└─────────────────────────────────────────────────────────────────────┘
```

| Service | Description |
|---------|-------------|
| `redis` | In-memory data store for UAV state |
| `sandbox_manager` | Manages the sandbox: scenarios, state injection, plan execution |
| `gcs_be` | Backend WebSocket server |
| `gcs_fe` | Frontend static files + tile server (Node.js) |

### Version Manager

The **Version Manager** is an external orchestrator that runs alongside the sandbox. It provides a web UI for selecting, pulling, and launching different sandbox versions from GHCR. When deployed, all access goes through the Version Manager on port 3003, which proxies traffic to the sandbox services.

```
                    Port 3003 (single entry point)
                          │
                          ▼
             ┌──────────────────────┐
             │   Version Manager    │
             │                      │
             │  /manager  → UI      │
             │  /         → proxy   │──→ sandbox :3001 (frontend)
             │  /controller → proxy │──→ gui_web :3002 (controller)
             │  /ws       → proxy   │──→ websocket :8765
             └──────────────────────┘
```

### Simulation Control (start / restart / stop)

The simulation is **not** started automatically when the frontend connects. It is started only when a **start** or **restart** command is received.

- **Start**: Run the injector (load scenario, inject initial state, then plan or static updates).
- **Restart**: The injector exits when it sees `restart` (same as for stop). The manager then **flushes Redis**, publishes to `sandbox:restart` (so gcs_be clears position history), and starts a new injector from scratch.
- **Stop**: Stop injecting data; the injector exits and the sandbox manager waits for the next start/restart.

### Scenario Selection

Scenarios are selected from the **Controller** (browser-based control panel on :3002 or via the Version Manager proxy). The Scenario category appears at the top of the controller UI with a dropdown of available scenarios. The default scenario (`basic_single_uav`) is pre-selected. Data injection begins only after clicking **Start**. While a simulation is running the scenario dropdown is disabled but remains visible.

---

## Prerequisites

### Required

- **Docker Engine** 20.10 or later
- **Docker Compose** 2.0 or later (the `docker compose` plugin)

### For Remote Deployment / Distribution

- **GitHub Personal Access Token (PAT)** with `read:packages` scope, required to pull images from GitHub Container Registry (GHCR)
  - Generate at: https://github.com/settings/tokens
  - Select scope: `read:packages`
  - This token is referred to as `PAT_PACKAGES` throughout

### For Release / Publishing

- **GitHub PAT** with `write:packages` scope (referred to as `PAT`), required to push images to GHCR
- **GitHub PAT** with `read:packages` scope (referred to as `PAT_PACKAGES`), embedded in distribution packages for end users

### For Local Development

- **Python 3** (for build scripts that generate docker-compose.yml)
- **jq** (`sudo apt-get install jq`)
- `xhost +local:` if you want the desktop GUI (X11 forwarding)

---

## For End Users (Remote Deployment)

End users receive a distribution package that includes the Version Manager. The Version Manager handles pulling and launching sandbox versions through a browser-based UI.

### Quick Start

**Linux/Mac:**

```bash
tar -xzf eagle-gcs-sandbox-v1.0.0-linux.tar.gz
cd eagle-gcs-sandbox-v1.0.0-linux

./launch.sh
```

**Windows:**

```
Extract eagle-gcs-sandbox-v1.0.0-windows.zip
Run launch.bat
```

`launch.sh` / `launch.bat` handles everything: authenticates with GHCR, pulls the Version Manager image, and starts the service.

### Accessing the Application

Once running, open **http://localhost:3003** in your browser. The Version Manager UI allows you to:

1. **Select a sandbox version** from a dropdown of available versions in the registry
2. **Launch** the selected version (pulls images, starts containers, with real-time progress)
3. **Access the frontend** and **controller** through the proxy (same port, no extra URLs)
4. **Stop** or **switch** to a different version at any time

### Individual Scripts

| Script | Purpose |
|--------|---------|
| `launch.sh` / `launch.bat` | Full lifecycle: stop existing, authenticate, pull, start |
| `setup.sh` / `setup.bat` | Authenticate with GHCR and pull the Version Manager image |
| `start.sh` / `start.bat` | Start the Version Manager |
| `stop.sh` / `stop.bat` | Stop sandbox and Version Manager |

### Configuration

The `.env` file in the package root can be used to customize ports:

| Variable | Default | Description |
|----------|---------|-------------|
| `VERSION_MANAGER_PORT` | `3003` | Port for the Version Manager web UI |
| `SANDBOX_FRONTEND_PORT` | `3001` | Port for the sandbox frontend |
| `SANDBOX_CONTROLLER_PORT` | `3002` | Port for the sandbox controller |
| `SANDBOX_WS_PORT` | `8765` | Port for the WebSocket server |

### Package Structure

```
eagle-gcs-sandbox-v1.0.0-linux/
├── docker-compose.yml          # Version Manager service
├── .env                        # Environment configuration
├── setup.sh                    # Authenticate + pull VM image
├── start.sh                    # Start Version Manager
├── stop.sh                     # Stop all services
├── launch.sh                   # Full lifecycle script
├── README.md
└── sandbox/
    ├── docker-compose.yml      # Sandbox services (used by VM internally)
    ├── scenarios/              # Scenario definitions
    └── config/                 # Sandbox configuration
```

---

## Deploying on a Remote Server

Step-by-step instructions for deploying the sandbox on a remote machine (e.g., a cloud VM or a shared team server).

### 1. Prepare the Server

Ensure the remote machine has Docker and Docker Compose installed:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER
```

Log out and back in for the group change to take effect. Verify:

```bash
docker --version
docker compose version
```

### 2. Transfer the Package

Copy the distribution package to the server:

```bash
scp eagle-gcs-sandbox-v1.0.0-linux.tar.gz user@server:/home/user/
```

On the server:

```bash
tar -xzf eagle-gcs-sandbox-v1.0.0-linux.tar.gz
cd eagle-gcs-sandbox-v1.0.0-linux
```

### 3. Run Setup and Start

```bash
./launch.sh
```

This will:
- Authenticate with GitHub Container Registry (PAT is embedded in the package)
- Pull the Version Manager Docker image
- Start the Version Manager on port 3003

### 4. Access Remotely

Open a browser and navigate to:

```
http://<server-ip>:3003
```

From the Version Manager UI, select a sandbox version, click Launch, and wait for it to start. The frontend and controller are accessible through the same port via the reverse proxy.

### 5. Keeping It Running

The Version Manager container is configured with `restart: unless-stopped`, so it will automatically restart after server reboots. To make it start on boot, ensure the Docker daemon starts on boot:

```bash
sudo systemctl enable docker
```

### 6. Updating

To update the Version Manager itself, stop the current instance and re-deploy with the new package:

```bash
./stop.sh
```

Transfer and extract the new package, then:

```bash
./launch.sh
```

Sandbox versions are updated from within the Version Manager UI by selecting and launching a different version.

---

## For Developers

### Local Development

The `run_local.sh` script builds all images from source and starts the Version Manager:

```bash
cd sandbox

./run_local.sh                # Build images (if needed) and start
./run_local.sh --rebuild      # Force rebuild all images
```

Open **http://localhost:3003** in your browser. From the Version Manager UI you can select a scenario, launch the sandbox, and access the frontend and controller through the proxy.

To stop everything:

```bash
version_manager/scripts/stop.sh
```

### Building Images

Build all images (sandbox, sandbox-node, and version-manager) from source:

```bash
cd sandbox/scripts

./build.sh                    # Tag: latest
./build.sh v1.2.0             # Tag: v1.2.0
```

### Pushing to Registry

Push all images to GHCR. Requires a GitHub PAT with `write:packages` scope:

```bash
export PAT=ghp_your_write_token

cd sandbox/scripts
./push.sh v1.2.0
```

This tags and pushes three images to `ghcr.io/alpine-eagle/`:
- `ew-sandbox:v1.2.0`
- `ew-sandbox-node:v1.2.0`
- `ew-sandbox-manager:v1.2.0`

### Creating a Distribution Package

Create distribution packages for end users. Requires `PAT_PACKAGES` (a `read:packages` token that gets embedded in the package for end users):

```bash
export PAT_PACKAGES=ghp_your_read_token

cd sandbox/scripts
./package.sh v1.2.0
```

This creates:
- `dist/eagle-gcs-sandbox-v1.2.0-linux.tar.gz` for Linux/Mac users
- `dist/eagle-gcs-sandbox-v1.2.0-windows.zip` for Windows users

### Full Release (Build + Push + Package)

The release script orchestrates the full pipeline:

```bash
export PAT=ghp_your_write_token
export PAT_PACKAGES=ghp_your_read_token

cd sandbox/scripts
./release.sh v1.2.0
```

Options:
- `--skip-build` to use existing local images
- `--skip-push` for local testing only (no GHCR push)

### GitHub PAT Requirements Summary

| Token | Scope | Used By | Purpose |
|-------|-------|---------|---------|
| `PAT` | `write:packages` | `push.sh`, `release.sh` | Push images to GHCR |
| `PAT_PACKAGES` | `read:packages` | `package.sh`, `release.sh`, end-user `setup.sh` | Pull images from GHCR |

To generate a token:
1. Go to https://github.com/settings/tokens
2. Click "Generate new token (classic)"
3. Select the required scope (`read:packages` or `write:packages`)
4. Copy the token and export it as an environment variable

---

## Available Scenarios

All scenarios operate in the Erding, Germany area (48.306°N, 11.907°E).

| Scenario | Description | Duration |
|----------|-------------|----------|
| `basic_single_uav` | Single UAV flight with mode transitions and radar detection | 60s |
| `multi_agent_swarm` | 4 UAVs in swarm formation with orbit and detections | 90s |

---

## Offline Maps (MBTiles)

The sandbox uses offline map tiles for the Erding, Germany area. MBTiles files should be placed in the `mbtiles/` directory.

### MBTiles Requirements

- **Format**: Standard MBTiles (SQLite with PNG tiles)
- **Filename**: Must contain `xyz` (e.g., `erding_xyz.mbtiles`)
- **Coverage**: 48.216° - 48.396°N, 11.772° - 12.042°E
- **Zoom levels**: 10-18 recommended

### Using Offline Maps

```bash
cp your-erding-tiles.mbtiles mbtiles/erding_xyz.mbtiles
docker compose up -d
```

### Using Online Maps

```bash
USE_OFFLINE_MAP=false docker compose up -d
```

See `mbtiles/README.md` for detailed instructions on generating mbtiles for this area.

---

## Creating Custom Scenarios

Scenarios are stored in the `scenarios/` folder. Each scenario requires:

```
scenarios/my_scenario/
├── scenario.yaml       # Metadata and description
├── initial_state.json  # Initial Redis state
└── plan.json           # Sequence of simulation events/commands (optional)
```

### scenario.yaml

```yaml
name: My Custom Scenario
description: Description of what this scenario demonstrates
version: "1.0"
```

### initial_state.json

Defines the initial Redis state with three sections:

```json
{
  "keys": {
    "active_nodes": ["uav1"],
    "discoverable_agents": [],
    "map_markers": []
  },
  "hashes": {
    "swarm_data": {
      "swarm1": {
        "agents": ["uav1"],
        "status": "active"
      }
    }
  },
  "agents": {
    "uav1": {
      "agent_status": { "..." : "..." },
      "global_position": { "..." : "..." },
      "imu_data": { "..." : "..." }
    }
  }
}
```

### plan.json

Defines the sequence of simulation events and commands for the scenario. See existing scenarios in `sandbox/scenarios/` for examples.

---

## Configuration

All configuration is managed via `config/version_configuration.json`. Key settings include:

| Option | Default | Description |
|--------|---------|-------------|
| `SCENARIO` | `basic_single_uav` | Scenario folder name |
| `PLAYBACK_SPEED` | `1.0` | Timeline speed (2.0 = 2x faster) |
| `LOOP` | `true` | Restart timeline when complete |
| `IS_SWARM_MODE` | `true` | Enable swarm mode |
| `USE_OFFLINE_MAP` | `true` | Use offline mbtiles |

Environment variables can still be used to override defaults at runtime.

---

## Troubleshooting

### Version Manager not starting

```bash
docker compose -f sandbox/docker-compose.version-manager.yml logs -f
```

Verify the Docker socket is accessible:

```bash
docker ps
```

### Cannot pull images from GHCR

Ensure `PAT_PACKAGES` is set and valid:

```bash
echo $PAT_PACKAGES | docker login ghcr.io -u _ --password-stdin
```

If the token has expired, generate a new one at https://github.com/settings/tokens.

### Frontend not loading

```bash
docker compose ps
docker compose logs gcs_fe
```

### Data not updating

```bash
docker compose exec sandbox supervisorctl tail -f sandbox_manager
ls scenarios/
```

### Port already in use

Edit `.env` to change ports, or set environment variables:

```bash
VERSION_MANAGER_PORT=4003 ./start.sh
```

### Container build fails

```bash
docker compose build --no-cache
```

---

## Folder Structure

### Source Structure (for developers)

```
sandbox/
├── docker-compose.yml            # Sandbox services compose
├── Dockerfile                    # Sandbox image
├── Dockerfile.sandbox_node       # Sandbox node image
├── run_local.sh                  # Local runner (direct or --vm mode)
├── config/
│   └── version_configuration.json
├── sandbox_manager/              # Sandbox orchestration
├── gui_web/                      # Browser-based controller
├── tile-server/                  # Tile server source
├── mbtiles/                      # Offline map tiles
├── scenarios/                    # Scenario definitions
├── scripts/                      # Build, push, package, release scripts
│   ├── build.sh                  # Build all images
│   ├── push.sh                   # Push all images to GHCR
│   ├── package.sh                # Create distribution packages
│   ├── release.sh                # Full release pipeline
│   └── generate_sandbox_compose.py
└── local/                        # Local development scripts
    ├── start.sh
    ├── stop.sh
    └── run_scenario.sh

sandbox/version_manager/
├── app.py                        # FastAPI application
├── config.py                     # Configuration
├── docker_manager.py             # Docker lifecycle operations
├── proxy.py                      # Reverse proxy
├── registry_client.py            # GHCR tag listing
├── Dockerfile
├── requirements.txt
├── templates/
│   └── index.html                # Version Manager web UI
├── scripts/
│   ├── build.sh                  # Build VM image
│   ├── start.sh                  # Start VM
│   └── stop.sh                   # Stop VM + sandbox
└── context/
    └── ARCHITECTURE.md

sandbox/docker-compose.version-manager.yml  # Version Manager compose
```

### Distribution Package (for end users)

```
eagle-gcs-sandbox-v1.0.0-linux/
├── docker-compose.yml            # Version Manager service (from GHCR)
├── .env                          # Environment configuration
├── setup.sh                      # Authenticate + pull
├── start.sh                      # Start Version Manager
├── stop.sh                       # Stop all services
├── launch.sh                     # Full lifecycle
├── README.md
└── sandbox/
    ├── docker-compose.yml        # Sandbox services (used internally)
    ├── scenarios/
    └── config/
```

---

## Version Configuration

The `config/version_configuration.json` file defines all feature flags and environment variables for the sandbox.

Key settings:
- `SCENARIO=basic_single_uav` - Default scenario to load
- `PLAYBACK_SPEED=1.0` - Timeline playback speed
- `LOOP=true` - Loop timeline when complete
- `IS_SIM=true` - Simulation mode enabled
- `IS_DEMO_MODE=true` - Demo mode for frontend
- `IS_SWARM_MODE=true` - Swarm mode enabled
- `SWARM_AGENTS=uav1,uav2,uav3,uav4` - Available agents
- `MAP_MARKERS=true` - Map markers enabled
- `USE_OFFLINE_MAP=true` - Uses offline mbtiles for Erding, Germany area
- `MBTILES_DIR=/app/mbtiles` - Directory for mbtiles files
