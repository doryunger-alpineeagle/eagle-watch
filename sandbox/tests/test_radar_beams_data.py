"""
Verify Radar Beams data when Show is on: beams_endpoints and fov_configuration
match what gcs_be expects. Verify Hide produces no beams data.
Also verify detection coverage checks respect actual beam positions.
"""

import json
import math
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

sandbox_root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(sandbox_root))

from sandbox_manager.data_handlers.beams_endpoints_handler import (
    BeamsEndpointsHandler,
    SANDBOX_RADAR_BEAMS_KEY,
)
from sandbox_manager.data_handlers.fov_handler import FOVHandler, SCANNING_MARKER_KEY
from sandbox_manager.data_handlers.beam_generator import generate_beams


class MockRedis:
    def __init__(self, payload: dict, scanning_marker: dict = None):
        self._payload = payload
        self._scanning_marker = scanning_marker

    def get(self, key: str):
        if key == SANDBOX_RADAR_BEAMS_KEY:
            return json.dumps(self._payload).encode("utf-8")
        if key == SCANNING_MARKER_KEY and self._scanning_marker:
            return json.dumps(self._scanning_marker).encode("utf-8")
        return None


BEAM_KEYS = {
    "start_lat",
    "start_lon",
    "start_alt",
    "end_lat",
    "end_lon",
    "end_alt",
    "azimuth_deg",
    "elevation_deg",
    "timestamp",
}


@pytest.fixture
def current_state_with_position():
    return {
        "global_position": {
            "latitude": 48.306,
            "longitude": 11.907,
            "altitude": 100.0,
        },
        "imu_data": {"yaw": 45.0},
        "fov_configuration": {
            "min_azimuth_deg": -60,
            "max_azimuth_deg": 60,
            "min_elevation_deg": -36,
            "max_elevation_deg": 36,
        },
    }


def test_beams_endpoints_hide_returns_empty_data():
    redis_show_off = MockRedis(
        {"show": False, "focused_range": 15, "distance_range": 2000}
    )
    handler = BeamsEndpointsHandler(redis_client=redis_show_off)
    out = handler.generate_update("uav1", 1000.0, {}, 0.0)
    assert out["data"] == ""
    assert "timestamp" in out
    assert out["timestamp"] == 1000.0


def test_beams_endpoints_show_returns_non_empty_data_and_timestamp():
    redis_show_on = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000}
    )
    handler = BeamsEndpointsHandler(redis_client=redis_show_on)
    current_state = {
        "fov_configuration": {
            "beams": [{"azimuth_deg": 0, "elevation_deg": 0, "timestamp": 1000.0}]
        }
    }
    out = handler.generate_update("uav1", 1000.0, current_state, 0.0)
    assert out["data"] == " "
    assert "timestamp" in out
    assert out["timestamp"] == 1000.0
    assert out["timestamp"] > 0


def test_fov_configuration_show_produces_beams_with_required_keys(
    current_state_with_position,
):
    redis_show_on = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000}
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_show_on)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    assert "beams" in out
    beams = out["beams"]
    assert len(beams) == 650
    for i, b in enumerate(beams):
        for k in BEAM_KEYS:
            assert k in b, f"beam[{i}] missing key {k}"
        assert isinstance(b["azimuth_deg"], (int, float))
        assert isinstance(b["elevation_deg"], (int, float))
        assert isinstance(b["start_lat"], (int, float))
        assert isinstance(b["end_lat"], (int, float))


def test_fov_configuration_hide_produces_no_beams(current_state_with_position):
    redis_show_off = MockRedis(
        {"show": False, "focused_range": 15, "distance_range": 2000}
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
        "beams": [],
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_show_off)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    assert len(out.get("beams", [])) == 0


def test_beam_generator_output_shape_matches_gcs_be_structured_format():
    beams = generate_beams(
        lat_deg=48.306,
        lon_deg=11.907,
        alt_m=100.0,
        heading_deg=45.0,
        min_azimuth_deg=-60,
        max_azimuth_deg=60,
        min_elevation_deg=-36,
        max_elevation_deg=36,
        range_m=2000,
        timestamp=1000.0,
    )
    assert len(beams) == 13 * 25
    for b in beams:
        assert BEAM_KEYS.issubset(b.keys())
        assert -90 <= b["elevation_deg"] <= 90
        assert -180 <= b["azimuth_deg"] <= 180


def test_beam_generator_covers_full_fov_range():
    beams = generate_beams(
        lat_deg=48.306,
        lon_deg=11.907,
        alt_m=100.0,
        heading_deg=0.0,
        min_azimuth_deg=-60,
        max_azimuth_deg=60,
        min_elevation_deg=-36,
        max_elevation_deg=36,
        range_m=2000,
        timestamp=1000.0,
    )
    azimuths = [b["azimuth_deg"] for b in beams]
    elevations = [b["elevation_deg"] for b in beams]
    assert min(azimuths) == -60
    assert max(azimuths) == 60
    assert min(elevations) == -36
    assert max(elevations) == 36


