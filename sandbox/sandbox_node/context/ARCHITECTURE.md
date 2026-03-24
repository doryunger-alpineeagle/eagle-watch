# Sandbox Node Architecture

## Purpose

The `sandbox_node` is a lightweight ROS2 node that bridges the sandbox Redis
data store to ROS2 topics. It publishes ICN (Interface Coordination Node)
messages without requiring the full `agents_manager` stack, keeping the sandbox
self-contained while providing realistic ROS2 output.

## Published Topics

| Topic | Message Type | Rate | Description |
|-------|-------------|------|-------------|
| `/icn/out/status` | `icn_msgs/Status` | 5 Hz | Drone position (lat, lon, alt) for each active agent |
| `/icn/out/detection` | `icn_msgs/Detection` | 1 Hz | Confirmed target detections only |

## Data Flow

### Status Publishing (5 Hz)

```
sandbox_manager -> Redis (uav1_global_position) -> sandbox_node -> /icn/out/status
```

The node reads `{agent_id}_global_position` from Redis (written by the
sandbox_manager's PlanPlayer/Injector) and publishes a `Status` message with
the drone's current position.

### Detection Publishing (1 Hz)

```
gui_web (POST /api/detection) -> Redis (uav1_detections)
frontend (Confirm Target)     -> gcs_be -> Redis task queue -> sandbox_node
                                                                    |
                    Redis (uav1_confirmed_targets) <----------------+
                                                                    |
                    /icn/out/detection <-----------------------------+
```

1. Detections are injected via the gui_web control panel into Redis
2. When a user clicks "Confirm Target" in the frontend, gcs_be dispatches a
   `target_action_enabled` message to the Redis task queue for the agent
3. The sandbox_node polls the queue, picks up the message, and updates
   `{agent_id}_confirmed_targets` in Redis
4. On each detection publish cycle, the node cross-references detections with
   confirmed targets and publishes only confirmed ones

### Command Queue Consumption (0.5s polling)

The node polls `tasks.pull(agent_id)` for each active agent to receive
messages dispatched by gcs_be. Currently handled message types:

- `target_action_enabled` - Adds target_id to confirmed_targets
- `target_action_disabled` - Removes target_id from confirmed_targets

All other message types are silently ignored (logged at debug level).
Follow target actions are not wired.

## Code Structure

```
sandbox/sandbox_node/
    sandbox_node.py   - ROS2 Node class (publishers, timers, main entry point)
    icn_logic.py      - Pure Python logic (no ROS2 deps, unit-testable)
    requirements.txt  - Python dependencies
    context/
        ARCHITECTURE.md - This file
```

The logic is split into two files:
- `icn_logic.py` contains all business logic with no ROS2 imports
- `sandbox_node.py` contains the ROS2 Node class that calls into icn_logic

This separation allows `icn_logic.py` to be unit-tested without a ROS2
installation.

## Docker Setup

The node runs as a separate container (`sandbox_node` service) alongside the
main sandbox container. It uses `ros:humble-ros-base` as the base image with
only `icn_msgs` built from source via colcon.

The `gcs_shared_utils` wheel provides the Redis task queue (`message_queue`)
and type definitions (`gcs_types`).

## Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `REDIS_HOST` | `localhost` | Redis server hostname |
| `REDIS_PORT` | `6379` | Redis server port |
| `AGENT_IDS` | `uav1` | Comma-separated fallback agent IDs |
| `ROS_DOMAIN_ID` | `0` | ROS2 domain for DDS discovery |

## Components Left Untouched

- **gcs_fe** - Sends the same WebSocket messages
- **gcs_be** - Dispatches to the same Redis task queue
- **sandbox_manager** - Generates simulated position/state data
- **gui_web** - Injects detections via REST API
- **gcs_shared_utils** - Used as-is (installed from wheel)
