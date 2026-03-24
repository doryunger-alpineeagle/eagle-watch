#!/usr/bin/env python3
"""Test script to verify navigation command fixes and functionality."""

import sys
import os
from pathlib import Path

# Add sandbox directory to path
sandbox_dir = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_dir))
sys.path.insert(0, str(sandbox_dir / "commands"))


def test_imports():
    """Test that all modules can be imported."""
    print("Testing imports...")
    try:
        import math
        from commands.navigation_command import NavigationCommandExecutor
        from commands.base_command import BaseCommandExecutor
        from commands.takeoff_command import TakeoffCommandExecutor
        from commands.orbit_command import OrbitCommandExecutor

        print("✓ All imports successful")
        return True
    except Exception as e:
        print(f"✗ Import failed: {e}")
        return False


def test_navigation_with_duration():
    """Test navigation command with explicit duration."""
    print("\nTesting navigation command with explicit duration...")
    try:
        from commands.navigation_command import NavigationCommandExecutor

        command_params = {
            "waypoints": [
                {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
                {"latitude": 48.306100, "longitude": 11.907100, "altitude": 100.0},
                {"latitude": 48.306200, "longitude": 11.907200, "altitude": 100.0},
            ],
            "speed_mps": 12.0,
            "duration": 30.0,  # Explicit duration
            "update_rate": 10.0,
        }

        executor = NavigationCommandExecutor("uav1", command_params)
        assert executor.duration == 30.0, "Duration should be set to 30.0"

        # Test waypoint generation
        start_position = {
            "latitude": 48.306000,
            "longitude": 11.907000,
            "altitude": 100.0,
        }

        # Generate waypoints at different times
        updates_0 = list(executor.generate_waypoints(start_position, 0.0))
        assert len(updates_0) > 0, "Should generate waypoints at t=0"

        updates_5 = list(executor.generate_waypoints(start_position, 5.0))
        assert len(updates_5) > 0, "Should generate waypoints at t=5"

        updates_30 = list(executor.generate_waypoints(start_position, 30.0))
        assert len(updates_30) > 0, "Should generate waypoints at t=30"

        # Verify position updates
        assert (
            "global_position" in updates_0[0]
        ), "Update should contain global_position"
        assert "imu_data" in updates_0[0], "Update should contain imu_data"

        print("✓ Navigation with explicit duration works")
        return True
    except Exception as e:
        print(f"✗ Navigation with duration failed: {e}")
        import traceback

        traceback.print_exc()
        return False


def test_navigation_auto_duration():
    """Test navigation command with auto-calculated duration."""
    print("\nTesting navigation command with auto-calculated duration...")
    try:
        from commands.navigation_command import NavigationCommandExecutor

        command_params = {
            "waypoints": [
                {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
                {"latitude": 48.306100, "longitude": 11.907100, "altitude": 100.0},
                {"latitude": 48.306200, "longitude": 11.907200, "altitude": 100.0},
            ],
            "speed_mps": 12.0,
            # No duration - should be auto-calculated
            "update_rate": 10.0,
        }

        executor = NavigationCommandExecutor("uav1", command_params)
        assert executor.duration is None, "Duration should be None initially"

        # Test waypoint generation (this should calculate duration)
        start_position = {
            "latitude": 48.306000,
            "longitude": 11.907000,
            "altitude": 100.0,
        }

        # First call should calculate duration
        updates = list(executor.generate_waypoints(start_position, 0.0))
        assert (
            executor.duration is not None
        ), "Duration should be calculated after first waypoint generation"
        assert executor.duration > 0, "Duration should be positive"

        print(
            f"✓ Navigation with auto duration works (calculated: {executor.duration:.2f}s)"
        )
        return True
    except Exception as e:
        print(f"✗ Navigation with auto duration failed: {e}")
        import traceback

        traceback.print_exc()
        return False


def test_math_usage():
    """Test that math module is accessible throughout navigation command."""
    print("\nTesting math module usage...")
    try:
        from commands.navigation_command import NavigationCommandExecutor

        command_params = {
            "waypoints": [
                {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
                {"latitude": 48.306100, "longitude": 11.907100, "altitude": 100.0},
            ],
            "speed_mps": 12.0,
            "duration": 10.0,
            "update_rate": 10.0,
        }

        executor = NavigationCommandExecutor("uav1", command_params)
        start_position = {
            "latitude": 48.306000,
            "longitude": 11.907000,
            "altitude": 100.0,
        }

        # Test multiple waypoint generations to ensure math is accessible
        for t in [0.0, 1.0, 2.0, 5.0, 10.0]:
            updates = list(executor.generate_waypoints(start_position, t))
            assert len(updates) > 0, f"Should generate waypoints at t={t}"

            # Verify yaw calculation uses math (this was the failing case)
            if updates[0].get("imu_data", {}).get("yaw") is not None:
                yaw = updates[0]["imu_data"]["yaw"]
                assert 0 <= yaw <= 360, f"Yaw should be between 0 and 360, got {yaw}"

        print("✓ Math module usage works correctly")
        return True
    except Exception as e:
        print(f"✗ Math usage test failed: {e}")
        import traceback

        traceback.print_exc()
        return False


def test_get_updates_for_time():
    """Test the get_updates_for_time method with None duration."""
    print("\nTesting get_updates_for_time with None duration...")
    try:
        from commands.base_command import BaseCommandExecutor
        from commands.navigation_command import NavigationCommandExecutor

        command_params = {
            "waypoints": [
                {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
                {"latitude": 48.306100, "longitude": 11.907100, "altitude": 100.0},
            ],
            "speed_mps": 12.0,
            # No duration
            "update_rate": 10.0,
        }

        executor = NavigationCommandExecutor("uav1", command_params)
        start_position = {
            "latitude": 48.306000,
            "longitude": 11.907000,
            "altitude": 100.0,
        }

        # Test with None duration (before calculation)
        assert executor.duration is None, "Duration should be None initially"

        # This should not crash even with None duration
        updates = executor.get_updates_for_time(start_position, 0.0)
        assert isinstance(updates, list), "Should return a list"

        # After first call, duration should be calculated
        updates = executor.get_updates_for_time(start_position, 1.0)
        assert executor.duration is not None, "Duration should be calculated"

        print("✓ get_updates_for_time works with None duration")
        return True
    except Exception as e:
        print(f"✗ get_updates_for_time test failed: {e}")
        import traceback

        traceback.print_exc()
        return False


def test_position_formatting():
    """Test that position values handle None correctly."""
    print("\nTesting position formatting with None values...")
    try:
        from commands.navigation_command import NavigationCommandExecutor

        command_params = {
            "waypoints": [
                {"latitude": 48.306000, "longitude": 11.907000, "altitude": 100.0},
                {"latitude": 48.306100, "longitude": 11.907100, "altitude": 100.0},
            ],
            "speed_mps": 12.0,
            "duration": 10.0,
            "update_rate": 10.0,
        }

        executor = NavigationCommandExecutor("uav1", command_params)

        # Test with position that might have None values
        start_position = {
            "latitude": 48.306000,
            "longitude": 11.907000,
            "altitude": 100.0,
        }

        updates = list(executor.generate_waypoints(start_position, 0.0))
        assert len(updates) > 0, "Should generate updates"

        # Verify formatting doesn't crash
        pos = updates[0]["global_position"]
        lat_str = f"{pos.get('latitude') or 0.0:.6f}"
        lon_str = f"{pos.get('longitude') or 0.0:.6f}"
        alt_str = f"{pos.get('altitude') or 0.0:.1f}"

        assert float(lat_str) > 0, "Latitude should be formatted correctly"
        assert float(lon_str) > 0, "Longitude should be formatted correctly"
        assert float(alt_str) > 0, "Altitude should be formatted correctly"

        print("✓ Position formatting works with None handling")
        return True
    except Exception as e:
        print(f"✗ Position formatting test failed: {e}")
        import traceback

        traceback.print_exc()
        return False


def main():
    """Run all tests."""
    print("=" * 60)
    print("Navigation Command Functionality Test")
    print("=" * 60)

    tests = [
        test_imports,
        test_navigation_with_duration,
        test_navigation_auto_duration,
        test_math_usage,
        test_get_updates_for_time,
        test_position_formatting,
    ]

    results = []
    for test in tests:
        try:
            result = test()
            results.append(result)
        except Exception as e:
            print(f"✗ Test {test.__name__} crashed: {e}")
            import traceback

            traceback.print_exc()
            results.append(False)

    print("\n" + "=" * 60)
    print("Test Summary")
    print("=" * 60)
    passed = sum(results)
    total = len(results)
    print(f"Passed: {passed}/{total}")

    if all(results):
        print("✓ All tests passed!")
        return 0
    else:
        print("✗ Some tests failed!")
        return 1


if __name__ == "__main__":
    sys.exit(main())
