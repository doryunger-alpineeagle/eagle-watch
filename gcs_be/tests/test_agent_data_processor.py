"""
Sanity tests for agent_data_processor modules.

These tests verify that the refactored modules work correctly after being split
from the original agent_data_processor.py file.
"""

import pytest
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


class TestFieldTransformers:
    """Tests for field_transformers module."""

    def test_transform_global_position(self):
        from gcs_be.utils.agent_data_processor import transform_global_position

        raw = {"latitude": 48.123, "longitude": 11.456, "altitude": 500.0}
        result = transform_global_position(raw)

        assert result["lat"] == 48.123
        assert result["lon"] == 11.456
        assert result["alt"] == 500.0

    def test_transform_global_position_empty(self):
        from gcs_be.utils.agent_data_processor import transform_global_position

        result = transform_global_position({})
        assert result == {}

        result = transform_global_position(None)
        assert result == {}

    def test_transform_global_position_preserves_hgl(self):
        from gcs_be.utils.agent_data_processor import transform_global_position

        raw = {"latitude": 48.123, "longitude": 11.456, "altitude": 500.0, "hgl": 50.0}
        result = transform_global_position(raw)

        assert result["hgl"] == 50.0

    def test_transform_local_position(self):
        from gcs_be.utils.agent_data_processor import transform_local_position

        raw = {"x": 100.0, "y": 200.0, "z": 50.0}
        result = transform_local_position(raw)

        assert result["x"] == 100.0
        assert result["y"] == 200.0
        assert result["z"] == 50.0
        assert result["alt"] == 50.0

    def test_transform_waypoint(self):
        from gcs_be.utils.agent_data_processor import transform_waypoint

        raw = {"command": 16, "x_lat": 48.123, "y_long": 11.456, "z_alt": 100.0}
        result = transform_waypoint(raw)

        assert result["command_type"] == 16
        assert result["lat"] == 48.123
        assert result["lon"] == 11.456
        assert result["alt"] == 100.0

    def test_transform_waypoints(self):
        from gcs_be.utils.agent_data_processor import transform_waypoints

        raw = [
            {"command": 22, "x_lat": 48.1, "y_long": 11.4, "z_alt": 50.0},
            {"command": 16, "x_lat": 48.2, "y_long": 11.5, "z_alt": 100.0},
        ]
        result = transform_waypoints(raw)

        assert len(result) == 2
        assert result[0]["command_type"] == 22
        assert result[1]["command_type"] == 16

    def test_transform_geofence(self):
        from gcs_be.utils.agent_data_processor import transform_geofence

        raw = {"param1": 2000.0, "x_lat": 48.123, "y_long": 11.456, "z_alt": 500.0}
        result = transform_geofence(raw)

        assert result["radius"] == 2000.0
        assert result["lat"] == 48.123
        assert result["lon"] == 11.456
        assert result["alt"] == 500.0

    def test_transform_agent_status_fields(self):
        from gcs_be.utils.agent_data_processor import transform_agent_status_fields

        raw = {
            "global_position": {
                "latitude": 48.123,
                "longitude": 11.456,
                "altitude": 500.0,
            },
            "local_position": {"x": 100.0, "y": 200.0, "z": 50.0},
            "state": {"armed": True, "mode": "AUTO.MISSION"},
        }
        result = transform_agent_status_fields(raw)

        assert result["global_position"]["lat"] == 48.123
        assert result["local_position"]["alt"] == 50.0
        assert result["state"]["armed"] == True


