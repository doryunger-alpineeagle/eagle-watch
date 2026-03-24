"""Tests for sandbox_node logic functions and detection shape generation.

These tests exercise the pure-Python logic (target action handling,
status building, detection filtering, shape generation) without
requiring ROS2 or Redis.
A simple dict-backed Redis mock is used instead of a real connection.
"""

import json
import math
import sys
from pathlib import Path
from typing import Any, Optional
from unittest.mock import MagicMock

import pytest

sandbox_path = Path(__file__).parent.parent
gcs_shared_utils_path = Path(__file__).parent.parent.parent / "gcs_shared_utils"
sys.path.insert(0, str(sandbox_path))
sys.path.insert(0, str(sandbox_path / "sandbox_node"))
sys.path.insert(0, str(gcs_shared_utils_path))
sys.path.insert(0, str(sandbox_path / "gui_web"))

from icn_logic import (
    build_status_data,
    get_confirmed_detections,
    get_online_agent_ids,
    handle_target_action,
    is_simulation_running,
    poll_command_queue,
)


class FakeRedis:
    """Minimal dict-backed Redis mock for unit testing."""

    def __init__(self):
        self._store: dict[str, str] = {}

    def get(self, key: str) -> Optional[str]:
        return self._store.get(key)

    def set(self, key: str, value: str) -> None:
        self._store[key] = value

    def delete(self, *keys: str) -> None:
        for key in keys:
            self._store.pop(key, None)

    def ping(self) -> bool:
        return True


class TestIsSimulationRunning:
    """Tests for simulation state checking."""

    def test_returns_true_when_started(self):
        r = FakeRedis()
        r.set("sandbox:simulation_command", "start")
        assert is_simulation_running(r) is True

    def test_returns_true_when_restarted(self):
        r = FakeRedis()
        r.set("sandbox:simulation_command", "restart")
        assert is_simulation_running(r) is True

    def test_returns_false_when_stopped(self):
        r = FakeRedis()
        r.set("sandbox:simulation_command", "stop")
        assert is_simulation_running(r) is False

    def test_returns_false_when_no_key(self):
        r = FakeRedis()
        assert is_simulation_running(r) is False


class TestGetOnlineAgentIds:
    """Tests for active agent ID retrieval."""

    def test_returns_active_agents(self):
        r = FakeRedis()
        r.set("active_agents", json.dumps(["uav1", "uav2"]))
        assert get_online_agent_ids(r) == ["uav1", "uav2"]

    def test_returns_empty_when_no_key(self):
        r = FakeRedis()
        assert get_online_agent_ids(r) == []

    def test_returns_empty_when_empty_list(self):
        r = FakeRedis()
        r.set("active_agents", json.dumps([]))
        assert get_online_agent_ids(r) == []

    def test_agent_removed_when_offline(self):
        r = FakeRedis()
        r.set("active_agents", json.dumps(["uav2"]))
        result = get_online_agent_ids(r)
        assert "uav1" not in result
        assert "uav2" in result


class TestHandleTargetAction:
    """Tests for confirm/clear target action handling."""

    def test_confirm_target_adds_to_confirmed_targets(self):
        r = FakeRedis()
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "sentinel"},
            is_enabled=True,
        )
        result = json.loads(r.get("uav1_confirmed_targets"))
        assert "42" in result

    def test_clear_target_removes_from_confirmed_targets(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42", "99"]))
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "sentinel"},
            is_enabled=False,
        )
        result = json.loads(r.get("uav1_confirmed_targets"))
        assert "42" not in result
        assert "99" in result

    def test_confirm_target_idempotent(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42"]))
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "sentinel"},
            is_enabled=True,
        )
        result = json.loads(r.get("uav1_confirmed_targets"))
        assert result.count("42") == 1

    def test_clear_nonexistent_target_is_noop(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["99"]))
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "sentinel"},
            is_enabled=False,
        )
        result = json.loads(r.get("uav1_confirmed_targets"))
        assert result == ["99"]

    def test_follow_action_is_ignored(self):
        r = FakeRedis()
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "sentinel", "action_type": "follow"},
            is_enabled=True,
        )
        assert r.get("uav1_confirmed_targets") is None

    def test_non_sentinel_source_is_ignored(self):
        r = FakeRedis()
        handle_target_action(
            r,
            "uav1",
            {"target_id": "42", "source": "external"},
            is_enabled=True,
        )
        assert r.get("uav1_confirmed_targets") is None

    def test_missing_target_id_is_ignored(self):
        r = FakeRedis()
        handle_target_action(r, "uav1", {"source": "sentinel"}, is_enabled=True)
        assert r.get("uav1_confirmed_targets") is None

    def test_confirm_initializes_empty_list(self):
        r = FakeRedis()
        handle_target_action(
            r,
            "uav1",
            {"target_id": "1", "source": "sentinel"},
            is_enabled=True,
        )
        result = json.loads(r.get("uav1_confirmed_targets"))
        assert result == ["1"]


