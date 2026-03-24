# Version Manager - Architecture

## Overview

The Version Manager is an external orchestrator service that manages sandbox container lifecycle and version switching. It runs as its own Docker container on port 3003 and provides:

- A web UI for selecting and launching sandbox versions
- A reverse proxy to sandbox services (frontend, controller, WebSocket)
- Real-time progress tracking during image pull and container startup

## Architecture Diagram

```
                    Port 3003 (only exposed port)
                          │
                          ▼
             ┌──────────────────────┐
             │   Version Manager    │
             │   Container          │
             │                      │
             │  /manager  → UI      │
             │  /manager/api → API  │
             │                      │
             │  /         → proxy   │──→ sandbox :3001 (frontend)
             │  /controller → proxy │──→ gui_web :3002 (controller)
             │  /ws       → proxy   │──→ websocket :8765
             │                      │
             │  Docker socket mount │──→ pull/start/stop containers
             └──────────────────────┘
                          │
             ┌────────────┴────────────┐
             ▼                         ▼
      ┌─────────────┐         ┌──────────────┐
      │  sandbox    │         │ sandbox_node │
      │ :3001,:3002 │         │ host network │
      │ :8765,:6379 │         │              │
      └─────────────┘         └──────────────┘
```

## Components

### config.py
Centralized configuration constants. Reads from environment variables with defaults.
Registry, image names, ports, timeouts.

### registry_client.py
Queries GHCR (GitHub Container Registry) for available image tags.
Uses OCI Distribution API v2 with token-based authentication.
Filters tags to only show semver + latest (excludes git hashes, timestamps).
Caches results for 60 seconds.

### docker_manager.py
All Docker operations for sandbox lifecycle management:
- `get_sandbox_status()` - Check running containers, extract version from image tag
- `stop_sandbox()` - docker compose down with project name isolation
- `pull_image_sync()` - Pull with layer-by-layer progress tracking
- `start_sandbox(tag)` - Set image env vars, docker compose up
- `wait_for_healthy()` - Poll until services respond
- `launch_sandbox(tag)` - Full orchestration: stop → pull → start → health check

Uses global `_launch_state` dict for real-time progress streaming.

### proxy.py
Transparent reverse proxy using httpx (HTTP) and websockets (WS).
Routes traffic to sandbox services when running, shows "not running" page when stopped.

### app.py
FastAPI application with three route groups:
1. `/manager/*` - Version manager UI and API
2. `/controller/*` - Proxy to gui_web
3. `/` and `/{path}` - Proxy to sandbox frontend (or redirect to /manager if stopped)

SSE (Server-Sent Events) endpoint for real-time launch progress.

### templates/index.html
Single-page UI with three states:
1. Idle - version dropdown + launch button
2. Launching - step-by-step progress with progress bars
3. Running - links to frontend/controller + stop/switch buttons

## Container Lifecycle

### Launch Flow
1. Check if sandbox is running → stop if yes
2. Pull ew-sandbox:{tag} with progress tracking
3. Pull ew-sandbox-node:{tag} with progress tracking
4. docker compose up -d with SANDBOX_IMAGE and SANDBOX_NODE_IMAGE env vars
5. Health check: poll frontend until responsive
6. Ready - proxy starts forwarding to sandbox

### Safety Rules
- Version manager NEVER stops itself (different compose project)
- Uses `-p sandbox` project name for compose operations
- Only manages containers named eaglegcs-sandbox and eaglegcs-sandbox-node
- On version manager startup, detects existing sandbox containers

## Routing

| Path | Sandbox Stopped | Sandbox Running |
|------|----------------|-----------------|
| `/` | Redirect → /manager | Proxy → :3001 |
| `/manager` | Version Manager UI | Version Manager UI |
| `/manager/api/*` | API endpoints | API endpoints |
| `/controller/*` | "Not running" page | Proxy → :3002 |
| `/ws` | N/A | WebSocket proxy → :8765 |
| `/*` | Redirect → /manager | Proxy → :3001 |

## API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/manager/api/versions` | GET | List available tags from GHCR |
| `/manager/api/status` | GET | Sandbox status + launch state |
| `/manager/api/launch` | POST | Start launch sequence |
| `/manager/api/launch/progress` | GET (SSE) | Stream launch progress |
| `/manager/api/stop` | POST | Stop running sandbox |

## Docker Compose Files

- `sandbox/docker-compose.version-manager.yml` - Version manager container (project: version-manager)
- `sandbox/docker-compose.yml` - Sandbox containers (project: sandbox)

Image tags are parameterized:
- `${SANDBOX_IMAGE:-eaglegcs-sandbox:latest}`
- `${SANDBOX_NODE_IMAGE:-eaglegcs-sandbox-node:latest}`

The version manager sets these env vars to registry images when launching.

## Deployment Modes

### Remote Deployment (Packaged)

For end users receiving a distribution package:

```
eagle-gcs-sandbox-VERSION/
  docker-compose.yml           # Version manager compose
  .env                         # Environment config (PAT_PACKAGES set by setup.sh)
  setup.sh / setup.bat         # Login to GHCR + pull version manager image
  start.sh / start.bat         # Start version manager
  stop.sh / stop.bat           # Stop everything
  launch.sh / launch.bat       # Full: stop → setup → start
  README.md
  sandbox/
    docker-compose.yml         # Sandbox compose (used by version manager)
    scenarios/
    config/
```

User flow:
1. Extract package
2. Run `./launch.sh` (or `launch.bat`)
3. Open `http://localhost:3003` in browser
4. Select version → Launch → Use sandbox

### Local Development

Run `sandbox/run_local.sh` which builds all images and starts the version manager:

```bash
./sandbox/run_local.sh                # Build images (if needed) and start
./sandbox/run_local.sh --rebuild      # Force rebuild all images
```

Open http://localhost:3003 in the browser to manage the sandbox.

## Build and Release

### Scripts (in sandbox/scripts/)

| Script | Purpose |
|--------|---------|
| `build.sh [TAG]` | Build sandbox + sandbox-node + version-manager images |
| `push.sh [TAG]` | Tag and push all three images to GHCR |
| `package.sh [TAG]` | Create distribution packages (Linux .tar.gz, Windows .zip) |
| `release.sh [TAG]` | Full release: build → push → package |

### Version Manager Scripts (in sandbox/version_manager/scripts/)

| Script | Purpose |
|--------|---------|
| `build.sh [TAG]` | Build version manager image only |
| `start.sh` | Start version manager container |
| `stop.sh` | Stop sandbox + version manager |

### Docker Images

| Local Name | GHCR Name | Purpose |
|-----------|-----------|---------|
| `eaglegcs-sandbox` | `ew-sandbox` | Main sandbox container |
| `eaglegcs-sandbox-node` | `ew-sandbox-node` | ROS2 bridge container |
| `eaglegcs-sandbox-manager` | `ew-sandbox-manager` | Sandbox manager service |
