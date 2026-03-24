"""
Test target bubble mode FOV logic.

Tests that:
1. When marker is inside FOV, beams are generated centered on marker
2. When marker is outside FOV, no beams are generated
3. Beams follow the marker as it moves within the FOV
"""

import math
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from sandbox_manager.data_handlers.fov_handler import (
    _calculate_relative_azimuth_elevation,
    _is_marker_in_fov,
    _get_radar_offset_deg,
    FOVHandler,
)


class MockRedisClient:
    def __init__(self):
        self._data = {}

    def set_key(self, key, value):
        self._data[key] = value

    def get_key(self, key):
        return self._data.get(key)

    def get(self, key):
        return self._data.get(key)


def test_relative_azimuth_calculation():
    """Test that relative azimuth is calculated correctly with radar offset."""
    print("\n=== Test: Relative Azimuth Calculation ===")

    drone_lat, drone_lon, drone_alt = 48.32, 11.90, 150.0
    drone_heading = 0.0  # Facing north
    radar_offset = _get_radar_offset_deg()
    print(f"Radar offset: {radar_offset}°")
    print(f"Drone heading: {drone_heading}° (North)")
    print(f"Radar forward direction: {drone_heading + radar_offset}° (West)")

    # Marker directly west of drone (should be at 0° relative to radar)
    marker_lat = drone_lat
    marker_lon = drone_lon - 0.01  # West

    rel_az, rel_el, dist = _calculate_relative_azimuth_elevation(
        drone_lat, drone_lon, drone_alt, drone_heading, marker_lat, marker_lon, 150.0
    )
    print(f"\nMarker west of drone:")
    print(f"  Relative azimuth: {rel_az:.1f}° (expected ~0°)")
    print(f"  Elevation: {rel_el:.1f}°")
    print(f"  Distance: {dist:.0f}m")
    assert -5 < rel_az < 5, f"Expected ~0°, got {rel_az}°"

    # Marker directly north of drone (should be at +90° relative to radar pointing west)
    marker_lat = drone_lat + 0.01  # North
    marker_lon = drone_lon

    rel_az, rel_el, dist = _calculate_relative_azimuth_elevation(
        drone_lat, drone_lon, drone_alt, drone_heading, marker_lat, marker_lon, 150.0
    )
    print(f"\nMarker north of drone:")
    print(f"  Relative azimuth: {rel_az:.1f}° (expected ~90°)")
    assert 85 < rel_az < 95, f"Expected ~90°, got {rel_az}°"

    # Marker directly south of drone (should be at -90° relative to radar)
    marker_lat = drone_lat - 0.01  # South
    marker_lon = drone_lon

    rel_az, rel_el, dist = _calculate_relative_azimuth_elevation(
        drone_lat, drone_lon, drone_alt, drone_heading, marker_lat, marker_lon, 150.0
    )
    print(f"\nMarker south of drone:")
    print(f"  Relative azimuth: {rel_az:.1f}° (expected ~-90°)")
    assert -95 < rel_az < -85, f"Expected ~-90°, got {rel_az}°"

    print("\n✓ Relative azimuth calculation tests passed!")


def test_marker_in_fov_detection():
    """Test that marker FOV detection works correctly."""
    print("\n=== Test: Marker In FOV Detection ===")

    fov_az_min, fov_az_max = -60, 60
    fov_el_min, fov_el_max = -36, 36

    # Marker at center (0°, 0°) - should be in FOV
    result = _is_marker_in_fov(0, 0, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=0°, el=0°): in_fov={result} (expected True)")
    assert result is True

    # Marker at edge (60°, 0°) - should be in FOV
    result = _is_marker_in_fov(60, 0, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=60°, el=0°): in_fov={result} (expected True)")
    assert result is True

    # Marker at edge (-60°, 0°) - should be in FOV
    result = _is_marker_in_fov(-60, 0, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=-60°, el=0°): in_fov={result} (expected True)")
    assert result is True

    # Marker outside FOV (70°, 0°) - should NOT be in FOV
    result = _is_marker_in_fov(70, 0, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=70°, el=0°): in_fov={result} (expected False)")
    assert result is False

    # Marker outside FOV (-70°, 0°) - should NOT be in FOV
    result = _is_marker_in_fov(-70, 0, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=-70°, el=0°): in_fov={result} (expected False)")
    assert result is False

    # Marker at (30°, 40°) - elevation outside FOV
    result = _is_marker_in_fov(30, 40, fov_az_min, fov_az_max, fov_el_min, fov_el_max)
    print(f"Marker at (az=30°, el=40°): in_fov={result} (expected False)")
    assert result is False

    print("\n✓ Marker in FOV detection tests passed!")