def test_fov_handler_without_redis_client():
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=None)
    state = {
        "global_position": {"latitude": 48.306, "longitude": 11.907, "altitude": 100.0},
        "imu_data": {"yaw": 0.0},
        "fov_configuration": initial_fov,
    }
    out = handler.generate_update("uav1", 1000.0, state, 0.0)
    assert "beams" in out
    assert len(out["beams"]) == 0


def test_artificial_horizon_beam_generation():
    beams = generate_beams(
        lat_deg=48.306,
        lon_deg=11.907,
        alt_m=100.0,
        heading_deg=0.0,
        min_azimuth_deg=-60,
        max_azimuth_deg=60,
        min_elevation_deg=-36,
        max_elevation_deg=36,
        range_m=2000,
        timestamp=1000.0,
        artificial_horizon=True,
    )
    assert len(beams) > 0

    elevations = [b["elevation_deg"] for b in beams]
    assert min(elevations) >= -5.0
    assert max(elevations) <= 36.0

    orange_beams = [b for b in beams if b["elevation_deg"] < 9.0]
    red_beams = [b for b in beams if b["elevation_deg"] > 11.0]

    assert len(orange_beams) > 0
    assert len(red_beams) > 0

    for b in orange_beams:
        assert b["end_alt"] == 40.0

    for b in red_beams:
        assert b["end_alt"] != 40.0


def test_artificial_horizon_no_green_zone_beams():
    beams = generate_beams(
        lat_deg=48.306,
        lon_deg=11.907,
        alt_m=100.0,
        heading_deg=0.0,
        min_azimuth_deg=-60,
        max_azimuth_deg=60,
        min_elevation_deg=-36,
        max_elevation_deg=36,
        range_m=2000,
        timestamp=1000.0,
        artificial_horizon=True,
    )
    green_zone_beams = [b for b in beams if b["elevation_deg"] < -5.0]
    assert len(green_zone_beams) == 0


def test_target_bubble_mode_uses_focused_range(current_state_with_position):
    scanning_marker = {"active": True, "lat": 48.309, "lon": 11.902, "alt": 50.0}
    redis_target_bubble = MockRedis(
        {"show": True, "focused_range": 20, "distance_range": 2000},
        scanning_marker=scanning_marker,
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_target_bubble)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    assert "beams" in out
    beams = out["beams"]
    assert len(beams) > 0

    azimuths = [b["azimuth_deg"] for b in beams]
    az_span = max(azimuths) - min(azimuths)
    assert az_span <= 2 * 20, f"Azimuth span {az_span:.1f}° exceeds 2*focused_range"
    assert min(azimuths) >= -60.0
    assert max(azimuths) <= 60.0

    assert out["min_azimuth_deg"] == -60
    assert out["max_azimuth_deg"] == 60

    elevations = [b["elevation_deg"] for b in beams]
    assert min(elevations) >= -36.0
    assert max(elevations) <= 36.0


def test_target_bubble_mode_uses_uniform_grid(current_state_with_position):
    scanning_marker = {"active": True, "lat": 48.309, "lon": 11.902, "alt": 50.0}
    redis_target_bubble = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000},
        scanning_marker=scanning_marker,
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_target_bubble)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    beams = out["beams"]
    assert len(beams) > 0
    assert len(beams) <= 13 * 25

    azimuths = [b["azimuth_deg"] for b in beams]
    az_span = max(azimuths) - min(azimuths)
    assert az_span <= 2 * 15, f"Azimuth span {az_span:.1f}° exceeds 2*focused_range"

    elevations = [b["elevation_deg"] for b in beams]
    assert min(elevations) >= -36.0
    assert max(elevations) <= 36.0


def test_target_bubble_marker_within_fov_produces_beams(current_state_with_position):
    scanning_marker = {"active": True, "lat": 48.309, "lon": 11.902, "alt": 50.0}
    redis_target_bubble = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000},
        scanning_marker=scanning_marker,
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_target_bubble)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    beams = out["beams"]
    assert len(beams) > 0


def test_target_bubble_marker_outside_envelope_produces_no_beams(
    current_state_with_position,
):
    scanning_marker = {"active": True, "lat": 48.200, "lon": 11.907, "alt": 50.0}
    redis_target_bubble = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000},
        scanning_marker=scanning_marker,
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_target_bubble)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    beams = out["beams"]
    assert len(beams) == 0


