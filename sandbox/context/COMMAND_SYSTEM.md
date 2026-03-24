# Sandbox Command Execution System

## Overview

The sandbox now supports command-based waypoint generation, allowing scenarios to define high-level behaviors instead of manually specifying every position update. Commands automatically generate waypoints during their allocated time, making scenarios more realistic and easier to maintain.

## Problem Solved

Previously, the timeline required manually specifying every position update, which:
- Made scenarios brittle and hard to maintain
- Didn't reflect realistic drone behavior
- Required many manual waypoint calculations
- Made it difficult to test command behaviors

Now, commands can be defined in the timeline, and the system automatically generates waypoints at a specified rate during the command's duration.

## Architecture

### Command Executors (`sandbox/commands/`)

Command executors are classes that generate waypoints based on command parameters:

- **BaseCommandExecutor**: Abstract base class defining the interface
- **TakeoffCommandExecutor**: Generates waypoints that only change altitude
- **NavigationCommandExecutor**: Generates smooth waypoints between multiple waypoints
- **LandingCommandExecutor**: Generates waypoints for landing sequence

### Path Generator (`sandbox/commands/path_generator.py`)

Utility functions for generating smooth waypoint paths:

- **`generate_waypoints_between()`**: Creates waypoints along a straight line based on speed
- **`generate_hermite_spline()`**: Creates smooth curved paths between waypoints
- **`calculate_distance_meters()`**: Calculates distance between two GPS coordinates

### Timeline Player Integration

The `TimelinePlayer` has been enhanced to:
1. Detect command events in the timeline
2. Create command executors when commands are encountered
3. Continuously generate waypoints during command execution
4. Inject waypoints into Redis at the specified update rate

## Usage

### Timeline Format

Commands are specified in timeline events using the `command` key:

```json
{
  "time": 20.0,
  "command": {
    "type": "navigate",
    "agent_id": "uav1",
    "params": {
      "waypoints": [
        {"latitude": 48.307000, "longitude": 11.908500, "altitude": 120.0}
      ],
      "speed_mps": 12.0,
      "update_rate": 2.0
    }
  }
}
```

## How It Works

1. **Command Detection**: When the timeline player encounters an event with a `command` key, it creates a command executor
2. **Waypoint Generation**: The executor generates waypoints based on the current time relative to command start
3. **Continuous Updates**: Waypoints are generated continuously during the command's duration at the specified update rate
4. **Redis Injection**: Generated waypoints are injected into Redis, updating the agent's position in real-time
5. **Automatic Cleanup**: Commands automatically stop after their duration expires

## Creating New Commands

To add a new command type:

1. Create a new executor class in `sandbox/commands/` (e.g., `patrol_command.py`)
2. Inherit from `BaseCommandExecutor`
3. Implement `generate_waypoints()` method
4. Register in `sandbox/commands/__init__.py`
5. Add handling in `timeline_player.py._handle_command_event()`

Example:

```python
from .base_command import BaseCommandExecutor

class PatrolCommandExecutor(BaseCommandExecutor):
    def generate_waypoints(self, start_position, current_time):
        # Calculate patrol waypoints based on current_time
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

## Benefits

1. **Realistic Behavior**: Commands generate smooth, continuous waypoint updates
2. **Easier Maintenance**: Define high-level behaviors instead of manual waypoints
3. **Flexible**: Easy to add new command types
4. **Testable**: Can test command behaviors without real drones
5. **Configurable**: Update rates and durations are easily adjustable
6. **UI Integration**: Commands can set state data for proper frontend display

## State Management Architecture

State management is handled by command executors through lifecycle hooks:

- **`on_command_start()`**: Called when command starts, can return state updates
- **`on_command_end()`**: Called when command ends, can return state updates (e.g., clearing orbit data)

The timeline player calls these hooks and applies the returned state updates. This design:
- Keeps state management logic with the commands that need it
- Makes it easy to add new commands with their own state requirements
- Ensures proper cleanup when commands end

**Example**: Commands can implement these hooks to manage their own state requirements.

## Migration

To migrate existing timelines to use commands:

1. Identify repetitive waypoint patterns (e.g., circular motion)
2. Replace manual waypoint updates with a command event
3. Set appropriate duration and update rate
4. Test the scenario to ensure smooth behavior

## Command Types

### Takeoff Command

The takeoff command simulates realistic takeoff behavior:

- **Altitude Only**: Only altitude changes during takeoff
- **Position Constant**: Latitude and longitude remain constant
- **Smooth Motion**: Uses easing function for realistic acceleration/deceleration
- **After Takeoff**: Once takeoff completes, the drone can then move to waypoints

This matches real drone behavior where takeoff is a vertical ascent before horizontal movement begins.

### Navigation Command

The navigation command creates smooth paths between waypoints:

- **Speed-Based**: Generates waypoints based on specified speed (e.g., 12 m/s)
- **Automatic Path Generation**: Breaks down straight-line paths into appropriate number of waypoints
- **Smooth Interpolation**: Creates waypoints at regular intervals based on update rate
- **Heading Calculation**: Automatically calculates proper yaw (heading) for each waypoint
- **Multi-Waypoint Support**: Navigates through multiple waypoints in sequence

**Example Flow:**
1. Takeoff for 1-2 minutes (altitude only)
2. Navigate through waypoint 1 → waypoint 2 (smooth path generation)
3. Continue to landing location
4. Begin landing sequence

### Landing Command

The landing command handles the complete landing sequence:

- **Two-Phase Approach**: Navigation phase + Descent phase
- **Phase 1 - Navigation**: Moves from current position to home position
  - Uses speed-based waypoint generation
  - Handles both horizontal and vertical movement
  - Calculates proper heading towards home
- **Phase 2 - Descent**: Vertical descent to touchdown
  - Only altitude changes (position constant at home)
  - Uses slower descent speed (default 2 m/s)
  - Smooth easing for realistic descent
- **Automatic Duration**: Calculates total duration based on distances and speeds

## Path Generation System

The path generator system ensures smooth, realistic drone movement:

### Speed-Based Waypoint Generation

Waypoints are generated based on:
- **Speed**: Drone speed in meters per second (e.g., 12 m/s)
- **Update Rate**: How often waypoints are injected (e.g., 2 Hz = 2 waypoints/second)
- **Distance**: Total distance between waypoints

**Calculation:**
- Travel time = Distance / Speed
- Number of waypoints = Travel time × Update rate
- Waypoint interval = 1 / Update rate seconds

This ensures the drone appears to move at the specified speed with smooth motion.

### Example: Navigation Between Waypoints

Given:
- Waypoint 1: (48.306, 11.907, 100m)
- Waypoint 2: (48.308, 11.909, 120m)
- Speed: 12 m/s
- Update rate: 2 Hz

The system:
1. Calculates distance: ~280m
2. Calculates travel time: ~23 seconds
3. Generates ~46 waypoints (23s × 2 Hz)
4. Injects waypoints every 0.5 seconds

Result: Smooth, realistic movement at 12 m/s.

## Future Enhancements

Potential command types to add:
- **Patrol**: Follow a series of waypoints in a loop
- **Search Pattern**: Zigzag or spiral search pattern
- **Follow**: Follow another agent or target
- **Landing**: Smooth descent to a landing point