class TestSensorHealth:
    """Tests for sensor_health module."""

    def test_determine_gps_health_green(self):
        from gcs_be.utils.agent_data_processor import determine_gps_health

        gps_data = {
            "fix_type": 3,
            "satellites_visible": 12,
            "eph_cm": 100,
            "h_acc_mm": 500,
        }
        result = determine_gps_health(gps_data)

        assert result["status"] == "green"

    def test_determine_gps_health_red_no_fix(self):
        from gcs_be.utils.agent_data_processor import determine_gps_health

        gps_data = {
            "fix_type": 1,
            "satellites_visible": 5,
            "eph_cm": 200,
            "h_acc_mm": 1500,
        }
        result = determine_gps_health(gps_data)

        assert result["status"] == "red"

    def test_determine_gps_health_yellow(self):
        from gcs_be.utils.agent_data_processor import determine_gps_health

        gps_data = {
            "fix_type": 3,
            "satellites_visible": 7,
            "eph_cm": 160,
            "h_acc_mm": 800,
        }
        result = determine_gps_health(gps_data)

        assert result["status"] == "yellow"

    def test_determine_gps_health_none(self):
        from gcs_be.utils.agent_data_processor import determine_gps_health

        result = determine_gps_health(None)

        assert result["status"] == "red"
        assert result["status_text"] == "No GPS Data"

    def test_check_visnav_staleness_fresh(self):
        import time
        from gcs_be.utils.agent_data_processor import check_visnav_staleness

        visnav_data = {"status": "active", "timestamp": time.time()}
        result = check_visnav_staleness(visnav_data)

        assert result["status"] == "active"

    def test_check_visnav_staleness_stale(self):
        import time
        from gcs_be.utils.agent_data_processor import check_visnav_staleness

        visnav_data = {"status": "active", "timestamp": time.time() - 5.0}
        result = check_visnav_staleness(visnav_data, stale_timeout=2.0)

        assert result["status"] == "stale"

    def test_check_detection_staleness_fresh(self):
        import time
        from gcs_be.utils.agent_data_processor import check_detection_staleness

        detection = {
            "track_id": "123",
            "latitude": 48.0,
            "longitude": 11.0,
            "last_update": time.time_ns(),
        }
        result = check_detection_staleness(detection)

        assert result["potentially_stale"] is False

    def test_check_detection_staleness_stale(self):
        import time
        from gcs_be.utils.agent_data_processor import check_detection_staleness

        # Detection is 500ms old (> 300ms threshold)
        detection = {
            "track_id": "123",
            "latitude": 48.0,
            "longitude": 11.0,
            "last_update": time.time_ns() - 500_000_000,
        }
        result = check_detection_staleness(detection)

        assert result["potentially_stale"] is True

    def test_check_detections_staleness_batch(self):
        import time
        from gcs_be.utils.agent_data_processor import check_detections_staleness

        current_time = time.time_ns()
        detections = {
            "fresh": {
                "track_id": "fresh",
                "latitude": 48.0,
                "longitude": 11.0,
                "last_update": current_time,
            },
            "stale": {
                "track_id": "stale",
                "latitude": 49.0,
                "longitude": 12.0,
                "last_update": current_time - 500_000_000,
            },
        }
        result = check_detections_staleness(detections)

        assert result["fresh"]["potentially_stale"] is False
        assert result["stale"]["potentially_stale"] is True


class TestAltitudeUtils:
    """Tests for altitude_utils module."""

    def test_calculate_hgl(self):
        from gcs_be.utils.agent_data_processor import calculate_hgl

        result = calculate_hgl(altitude=550.0, home_altitude=500.0)
        assert result == 50.0

    def test_calculate_hgl_negative_clamped(self):
        from gcs_be.utils.agent_data_processor import calculate_hgl

        result = calculate_hgl(altitude=490.0, home_altitude=500.0)
        assert result == 0

    def test_calculate_hgl_none(self):
        from gcs_be.utils.agent_data_processor import calculate_hgl

        result = calculate_hgl(altitude=None, home_altitude=500.0)
        assert result is None

    def test_get_local_altitude_transformed(self):
        from gcs_be.utils.agent_data_processor import get_local_altitude

        result = get_local_altitude({"alt": 50.0, "z": 60.0})
        assert result == 50.0

    def test_get_local_altitude_raw(self):
        from gcs_be.utils.agent_data_processor import get_local_altitude

        result = get_local_altitude({"z": 60.0})
        assert result == 60.0

    def test_get_waypoint_altitude(self):
        from gcs_be.utils.agent_data_processor import get_waypoint_altitude

        assert get_waypoint_altitude({"alt": 100.0}) == 100.0
        assert get_waypoint_altitude({"z_alt": 200.0}) == 200.0

    def test_get_waypoint_command(self):
        from gcs_be.utils.agent_data_processor import get_waypoint_command

        assert get_waypoint_command({"command_type": 16}) == 16
        assert get_waypoint_command({"command": 22}) == 22