def test_no_scanning_marker_uses_full_fov(current_state_with_position):
    redis_no_scanning = MockRedis(
        {"show": True, "focused_range": 15, "distance_range": 2000},
        scanning_marker=None,
    )
    initial_fov = {
        "min_azimuth_deg": -60,
        "max_azimuth_deg": 60,
        "min_elevation_deg": -36,
        "max_elevation_deg": 36,
    }
    handler = FOVHandler(initial_data=initial_fov, redis_client=redis_no_scanning)
    out = handler.generate_update("uav1", 1000.0, current_state_with_position, 0.0)
    beams = out["beams"]
    assert len(beams) == 650

    azimuths = [b["azimuth_deg"] for b in beams]
    assert min(azimuths) >= -60.0
    assert max(azimuths) <= 60.0


class MockRedisForCoverage:
    """Mock Redis that serves all keys needed by is_detection_in_radar_coverage."""

    def __init__(self, data: dict):
        self._data = data

    def get(self, key: str):
        val = self._data.get(key)
        if val is None:
            return None
        return json.dumps(val).encode("utf-8")


def _make_coverage_redis(
    show=True,
    agent_lat=48.306,
    agent_lon=11.907,
    agent_alt=100.0,
    heading=0.0,
    beams=None,
    envelope_min=-60,
    envelope_max=60,
):
    """Build a MockRedisForCoverage pre-loaded with consistent agent data."""
    data = {
        SANDBOX_RADAR_BEAMS_KEY: {"show": show},
        "uav1_global_position": {
            "latitude": agent_lat,
            "longitude": agent_lon,
            "altitude": agent_alt,
        },
        "uav1_imu_data": {"yaw": heading},
        "uav1_fov_configuration": {
            "min_azimuth_deg": envelope_min,
            "max_azimuth_deg": envelope_max,
            "beams": beams if beams is not None else [],
        },
    }
    return MockRedisForCoverage(data)


def _place_detection(
    agent_lat, agent_lon, heading, radar_offset, target_az_deg, distance_m=500
):
    """Place a detection at a specific relative azimuth to the radar."""
    radar_forward = heading + radar_offset
    bearing_deg = radar_forward + target_az_deg
    bearing_rad = math.radians(bearing_deg)
    d_lat = (distance_m / 111320.0) * math.cos(bearing_rad)
    d_lon = (distance_m / (111320.0 * math.cos(math.radians(agent_lat)))) * math.sin(
        bearing_rad
    )
    return agent_lat + d_lat, agent_lon + d_lon


RADAR_OFFSET = -90.0


def test_detection_no_beams_returns_false():
    """No beams in fov_configuration → detection is NOT in coverage."""
    mock_redis = _make_coverage_redis(show=True, beams=[])
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 0.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is False


def test_detection_radar_off_returns_false():
    """Radar show=False → detection is NOT in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(-60, 61, 5)
    ]
    mock_redis = _make_coverage_redis(show=False, beams=beams)
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 0.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is False


def test_detection_within_full_envelope_beams():
    """Detection within beam range (full envelope) → in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(-60, 61, 5)
    ]
    mock_redis = _make_coverage_redis(show=True, heading=0.0, beams=beams)
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 0.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is True


def test_detection_outside_full_envelope_beams():
    """Detection outside beam range (full envelope) → NOT in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(-60, 61, 5)
    ]
    mock_redis = _make_coverage_redis(show=True, heading=0.0, beams=beams)
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 80.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is False


def test_detection_inside_focused_range():
    """Focused beams at [10°, 40°] — detection at 25° → in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(10, 41, 2)
    ]
    mock_redis = _make_coverage_redis(show=True, heading=0.0, beams=beams)
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 25.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is True


def test_detection_outside_focused_range_but_inside_envelope():
    """Focused beams at [10°, 40°] — detection at -20° (inside envelope but outside beams) → NOT in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(10, 41, 2)
    ]
    mock_redis = _make_coverage_redis(show=True, heading=0.0, beams=beams)
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, -20.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 100.0) is False


def test_detection_altitude_out_of_tolerance():
    """Detection at correct azimuth but altitude too far off → NOT in coverage."""
    beams = [
        {"azimuth_deg": az, "elevation_deg": 0, "timestamp": 1}
        for az in range(-60, 61, 5)
    ]
    mock_redis = _make_coverage_redis(
        show=True, heading=0.0, agent_alt=100.0, beams=beams
    )
    with patch("gui_web.redis_helpers.get_redis_client", return_value=mock_redis):
        from gui_web.redis_helpers import is_detection_in_radar_coverage

        det_lat, det_lon = _place_detection(48.306, 11.907, 0.0, RADAR_OFFSET, 0.0)
        assert is_detection_in_radar_coverage("uav1", det_lat, det_lon, 300.0) is False