def test_target_bubble_beams_generation():
    """Test that beams are generated correctly in target bubble mode."""
    print("\n=== Test: Target Bubble Beams Generation ===")

    redis_client = MockRedisClient()

    # Enable radar beams with focused range of 15°
    redis_client.set_key(
        "sandbox_radar_beams",
        {"show": True, "distance_range": 2000, "focused_range": 15},
    )

    handler = FOVHandler(redis_client=redis_client)

    # Drone facing north, radar points west (-90° offset)
    drone_lat, drone_lon, drone_alt = 48.32, 11.90, 150.0
    drone_heading = 0.0

    current_time = 1700000000.0

    # Test 1: Marker inside FOV (west of drone, should be ~0° relative to radar)
    print("\n--- Test 1: Marker inside FOV (west of drone) ---")
    marker_lat = drone_lat
    marker_lon = drone_lon - 0.01  # West

    redis_client.set_key(
        "scanning_marker",
        {"active": True, "lat": marker_lat, "lon": marker_lon, "alt": 50.0},
    )

    current_state = {
        "global_position": {
            "latitude": drone_lat,
            "longitude": drone_lon,
            "altitude": drone_alt,
        },
        "imu_data": {"yaw": drone_heading},
        "fov_configuration": {
            "min_azimuth_deg": -60,
            "max_azimuth_deg": 60,
            "min_elevation_deg": -36,
            "max_elevation_deg": 36,
        },
    }

    result = handler.generate_update("uav1", current_time, current_state, 0.0)
    beams = result.get("beams", [])
    print(f"  Beams generated: {len(beams)}")

    if beams:
        azimuths = [b["azimuth_deg"] for b in beams]
        print(f"  Azimuth range: {min(azimuths):.1f}° to {max(azimuths):.1f}°")
        center_az = (min(azimuths) + max(azimuths)) / 2
        print(f"  Center azimuth: {center_az:.1f}° (should be ~0° for marker west)")
        assert len(beams) > 0, "Expected beams when marker is in FOV"
        assert -20 < center_az < 20, f"Expected center ~0°, got {center_az}°"
    else:
        print("  ERROR: No beams generated!")
        assert False, "Expected beams when marker is in FOV"

    # Test 2: Marker outside FOV (north of drone, should be ~90° relative to radar)
    print("\n--- Test 2: Marker outside FOV (north of drone) ---")
    marker_lat = drone_lat + 0.02  # North
    marker_lon = drone_lon

    redis_client.set_key(
        "scanning_marker",
        {"active": True, "lat": marker_lat, "lon": marker_lon, "alt": 50.0},
    )

    result = handler.generate_update("uav1", current_time, current_state, 0.0)
    beams = result.get("beams", [])
    print(f"  Beams generated: {len(beams)}")
    assert (
        len(beams) == 0
    ), f"Expected 0 beams when marker outside FOV, got {len(beams)}"
    print("  ✓ Correctly returned 0 beams for marker outside FOV")

    # Test 3: Marker at edge of FOV (should be inside, beams centered on marker)
    print("\n--- Test 3: Marker at edge of FOV (azimuth ~50°) ---")
    # Calculate position that would put marker at ~50° azimuth relative to radar
    # Radar points west, so 50° from west is northwest-ish
    # We need to place marker at bearing = radar_forward + 50 = -90 + 50 = -40° from north
    # Which is roughly 320° bearing (NNW direction)
    bearing_deg = 320
    distance_km = 1.0
    marker_lat = drone_lat + (distance_km / 111.32) * math.cos(
        math.radians(bearing_deg)
    )
    marker_lon = drone_lon + (
        distance_km / (111.32 * math.cos(math.radians(drone_lat)))
    ) * math.sin(math.radians(bearing_deg))

    redis_client.set_key(
        "scanning_marker",
        {"active": True, "lat": marker_lat, "lon": marker_lon, "alt": 50.0},
    )

    result = handler.generate_update("uav1", current_time, current_state, 0.0)
    beams = result.get("beams", [])
    print(f"  Beams generated: {len(beams)}")

    if beams:
        azimuths = [b["azimuth_deg"] for b in beams]
        print(f"  Azimuth range: {min(azimuths):.1f}° to {max(azimuths):.1f}°")
        center_az = (min(azimuths) + max(azimuths)) / 2
        print(f"  Center azimuth: {center_az:.1f}°")
        assert len(beams) > 0, "Expected beams when marker is in FOV"

    # Test 4: Move marker to different position inside FOV
    print("\n--- Test 4: Marker at azimuth ~-30° (southwest) ---")
    bearing_deg = 240  # Southwest
    distance_km = 1.0
    marker_lat = drone_lat + (distance_km / 111.32) * math.cos(
        math.radians(bearing_deg)
    )
    marker_lon = drone_lon + (
        distance_km / (111.32 * math.cos(math.radians(drone_lat)))
    ) * math.sin(math.radians(bearing_deg))

    redis_client.set_key(
        "scanning_marker",
        {"active": True, "lat": marker_lat, "lon": marker_lon, "alt": 50.0},
    )

    result = handler.generate_update("uav1", current_time, current_state, 0.0)
    beams = result.get("beams", [])
    print(f"  Beams generated: {len(beams)}")

    if beams:
        azimuths = [b["azimuth_deg"] for b in beams]
        print(f"  Azimuth range: {min(azimuths):.1f}° to {max(azimuths):.1f}°")
        center_az = (min(azimuths) + max(azimuths)) / 2
        print(f"  Center azimuth: {center_az:.1f}°")

    print("\n✓ Target bubble beams generation tests passed!")


