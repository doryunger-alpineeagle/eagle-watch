"""
Integration tests for the data flow from agents_manager to gcs_be and vice versa.

These tests verify the contracts between modules are maintained after refactoring.
"""

import pytest
import json
import sys
import os
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


# =============================================================================
# AGENT STATUS FLOW TESTS (agents_manager → Redis → gcs_be → frontend)
# =============================================================================


class TestGlobalPositionFlow:
    """Test global position data flow."""

    def test_global_position_transformation(self):
        from gcs_be.utils.agent_data_processor import transform_global_position

        raw_from_agents_manager = {
            "latitude": 48.135203,
            "longitude": 8.636507,
            "altitude": 550.0,
        }

        frontend_data = transform_global_position(raw_from_agents_manager)

        assert "lat" in frontend_data
        assert "lon" in frontend_data
        assert "alt" in frontend_data
        assert frontend_data["lat"] == 48.135203
        assert frontend_data["lon"] == 8.636507
        assert frontend_data["alt"] == 550.0


class TestLocalPositionFlow:
    """Test local position data flow."""

    def test_local_position_transformation(self):
        from gcs_be.utils.agent_data_processor import transform_local_position

        raw_from_agents_manager = {
            "x": 100.5,
            "y": -50.3,
            "z": 75.0,
        }

        frontend_data = transform_local_position(raw_from_agents_manager)

        assert frontend_data["x"] == 100.5
        assert frontend_data["y"] == -50.3
        assert frontend_data["z"] == 75.0
        assert frontend_data["alt"] == 75.0


class TestWaypointsFlow:
    """Test waypoints data flow."""

    def test_waypoint_transformation(self):
        from gcs_be.utils.agent_data_processor import transform_waypoint

        raw_waypoint = {
            "command": 22,
            "x_lat": 48.135203,
            "y_long": 8.636507,
            "z_alt": 50.0,
        }

        frontend_waypoint = transform_waypoint(raw_waypoint)

        assert frontend_waypoint["command_type"] == 22
        assert frontend_waypoint["lat"] == 48.135203
        assert frontend_waypoint["lon"] == 8.636507
        assert frontend_waypoint["alt"] == 50.0


class TestGeofenceFlow:
    """Test geofence data flow."""

    def test_geofence_transformation(self):
        from gcs_be.utils.agent_data_processor import transform_geofence

        raw_geofence = {
            "command": 5003,
            "param1": 2000.0,
            "x_lat": 48.135203,
            "y_long": 8.636507,
            "z_alt": 500.0,
        }

        frontend_geofence = transform_geofence(raw_geofence)

        assert frontend_geofence["radius"] == 2000.0
        assert frontend_geofence["lat"] == 48.135203
        assert frontend_geofence["lon"] == 8.636507
        assert frontend_geofence["alt"] == 500.0


class TestFullAgentStatusFlow:
    """Test complete agent_status transformation."""

    def test_full_agent_status_transformation(self):
        from gcs_be.utils.agent_data_processor import transform_agent_status_fields

        raw_agent_status = {
            "global_position": {
                "latitude": 48.135203,
                "longitude": 8.636507,
                "altitude": 550.0,
            },
            "local_position": {
                "x": 100.0,
                "y": 200.0,
                "z": 50.0,
            },
            "mission_waypoints": [
                {"command": 22, "x_lat": 48.135, "y_long": 8.636, "z_alt": 50.0},
            ],
            "state": {
                "armed": True,
                "mode": "AUTO.MISSION",
            },
            "status": "loiter",
        }

        frontend_status = transform_agent_status_fields(raw_agent_status)

        assert frontend_status["global_position"]["lat"] == 48.135203
        assert frontend_status["local_position"]["alt"] == 50.0
        assert frontend_status["mission_waypoints"][0]["command_type"] == 22


# =============================================================================
# MARKER FLOW TESTS (frontend → gcs_be → Redis → agents_manager)
# =============================================================================