class TestBuildStatusData:
    """Tests for status message building."""

    def test_build_status_from_redis_position(self):
        r = FakeRedis()
        r.set(
            "uav1_global_position",
            json.dumps({"latitude": 48.3225, "longitude": 11.94861, "altitude": 462.0}),
        )
        result = build_status_data(r, "uav1", 1)
        assert result is not None
        assert result["x"] == 48.3225
        assert result["y"] == 11.94861
        assert result["z"] == 462.0
        assert result["report_id"] == "1"
        assert result["source_adapter"] == "ae"

    def test_status_skipped_when_no_position(self):
        r = FakeRedis()
        result = build_status_data(r, "uav1", 1)
        assert result is None

    def test_status_skipped_when_position_is_zero(self):
        r = FakeRedis()
        r.set(
            "uav1_global_position",
            json.dumps({"latitude": 0.0, "longitude": 0.0, "altitude": 0.0}),
        )
        result = build_status_data(r, "uav1", 1)
        assert result is None


class TestGetConfirmedDetections:
    """Tests for detection filtering logic."""

    def _write_detections(self, r: FakeRedis, agent_id: str, detections: dict):
        r.set(
            f"{agent_id}_detections",
            json.dumps({agent_id: detections}),
        )

    def test_confirmed_detection_is_returned(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42"]))
        self._write_detections(
            r,
            "uav1",
            {
                "42": {
                    "track_id": "42",
                    "latitude": 48.3,
                    "longitude": 11.9,
                    "altitude": 100.0,
                }
            },
        )
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 1
        assert result[0]["track_id"] == "42"

    def test_unconfirmed_detection_is_not_returned(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps([]))
        self._write_detections(
            r,
            "uav1",
            {
                "42": {
                    "track_id": "42",
                    "latitude": 48.3,
                    "longitude": 11.9,
                    "altitude": 100.0,
                }
            },
        )
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 0

    def test_confirmed_target_without_detection_is_skipped(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["999"]))
        self._write_detections(
            r,
            "uav1",
            {
                "42": {
                    "track_id": "42",
                    "latitude": 48.3,
                    "longitude": 11.9,
                    "altitude": 100.0,
                }
            },
        )
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 0

    def test_multiple_detections_only_confirmed_returned(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42"]))
        self._write_detections(
            r,
            "uav1",
            {
                "42": {
                    "track_id": "42",
                    "latitude": 48.3,
                    "longitude": 11.9,
                    "altitude": 100.0,
                },
                "99": {
                    "track_id": "99",
                    "latitude": 48.4,
                    "longitude": 12.0,
                    "altitude": 200.0,
                },
            },
        )
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 1
        assert result[0]["track_id"] == "42"

    def test_no_confirmed_targets_key_returns_empty(self):
        r = FakeRedis()
        self._write_detections(
            r,
            "uav1",
            {
                "42": {
                    "track_id": "42",
                    "latitude": 48.3,
                    "longitude": 11.9,
                    "altitude": 100.0,
                }
            },
        )
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 0

    def test_no_detections_key_returns_empty(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42"]))
        result = get_confirmed_detections(r, "uav1")
        assert len(result) == 0


class TestPollCommandQueue:
    """Tests for command queue polling."""

    def test_unrelated_message_types_are_ignored(self):
        r = FakeRedis()
        original_pull = None

        import message_queue.tasks as tasks_module

        original_pull = tasks_module.pull

        def mock_pull(recipient):
            if recipient == "uav1":
                return {
                    "type": "agent_command",
                    "content": {"command_type": "arm", "payload": {"arm": True}},
                }
            return None

        tasks_module.pull = mock_pull
        try:
            poll_command_queue(r, ["uav1"])
            assert r.get("uav1_confirmed_targets") is None
        finally:
            tasks_module.pull = original_pull

    def test_empty_queue_returns_none(self):
        r = FakeRedis()
        import message_queue.tasks as tasks_module

        original_pull = tasks_module.pull

        tasks_module.pull = lambda recipient: None
        try:
            poll_command_queue(r, ["uav1"])
            assert r.get("uav1_confirmed_targets") is None
        finally:
            tasks_module.pull = original_pull

    def test_target_action_enabled_dispatches_correctly(self):
        r = FakeRedis()
        import message_queue.tasks as tasks_module

        original_pull = tasks_module.pull

        call_count = 0

        def mock_pull(recipient):
            nonlocal call_count
            if recipient == "uav1" and call_count == 0:
                call_count += 1
                return {
                    "type": "target_action_enabled",
                    "content": {
                        "target_id": "42",
                        "source": "sentinel",
                    },
                }
            return None

        tasks_module.pull = mock_pull
        try:
            poll_command_queue(r, ["uav1"])
            result = json.loads(r.get("uav1_confirmed_targets"))
            assert "42" in result
        finally:
            tasks_module.pull = original_pull

    def test_target_action_disabled_dispatches_correctly(self):
        r = FakeRedis()
        r.set("uav1_confirmed_targets", json.dumps(["42"]))
        import message_queue.tasks as tasks_module

        original_pull = tasks_module.pull

        call_count = 0

        def mock_pull(recipient):
            nonlocal call_count
            if recipient == "uav1" and call_count == 0:
                call_count += 1
                return {
                    "type": "target_action_disabled",
                    "content": {
                        "target_id": "42",
                        "source": "sentinel",
                    },
                }
            return None

        tasks_module.pull = mock_pull
        try:
            poll_command_queue(r, ["uav1"])
            result = json.loads(r.get("uav1_confirmed_targets"))
            assert "42" not in result
        finally:
            tasks_module.pull = original_pull


import importlib.util
import types

_mock_constants = types.ModuleType("gui_web.constants")
_mock_constants.SANDBOX_AGENTS_OFFLINE_KEY = "sandbox:agents_offline"
_mock_constants.SANDBOX_RADAR_BEAMS_KEY = "sandbox:radar_beams"

sys.modules["sandbox_manager"] = MagicMock()
sys.modules["sandbox_manager.injection_profile_client"] = MagicMock()
sys.modules["gui_web"] = types.ModuleType("gui_web")
sys.modules["gui_web"].__path__ = [str(sandbox_path / "gui_web")]
sys.modules["gui_web.constants"] = _mock_constants

_rh_spec = importlib.util.spec_from_file_location(
    "gui_web.redis_helpers",
    str(sandbox_path / "gui_web" / "redis_helpers.py"),
    submodule_search_locations=[],
)
_rh_mod = importlib.util.module_from_spec(_rh_spec)
sys.modules["gui_web.redis_helpers"] = _rh_mod
_rh_spec.loader.exec_module(_rh_mod)

generate_random_shape = _rh_mod.generate_random_shape
interpolate_shape_position = _rh_mod.interpolate_shape_position


class TestGenerateRandomShape:
    """Tests for randomized shape generation."""

    def test_produces_correct_number_of_waypoints(self):
        waypoints, _ = generate_random_shape(48.32, 11.95, 200.0, num_points=12)
        assert len(waypoints) == 12 * 6

    def test_produces_custom_number_of_waypoints(self):
        waypoints, _ = generate_random_shape(48.32, 11.95, 200.0, num_points=8)
        assert len(waypoints) == 8 * 6

    def test_perimeter_is_positive(self):
        _, perimeter = generate_random_shape(48.32, 11.95, 200.0)
        assert perimeter > 0

    def test_waypoints_are_near_center(self):
        center_lat, center_lon = 48.32, 11.95
        base_radius_m = 200.0
        max_offset_deg = (base_radius_m * 1.5) / 111000.0
        waypoints, _ = generate_random_shape(center_lat, center_lon, base_radius_m)
        for lat, lon in waypoints:
            assert abs(lat - center_lat) < max_offset_deg
            assert abs(lon - center_lon) < max_offset_deg * 2

    def test_shapes_are_not_identical(self):
        wp1, _ = generate_random_shape(48.32, 11.95, 200.0)
        wp2, _ = generate_random_shape(48.32, 11.95, 200.0)
        assert wp1 != wp2


class TestInterpolateShapePosition:
    """Tests for shape position interpolation."""

    def test_progress_zero_returns_first_waypoint(self):
        waypoints = [(48.32, 11.95), (48.33, 11.96), (48.31, 11.94)]
        lat, lon = interpolate_shape_position(waypoints, 0.0)
        assert abs(lat - 48.32) < 1e-9
        assert abs(lon - 11.95) < 1e-9

    def test_progress_one_returns_near_first_waypoint(self):
        waypoints = [(48.32, 11.95), (48.33, 11.96), (48.31, 11.94)]
        lat, lon = interpolate_shape_position(waypoints, 1.0)
        assert abs(lat - 48.32) < 0.01
        assert abs(lon - 11.95) < 0.01

    def test_midpoint_interpolation(self):
        waypoints = [(0.0, 0.0), (0.01, 0.0), (0.01, 0.01), (0.0, 0.01)]
        lat, lon = interpolate_shape_position(waypoints, 0.0)
        assert abs(lat - 0.0) < 1e-9
        assert abs(lon - 0.0) < 1e-9
        lat2, lon2 = interpolate_shape_position(waypoints, 0.5)
        assert lat2 != 0.0 or lon2 != 0.0

    def test_empty_waypoints_returns_origin(self):
        lat, lon = interpolate_shape_position([], 0.5)
        assert lat == 0.0
        assert lon == 0.0

    def test_single_waypoint_returns_it(self):
        lat, lon = interpolate_shape_position([(48.32, 11.95)], 0.5)
        assert lat == 48.32
        assert lon == 11.95

    def test_progress_clamped_below_zero(self):
        waypoints = [(48.32, 11.95), (48.33, 11.96)]
        lat, lon = interpolate_shape_position(waypoints, -0.5)
        assert abs(lat - 48.32) < 1e-9
        assert abs(lon - 11.95) < 1e-9

    def test_progress_increases_monotonically(self):
        waypoints, _ = generate_random_shape(48.32, 11.95, 200.0, num_points=8)
        positions = []
        for i in range(11):
            p = i / 10.0
            positions.append(interpolate_shape_position(waypoints, p))
        for i in range(1, len(positions)):
            lat_prev, lon_prev = positions[i - 1]
            lat_curr, lon_curr = positions[i]
            assert (lat_prev, lon_prev) != (lat_curr, lon_curr)