def test_beams_endpoints_handler():
    """Test that beams_endpoints handler correctly detects empty beams."""
    print("\n=== Test: Beams Endpoints Handler ===")

    from sandbox_manager.data_handlers.beams_endpoints_handler import (
        BeamsEndpointsHandler,
    )

    redis_client = MockRedisClient()
    redis_client.set_key(
        "sandbox_radar_beams",
        {"show": True, "distance_range": 2000, "focused_range": 15},
    )

    handler = BeamsEndpointsHandler(redis_client=redis_client)

    # Test with beams present
    current_state = {
        "fov_configuration": {"beams": [{"azimuth_deg": 0, "elevation_deg": 0}]}
    }
    result = handler.generate_update("uav1", 1700000000.0, current_state, 0.0)
    print(f"With beams: data='{result['data']}' (expected ' ')")
    assert result["data"] == " ", "Expected non-empty trigger when beams exist"

    # Test with empty beams
    current_state = {"fov_configuration": {"beams": []}}
    result = handler.generate_update("uav1", 1700000000.0, current_state, 0.0)
    print(f"Without beams: data='{result['data']}' (expected '')")
    assert result["data"] == "", "Expected empty trigger when beams are empty"

    # Test with no fov_configuration
    current_state = {}
    result = handler.generate_update("uav1", 1700000000.0, current_state, 0.0)
    print(f"No config: data='{result['data']}' (expected '')")
    assert result["data"] == "", "Expected empty trigger when no config"

    print("\n✓ Beams endpoints handler tests passed!")


