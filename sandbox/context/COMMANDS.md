# Sandbox Command Executors

This directory contains command executors that simulate drone behavior by generating waypoints over time.

## Overview

Instead of manually specifying every position update in the timeline, commands allow you to define high-level behaviors (like "orbit around a point") and the system will automatically generate waypoints during the command's duration.

## Command Format in Timeline

Commands are specified in timeline events using the `command` key:

```json
{
  "time": 10.0,
  "command": {
    "type": "orbit",
    "agent_id": "uav1",
    "params": {
      "center_lat": 48.307000,
      "center_lon": 11.908500,
      "center_alt": 120.0,
      "radius": 200.0,
      "duration": 30.0,
      "update_rate": 2.0,
      "clockwise": true
    }
  }
}
```

## Available Commands

### Takeoff Command

Generates waypoints that only change altitude, keeping position constant.

**Parameters:**
- `target_altitude` (required): Target altitude in meters
- `duration` (optional, default: 10.0): Duration of takeoff in seconds
- `update_rate` (optional, default: 2.0): Waypoint updates per second
- `altitude_type` (optional, default: "relative"): "amsl" or "relative"

**Example:**
```json
{
  "time": 0.0,
  "command": {
    "type": "takeoff",
    "agent_id": "uav1",
    "params": {
      "target_altitude": 100.0,
      "duration": 15.0,
      "update_rate": 2.0,
      "altitude_type": "relative"
    }
  },
  "updates": {
    "uav1_agent_status.status": "takeoff",
    "uav1_agent_status.state": {
      "armed": true,
      "mode": "AUTO.MISSION"
    }
  }
}
```

**Behavior:**
- Only altitude changes during takeoff
- Latitude and longitude remain constant
- Uses smooth easing for realistic acceleration/deceleration
- After takeoff completes, drone can move to waypoints

### Navigation Command

Generates smooth waypoints between multiple waypoints based on speed.

**Parameters:**
- `waypoints` (required): List of waypoints to navigate through (at least 2)
- `speed_mps` (optional, default: 12.0): Speed in meters per second
- `update_rate` (optional, default: 2.0): Waypoint updates per second
- `duration` (optional): Duration override (auto-calculated if not provided)

**Example:**
```json
{
  "time": 20.0,
  "command": {
    "type": "navigate",
    "agent_id": "uav1",
    "params": {
      "waypoints": [
        {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
        {"latitude": 48.307000, "longitude": 11.908000, "altitude": 120.0},
        {"latitude": 48.308000, "longitude": 11.909000, "altitude": 120.0}
      ],
      "speed_mps": 12.0,
      "update_rate": 2.0
    }
  }
}
```

**Behavior:**
- Automatically breaks down straight-line paths into waypoints based on speed
- Calculates travel time and generates appropriate number of waypoints
- Smooth interpolation between waypoints
- Calculates proper heading (yaw) for each waypoint

### Orbit Command

Generates waypoints around a circular orbit with continuous regeneration.

**Parameters:**
- `center_lat` (required): Latitude of orbit center
- `center_lon` (required): Longitude of orbit center
- `center_alt` (required): Altitude of orbit center in meters
- `radius` (optional, default: 150.0): Orbit radius in meters
- `speed_mps` (optional, default: 12.0): Speed in meters per second
- `duration` (optional, default: 10.0): Duration of orbit in seconds (0 = unlimited)
- `update_rate` (optional, default: 2.0): Waypoint updates per second
- `clockwise` (optional, default: true): Direction of orbit

**Example:**
```json
{
  "time": 20.0,
  "command": {
    "type": "orbit",
    "agent_id": "uav1",
    "params": {
      "center_lat": 48.307000,
      "center_lon": 11.908500,
      "center_alt": 120.0,
      "radius": 200.0,
      "speed_mps": 12.0,
      "duration": 120.0,
      "update_rate": 2.0,
      "clockwise": true
    }
  }
}
```

**Behavior:**
- Generates waypoints in batches (1 orbit per batch)
- Automatically regenerates waypoints when batch runs out
- Continues orbiting as long as duration allows (or indefinitely if duration=0)
- Calculates proper heading (yaw) tangent to the orbit circle

### Landing Command

Navigates to home position, then descends vertically to touchdown.

**Parameters:**
- `home_lat` (required): Latitude of home/landing position
- `home_lon` (required): Longitude of home/landing position
- `home_alt` (optional, default: 0.0): Landing altitude (ground level)
- `speed_mps` (optional, default: 12.0): Speed for navigation phase (m/s)
- `descent_speed_mps` (optional, default: 2.0): Speed for descent phase (m/s)
- `update_rate` (optional, default: 2.0): Waypoint updates per second
- `duration` (optional): Duration override (auto-calculated if not provided)

**Example:**
```json
{
  "time": 270.0,
  "command": {
    "type": "landing",
    "agent_id": "uav1",
    "params": {
      "home_lat": 48.306000,
      "home_lon": 11.907000,
      "home_alt": 0.0,
      "speed_mps": 12.0,
      "descent_speed_mps": 2.0,
      "update_rate": 2.0
    }
  },
  "updates": {
    "uav1_agent_status.status": "landing"
  }
}
```

**Behavior:**
- **Phase 1 - Navigation**: Moves from current position to home position (horizontal + vertical movement)
- **Phase 2 - Descent**: Once at home position, descends vertically (altitude only)
- Automatically calculates duration based on distances and speeds
- Uses smooth easing for descent phase
- Keeps heading constant during descent

## How It Works

1. When a command event is encountered in the timeline, a command executor is created
2. The executor generates waypoints continuously during its duration
3. Waypoints are injected into Redis at the specified update rate
4. The command automatically stops after its duration expires

## Orbit Command Integration with gcs_be

The orbit command automatically manages orbit state through lifecycle hooks:

- **`on_command_start()`**: Sets `raw_orbit_data`, `orbit_status`, and related fields in `agent_status`
- **gcs_be processing**: gcs_be processes `raw_orbit_data` and creates `additional_features.orbit` for the frontend
- **Status determination**: gcs_be automatically determines the agent status as "orbit" when `orbit_status` is set
- **`on_command_end()`**: Clears all orbit-related data from `agent_status` when orbit ends

This ensures the frontend correctly displays the orbit circle and orbit status, not just loitering behavior.

## Command Lifecycle Hooks

Commands can implement lifecycle hooks for state management:

- **`on_command_start(agent_status)`**: Called when command starts
  - Returns dictionary of state updates to apply
  - Used to set command-specific state (e.g., orbit data)

- **`on_command_end(agent_status)`**: Called when command ends
  - Returns dictionary of state updates to apply
  - Used to clean up command-specific state (e.g., clear orbit data)

The timeline player automatically calls these hooks and applies the returned updates.

## Creating New Commands

To create a new command executor:

1. Create a new file in this directory (e.g., `my_command.py`)
2. Inherit from `BaseCommandExecutor`
3. Implement the `generate_waypoints()` method
4. Register it in `__init__.py`
5. Add handling in `timeline_player.py`'s `_handle_command_event()` method

**Example:**

Example:

```python
from .base_command import BaseCommandExecutor

class MyCommandExecutor(BaseCommandExecutor):
    def generate_waypoints(self, start_position, current_time):
        # Generate waypoints based on command logic
        yield {
            "global_position": {
                "latitude": lat,
                "longitude": lon,
                "altitude": alt
            },
            "imu_data": {
                "roll": 0.0,
                "pitch": 0.0,
                "yaw": heading
            }
        }
```