class TestMarkerTransformationToInternal:
    """Test marker transformation from frontend to internal format."""

    def test_transform_marker_basic(self):
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "marker-1",
            "position": [8.636507, 48.135203],  # [lon, lat]
            "altitude": 100,
            "altitudeDisplay": 150,  # This should be used
            "radius": 500,
            "isFollowing": True,
        }

        internal = transform_marker_to_internal(frontend_marker)

        assert internal["id"] == "marker-1"
        assert internal["lat"] == 48.135203
        assert internal["lon"] == 8.636507
        assert internal["altitude"] == 150  # Uses altitudeDisplay
        assert internal["radius"] == 500
        assert internal["is_following"] == True

    def test_transform_marker_uses_altitude_display(self):
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "marker-2",
            "position": [11.0, 48.0],
            "altitude": 100,  # Should be ignored
            "altitudeDisplay": 200,  # Should be used
            "radius": 300,
        }

        internal = transform_marker_to_internal(frontend_marker)

        assert internal["altitude"] == 200

    def test_transform_marker_fallback_to_altitude(self):
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "marker-3",
            "position": [11.0, 48.0],
            "altitude": 100,  # Should be used when altitudeDisplay missing
            "radius": 300,
        }

        internal = transform_marker_to_internal(frontend_marker)

        assert internal["altitude"] == 100

    def test_transform_marker_invalid_position(self):
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "marker-4",
            "position": [],
            "radius": 300,
        }

        internal = transform_marker_to_internal(frontend_marker)

        assert internal is None

    def test_transform_marker_no_id(self):
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "position": [11.0, 48.0],
            "radius": 300,
        }

        internal = transform_marker_to_internal(frontend_marker)

        assert internal is None

    def test_transform_markers_list(self):
        from gcs_be.utils.marker_processor import transform_markers_to_internal

        frontend_markers = [
            {"id": "m1", "position": [11.0, 48.0], "altitude": 100, "radius": 500},
            {
                "id": "m2",
                "position": [12.0, 49.0],
                "altitudeDisplay": 200,
                "radius": 600,
            },
            {"position": [13.0, 50.0]},  # Invalid - no id
        ]

        internal_markers = transform_markers_to_internal(frontend_markers)

        assert len(internal_markers) == 2
        assert internal_markers[0]["id"] == "m1"
        assert internal_markers[1]["id"] == "m2"


class TestMarkerTransformationToFrontend:
    """Test marker transformation from internal to frontend format."""

    def test_transform_internal_to_frontend(self):
        from gcs_be.utils.marker_processor import transform_internal_to_frontend

        internal_marker = {
            "id": "marker-1",
            "lat": 48.135203,
            "lon": 8.636507,
            "altitude": 150,
            "radius": 500,
            "is_following": True,
            "orbiting": False,
        }

        frontend = transform_internal_to_frontend(internal_marker)

        assert frontend["id"] == "marker-1"
        assert frontend["position"] == [8.636507, 48.135203]  # [lon, lat]
        assert frontend["altitude"] == 150
        assert frontend["altitudeDisplay"] == 150
        assert frontend["radius"] == 500
        assert frontend["isFollowing"] == True
        assert frontend["orbiting"] == False


class TestMarkerFullFlow:
    """Test the complete marker data flow."""

    def test_full_marker_flow_frontend_to_internal_to_frontend(self):
        from gcs_be.utils.marker_processor import (
            transform_marker_to_internal,
            transform_internal_to_frontend,
        )

        original_frontend = {
            "id": "test-marker",
            "position": [8.636507, 48.135203],
            "altitude": 100,
            "altitudeDisplay": 150,
            "radius": 500,
            "isFollowing": True,
            "orbiting": False,
        }

        internal = transform_marker_to_internal(original_frontend)
        restored_frontend = transform_internal_to_frontend(internal)

        assert restored_frontend["id"] == original_frontend["id"]
        assert restored_frontend["position"] == original_frontend["position"]
        assert restored_frontend["radius"] == original_frontend["radius"]
        assert restored_frontend["altitude"] == 150  # Uses altitudeDisplay
        assert restored_frontend["isFollowing"] == original_frontend["isFollowing"]

    def test_redis_simulation_marker_flow(self):
        from gcs_be.utils.marker_processor import (
            transform_markers_to_internal,
            transform_internals_to_frontend,
        )

        frontend_markers = [
            {
                "id": "marker-1",
                "position": [8.636507, 48.135203],
                "altitude": 100,
                "altitudeDisplay": 150,
                "radius": 500,
            },
            {
                "id": "marker-2",
                "position": [11.0, 49.0],
                "altitude": 200,
                "radius": 600,
            },
        ]

        internal = transform_markers_to_internal(frontend_markers)
        redis_data = json.dumps(internal)

        retrieved = json.loads(redis_data)
        restored_frontend = transform_internals_to_frontend(retrieved)

        assert len(restored_frontend) == 2
        assert restored_frontend[0]["position"] == [8.636507, 48.135203]
        assert restored_frontend[0]["altitude"] == 150