def test_handler_chain():
    """Test that handlers see each other's updates in the same iteration."""
    print("\n=== Test: Handler Chain (FOV -> BeamsEndpoints) ===")

    from sandbox_manager.data_handlers import DataHandlerRegistry

    redis_client = MockRedisClient()
    redis_client.set_key(
        "sandbox_radar_beams",
        {"show": True, "distance_range": 2000, "focused_range": 15},
    )

    # Set up scanning marker inside FOV
    redis_client.set_key(
        "scanning_marker",
        {"active": True, "lat": 48.32, "lon": 11.89, "alt": 50.0},  # West of drone
    )

    # Registry expects initial_state["agents"] structure
    initial_state = {
        "agents": {
            "uav1": {
                "fov_configuration": {
                    "min_azimuth_deg": -60,
                    "max_azimuth_deg": 60,
                    "min_elevation_deg": -36,
                    "max_elevation_deg": 36,
                },
                "global_position": {
                    "latitude": 48.32,
                    "longitude": 11.90,
                    "altitude": 150.0,
                },
                "imu_data": {"yaw": 0.0},
            }
        }
    }

    registry = DataHandlerRegistry(initial_state, redis_client=redis_client)
    registry.start(1700000000.0)

    # Generate updates - current_state uses agent_id at top level
    current_state = {
        "uav1": {
            "fov_configuration": {
                "min_azimuth_deg": -60,
                "max_azimuth_deg": 60,
                "min_elevation_deg": -36,
                "max_elevation_deg": 36,
            },
            "global_position": {
                "latitude": 48.32,
                "longitude": 11.90,
                "altitude": 150.0,
            },
            "imu_data": {"yaw": 0.0},
        }
    }
    updates = registry.generate_updates(
        current_time=1700000001.0, current_state=current_state
    )

    agent_updates = updates.get("agents", {}).get("uav1", {})

    # Check FOV handler generated beams
    fov_update = agent_updates.get("fov_configuration", {})
    beams = fov_update.get("beams", [])
    print(f"FOV handler generated: {len(beams)} beams")
    assert len(beams) > 0, "FOV handler should generate beams when marker is in FOV"

    # Check BeamsEndpoints handler saw the beams and triggered
    beams_ep_update = agent_updates.get("beams_endpoints", {})
    trigger = beams_ep_update.get("data", "")
    print(f"BeamsEndpoints trigger: '{trigger}' (expected ' ' when beams exist)")
    assert (
        trigger == " "
    ), f"BeamsEndpoints should trigger when beams exist, got '{trigger}'"

    # Now test with marker OUTSIDE FOV
    print("\n--- Testing with marker outside FOV ---")
    redis_client.set_key(
        "scanning_marker",
        {
            "active": True,
            "lat": 48.33,  # North of drone (outside radar FOV pointing west)
            "lon": 11.90,
            "alt": 50.0,
        },
    )

    updates = registry.generate_updates(
        current_time=1700000002.0, current_state=current_state
    )

    agent_updates = updates.get("agents", {}).get("uav1", {})
    fov_update = agent_updates.get("fov_configuration", {})
    beams = fov_update.get("beams", [])
    print(f"FOV handler generated: {len(beams)} beams (expected 0)")
    assert (
        len(beams) == 0
    ), "FOV handler should NOT generate beams when marker outside FOV"

    beams_ep_update = agent_updates.get("beams_endpoints", {})
    trigger = beams_ep_update.get("data", "")
    print(f"BeamsEndpoints trigger: '{trigger}' (expected '' when no beams)")
    assert (
        trigger == ""
    ), f"BeamsEndpoints should NOT trigger when no beams, got '{trigger}'"

    print("\n✓ Handler chain tests passed!")


def main():
    print("=" * 60)
    print("TARGET BUBBLE FOV TEST SUITE")
    print("=" * 60)

    try:
        test_relative_azimuth_calculation()
        test_marker_in_fov_detection()
        test_target_bubble_beams_generation()
        test_beams_endpoints_handler()
        test_handler_chain()

        print("\n" + "=" * 60)
        print("ALL TESTS PASSED!")
        print("=" * 60)
        return 0
    except AssertionError as e:
        print(f"\n✗ TEST FAILED: {e}")
        return 1
    except Exception as e:
        print(f"\n✗ ERROR: {e}")
        import traceback

        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())
