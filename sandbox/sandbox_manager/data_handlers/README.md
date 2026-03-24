# Data Handlers System

This directory contains modular data handlers for injecting different types of data into Redis during sandbox execution. Each handler manages a specific data type (battery, GPS health, Silvus, etc.) with its own structure, update rate, and update logic.

## Architecture

### Base Handler (`base_handler.py`)

All data handlers inherit from `BaseDataHandler`, which defines the interface:

- **`data_type`**: The Redis key suffix (e.g., `"soc"`, `"gps_health"`)
- **`update_rate_hz`**: Update frequency in Hz (updates per second)
- **`data_structure`**: Template showing the expected data structure
- **`generate_update()`**: Logic to generate the next data update
- **`should_update()`**: Checks if enough time has passed since last update

### Handler Registry (`__init__.py`)

The `DataHandlerRegistry` orchestrates all handlers:

- Initializes handlers from `initial_state.json`
- Tracks update timing for each handler
- Generates updates based on each handler's update rate
- Merges updates into the current state

## Available Handlers

### Battery Handler (`battery_handler.py`)
- **Data Type**: `soc` (State of Charge)
- **Update Rate**: 0.5 Hz (every 2 seconds)
- **Structure**: `{"percentage": 0.85}` (0.0 to 1.0)
- **Logic**: Simulates battery drain over time with configurable drain rate

### GPS Health Handler (`gps_health_handler.py`)
- **Data Type**: `gps_health`
- **Update Rate**: 0.2 Hz (every 5 seconds)
- **Structure**: 
  ```json
  {
    "fix_type": 3,
    "satellites_visible": 14,
    "eph_cm": 80,
    "h_acc_mm": 400
  }
  ```
- **Logic**: Updates GPS metrics with optional small random variations

### Silvus Handler (`silvus_handler.py`)
- **Data Type**: `silvus` (global, not per-agent)
- **Update Rate**: 0.2 Hz (every 5 seconds)
- **Structure**: Dictionary of node IDs to node data
- **Logic**: Updates signal strength, timestamps, and age with variations

### Agent Status Handler (`agent_status_handler.py`)
- **Data Type**: `agent_status`
- **Update Rate**: 0.5 Hz (every 2 seconds)
- **Structure**: Full agent status dictionary
- **Logic**: Preserves most fields, updates status-related fields

### FOV Handler (`fov_handler.py`)
- **Data Type**: `fov_configuration`
- **Update Rate**: 0.1 Hz (every 10 seconds)
- **Structure**: FOV configuration with azimuth, elevation, modes
- **Logic**: Updates timestamp, preserves configuration

## Adding a New Handler

1. **Create a new handler file** (e.g., `my_data_handler.py`):

```python
from typing import Any, Dict, Optional
from .base_handler import BaseDataHandler

class MyDataHandler(BaseDataHandler):
    @property
    def data_type(self) -> str:
        return "my_data_type"
    
    @property
    def update_rate_hz(self) -> float:
        return 1.0  # Update once per second
    
    @property
    def data_structure(self) -> Dict[str, Any]:
        return {
            "field1": "value1",
            "field2": 123,
        }
    
    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        # Your update logic here
        return {
            "field1": "updated_value",
            "field2": 456,
        }
```

2. **Register it in `__init__.py`**:

```python
from .my_data_handler import MyDataHandler

# In DataHandlerRegistry.__init__():
if "my_data_type" in agent_data:
    self._agent_handlers[agent_id]["my_data_type"] = MyDataHandler(
        initial_data=agent_data["my_data_type"]
    )
```

3. **Add initial data to `initial_state.json`**:

```json
{
  "agents": {
    "uav1": {
      "my_data_type": {
        "field1": "initial_value",
        "field2": 100
      }
    }
  }
}
```

## Integration

The handlers are automatically used by:
- **Plan Player** (`plan_player.py`): Updates data during plan execution
- **Static Mode** (`injector.py`): Updates data when no plan is provided (injector runs via `sandbox_manager` entry point)

Both modes call `DataHandlerRegistry.generate_updates()` which:
1. Checks each handler's `should_update()` based on its update rate
2. Calls `generate_update()` for handlers that need updates
3. Returns updates organized by agent and data type
4. Updates are merged into `_current_state` and written to Redis

## Data Flow

```
initial_state.json
    ↓
DataHandlerRegistry (initializes handlers)
    ↓
Plan Player / Static Mode (calls generate_updates periodically)
    ↓
Handlers generate updates based on their rates
    ↓
Updates merged into _current_state
    ↓
Written to Redis keys: {agent_id}_{data_type}
```

## Notes

- **Position data** (`global_position`, `imu_data`) is handled by command executors, not data handlers
- **Nested data** (e.g., `soc` within `agent_status`) is handled specially to merge correctly
- **Silvus data** is global (not per-agent) and handled separately
- Handlers are independent and can be enabled/disabled by presence in `initial_state.json`