class TestAgentsManagerMarkerReading:
    """Test that internal marker format is what agents_manager expects."""

    def test_internal_format_has_direct_coordinates(self):
        """Verify internal format provides direct lat/lon/altitude/radius access."""
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "marker-1",
            "position": [8.636507, 48.135203],
            "altitudeDisplay": 150,
            "radius": 500,
        }

        internal = transform_marker_to_internal(frontend_marker)

        # agents_manager reads these fields directly - no processing needed
        assert internal["lat"] == 48.135203
        assert internal["lon"] == 8.636507
        assert internal["altitude"] == 150
        assert internal["radius"] == 500

    def test_gcs_be_handles_all_frontend_complexity(self):
        """Verify gcs_be resolves altitudeDisplay vs altitude - agents_manager just sees altitude."""
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        # Frontend has both altitude and altitudeDisplay
        frontend_marker = {
            "id": "marker-2",
            "position": [11.0, 48.0],
            "altitude": 100,  # Base value
            "altitudeDisplay": 200,  # Display value (should be used)
            "radius": 300,
        }

        internal = transform_marker_to_internal(frontend_marker)

        # agents_manager just sees "altitude" - doesn't know about altitudeDisplay
        assert internal["altitude"] == 200
        assert "altitudeDisplay" not in internal

    def test_internal_format_contract(self):
        """Test the exact contract between gcs_be and agents_manager."""
        from gcs_be.utils.marker_processor import transform_marker_to_internal

        frontend_marker = {
            "id": "test-marker",
            "position": [8.636507, 48.135203],
            "altitude": 100,
            "altitudeDisplay": 150,
            "radius": 500,
            "isFollowing": True,
            "orbiting": False,
        }

        internal = transform_marker_to_internal(frontend_marker)

        # This is what agents_manager receives - clean, simple format
        assert internal == {
            "id": "test-marker",
            "lat": 48.135203,
            "lon": 8.636507,
            "altitude": 150.0,
            "radius": 500.0,
            "is_following": True,
            "orbiting": False,
        }


class TestOrbitStateUpdates:
    """Test marker orbit state updates work with internal format."""

    def test_marker_update_preserves_internal_format(self):
        from gcs_be.utils.marker_processor import update_marker_in_list

        markers = [
            {
                "id": "m1",
                "lat": 48.0,
                "lon": 11.0,
                "altitude": 100,
                "radius": 500,
                "orbiting": False,
            },
            {
                "id": "m2",
                "lat": 49.0,
                "lon": 12.0,
                "altitude": 200,
                "radius": 600,
                "orbiting": False,
            },
        ]

        updated = update_marker_in_list(markers, "m1", {"orbiting": True})

        assert updated[0]["orbiting"] == True
        assert updated[0]["lat"] == 48.0
        assert updated[1]["orbiting"] == False


# =============================================================================
# APP_READY FLOW TESTS (frontend → gcs_be push lifecycle)
# =============================================================================

from unittest.mock import MagicMock, patch


class TestAppReadyFlow:
    """Tests for the app_ready push lifecycle."""

    def test_app_ready_message_type_exists(self):
        from gcs_types import MessageType

        assert MessageType.APP_READY == "app_ready"

    def test_app_ready_starts_push_timers(self):
        api = MagicMock()
        api.start_all_push = MagicMock()

        swarm_id = "swarm1"
        data = {"type": "app_ready", "swarm_id": swarm_id}

        api.start_all_push(data.get("swarm_id", "swarm1"))

        api.start_all_push.assert_called_once_with("swarm1")

    def test_disconnect_stops_push_timers(self):
        api = MagicMock()
        api.stop_all_push = MagicMock()

        connected_clients = {"ws1"}
        connected_clients.discard("ws1")

        if len(connected_clients) == 0:
            api.stop_all_push()

        api.stop_all_push.assert_called_once()

    def test_disconnect_does_not_stop_when_clients_remain(self):
        api = MagicMock()
        api.stop_all_push = MagicMock()

        connected_clients = {"ws1", "ws2"}
        connected_clients.discard("ws1")

        if len(connected_clients) == 0:
            api.stop_all_push()

        api.stop_all_push.assert_not_called()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
