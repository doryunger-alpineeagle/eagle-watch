# GCS Backend Architecture

## Overview

The GCS Backend (`gcs_be`) bridges the frontend React application with the agents_manager (ROS2 layer) via Redis and WebSocket. It consolidates agent telemetry, manages swarm state, and pushes data to connected frontends.

## Push-Based Data Flow

All data delivery from BE to FE is push-based, gated by the `app_ready` handshake. No timers run until a frontend client connects and signals readiness.

### Lifecycle

1. Frontend connects via WebSocket
2. Frontend sends one-shot requests: `config`, `map_markers_data`
3. Frontend sends `app_ready` with `swarm_id`
4. Backend starts all push timers:
   - **Status push** (1s interval): pushes `swarm_status` and `active_agents` only when their underlying Redis data changes (per-key hash change detection). An immediate snapshot of both is sent on `app_ready` before the timer starts.
   - **High-rate push** (250ms interval): consolidates telemetry data (global_position, imu_data, detections, beams, FOV, etc.) from Redis and pushes as `agents_high_rate_data`
5. When the last client disconnects, all timers stop (`_data_push_active` flag set to False)

### Change Detection (Swarm Status)

The status push timer uses a per-key cryptographic hash map to detect changes efficiently:

- **Tracked keys**: `swarm_data:{swarm_id}` (via HGET), plus static keys (`active_nodes`, `discoverable_agents`, `silvus_nodes_data`, `current_swarm_orbit`) and dynamic per-agent keys (`{agent}_agent_status`).
- **Mechanism**: On each 1s tick, a Redis pipeline fetches all tracked keys in a single round-trip. MD5 hashes of the raw byte values are compared against the stored hash map (`_swarm_key_hashes`). If any hash differs, the full `get_latest_swarm_status()` aggregation runs and the result is pushed. If all hashes match, the tick is a no-op.
- **Dynamic agent list**: The agent list is extracted from `swarm_data` on each change. When agents join or leave, the `swarm_data` hash changes, triggering a re-read that updates `_cached_swarm_agents` and adjusts the set of tracked `{agent}_agent_status` keys for subsequent ticks.
- **Initial state**: On `app_ready`, all key hashes are populated and an immediate snapshot is pushed, ensuring the frontend never misses data on connect.

### Key Components

- **StatusPushHandlerMixin** (`handlers/status_push_handler.py`): 1s timer for swarm_status + active_agents (both change-driven via per-key hash detection)
- **HighRateHandlerMixin** (`handlers/high_rate_handler.py`): 250ms timer for telemetry consolidation
- **MessagesManager** (`messages_manager.py`): Composes all handler mixins, owns `start_all_push_timers()` / `stop_all_push_timers()`
- **MessagesAPI** (`messages_api.py`): WebSocket-facing API layer, pushes data via asyncio message queue
- **server.py**: WebSocket server, handles `app_ready` to start push, stops push on last client disconnect

## Redis Integration

Agent data is stored in Redis keys per agent (e.g., `{agent_id}_high_rate_data`, `{agent_id}_agent_status`). Swarm data is stored in the `swarm_data` hash. The status push timer uses a Redis pipeline to batch-read all swarm-related keys in a single round-trip for efficient change detection.

## WebSocket Communication

Single WebSocket server on `ws://0.0.0.0:8765`. Messages are dispatched by `type` field. Push data flows through an asyncio queue (`message_queue`) that drains to connected clients. The queue has a max size with oldest-message-drop policy.

## Message Queue System

Inter-process communication with agents_manager uses Redis pub/sub (channel `BE`) and a task queue (`message_queue` module). The BE listens for incoming messages and dispatches to handler mixins.

## Dependencies

- `redis` / `tenacity`: Redis connectivity with retry
- `websockets`: Async WebSocket server
- `strenum`: Typed message/command enums (shared via `gcs_shared_utils`)