class TestOrbitGeofence:
    """Tests for orbit_geofence module."""

    def test_process_orbit_data(self):
        from gcs_be.utils.agent_data_processor import process_orbit_data

        raw_orbit = {"x": 481230000, "y": 114560000, "z": 550, "radius": 500}
        home_position = {"altitude": 500}

        result = process_orbit_data(raw_orbit, home_position)

        assert result is not None
        assert result["lat"] == pytest.approx(48.123, rel=1e-3)
        assert result["lon"] == pytest.approx(11.456, rel=1e-3)
        assert result["alt"] == 550
        assert result["radius"] == 500

    def test_process_orbit_data_none(self):
        from gcs_be.utils.agent_data_processor import process_orbit_data

        result = process_orbit_data(None, {"altitude": 500})
        assert result is None

    def test_process_geofence_data(self):
        from gcs_be.utils.agent_data_processor import process_geofence_data

        raw_geofence = {"x_lat": 48.123, "y_long": 11.456, "z_alt": 550, "param1": 2000}
        home_position = {"altitude": 500}

        result = process_geofence_data(raw_geofence, home_position)

        assert result is not None
        assert result["lat"] == 48.123
        assert result["lon"] == 11.456
        assert result["alt"] == 50
        assert result["radius"] == 2000

    def test_determine_if_orbit(self):
        from gcs_be.utils.agent_data_processor import determine_if_orbit

        assert determine_if_orbit({"orbit_status": "active"}) == True
        assert determine_if_orbit({"orbit_status": None}) == False
        assert determine_if_orbit({}) == False


class TestStatusProcessor:
    """Tests for status_processor module."""

    def test_determine_agent_status_idle(self):
        from gcs_be.utils.agent_data_processor import determine_agent_status

        agent_status = {"status": None}
        result = determine_agent_status(agent_status)

        assert result == "idle"

    def test_process_agent_status_transforms_fields(self):
        from gcs_be.utils.agent_data_processor import process_agent_status

        raw = {
            "global_position": {
                "latitude": 48.123,
                "longitude": 11.456,
                "altitude": 500.0,
            },
            "local_position": {"x": 100.0, "y": 200.0, "z": 50.0},
            "state": {"armed": False, "mode": "POSCTL"},
        }
        result = process_agent_status(raw)

        assert result["global_position"]["lat"] == 48.123
        assert result["local_position"]["alt"] == 50.0


class TestDetectionExtrapolation:
    """Tests for detection_extrapolation module."""

    def test_calculate_extrapolated_position(self):
        from gcs_be.utils.agent_data_processor import calculate_extrapolated_position

        new_lat, new_lon = calculate_extrapolated_position(
            current_lat=48.0,
            current_lon=11.0,
            velocity=100.0,
            heading=0.0,
            time_delta_ns=1_000_000_000,
        )

        assert new_lat > 48.0
        assert abs(new_lon - 11.0) < 0.001

    def test_calculate_extrapolated_position_no_movement(self):
        from gcs_be.utils.agent_data_processor import calculate_extrapolated_position

        new_lat, new_lon = calculate_extrapolated_position(
            current_lat=48.0,
            current_lon=11.0,
            velocity=0.0,
            heading=0.0,
            time_delta_ns=1_000_000_000,
        )

        assert new_lat == 48.0
        assert new_lon == 11.0


class TestModuleExports:
    """Test that all expected functions are exported from the package."""

    def test_all_exports_available(self):
        from gcs_be.utils.agent_data_processor import (
            transform_global_position,
            transform_local_position,
            transform_waypoint,
            transform_waypoints,
            transform_geofence,
            transform_agent_status_fields,
            determine_gps_health,
            check_visnav_staleness,
            check_detection_staleness,
            check_detections_staleness,
            calculate_hgl,
            get_local_altitude,
            get_waypoint_altitude,
            get_waypoint_command,
            process_orbit_data,
            process_geofence_data,
            determine_if_orbit,
            determine_agent_status,
            process_agent_status,
            calculate_extrapolated_position,
            process_detection_extrapolation,
            process_detections_for_agent,
            STATUS_IDLE,
            STATUS_TAKEOFF,
            STATUS_LOITER,
            STATUS_ORBIT,
            STATUS_LANDING,
            STATUS_LANDED,
            STATUS_ABORTED,
            VISNAV_STALE_TIMEOUT_SECONDS,
            DETECTION_STALE_THRESHOLD_MS,
        )

        assert callable(transform_global_position)
        assert callable(determine_gps_health)
        assert callable(check_detection_staleness)
        assert callable(check_detections_staleness)
        assert callable(calculate_hgl)
        assert callable(process_agent_status)
        assert STATUS_IDLE == "idle"
        assert VISNAV_STALE_TIMEOUT_SECONDS == 2.0
        assert DETECTION_STALE_THRESHOLD_MS == 300


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
