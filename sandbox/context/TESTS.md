# Sandbox Tests

Tests for the sandbox command execution system.

## Running Tests

```bash
# Install test dependencies
pip install pytest

# Run all tests
pytest tests/

# Run specific test file
pytest tests/test_commands.py

# Run with verbose output
pytest tests/ -v

# Run with coverage
pytest tests/ --cov=commands --cov=sandbox_manager
```

## Test Structure

- **`test_commands.py`**: Tests for individual command executors (takeoff, navigation, orbit, landing)
- **`test_timeline_player.py`**: Tests for timeline player functionality and command execution
- **`test_path_generator.py`**: Tests for path generation utilities
- **`test_state_management.py`**: Tests for state management, especially orbit data clearing

## Key Test Areas

### Command Execution
- Command initialization
- Waypoint generation
- Path generation from current position
- Duration calculations

### Timeline Player
- Command detection
- Command execution
- State updates
- Redis integration

### State Management
- Orbit data setting when orbit starts
- Orbit data clearing when orbit ends
- State consistency during updates
- Cleanup on stop

## Test Coverage

The tests verify:
1. Commands generate waypoints correctly
2. Navigation starts from current position
3. Orbit data is set and cleared properly
4. State remains consistent during execution
5. Commands complete and clean up correctly
