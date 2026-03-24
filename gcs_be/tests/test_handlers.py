"""
Sanity tests for message handlers.

These tests verify that the refactored handler mixins work correctly after being
split from the original messages_manager.py file.
"""

import json
import pytest
import sys
import os
import time
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


class TestHandlerImports:
    """Test that all handler mixins can be imported."""

    def test_import_high_rate_handler(self):
        from gcs_be.handlers import HighRateHandlerMixin

        assert HighRateHandlerMixin is not None

    def test_import_swarm_handler(self):
        from gcs_be.handlers import SwarmHandlerMixin

        assert SwarmHandlerMixin is not None

    def test_import_eagle_pilot_handler(self):
        from gcs_be.handlers import EaglePilotHandlerMixin

        assert EaglePilotHandlerMixin is not None

    def test_import_command_handler(self):
        from gcs_be.handlers import CommandHandlerMixin

        assert CommandHandlerMixin is not None

    def test_import_status_push_handler(self):
        from gcs_be.handlers import StatusPushHandlerMixin

        assert StatusPushHandlerMixin is not None


class TestMessagesManagerComposition:
    """Test that MessagesManager correctly composes all mixins."""

    def test_messages_manager_has_high_rate_methods(self):
        from gcs_be.messages_manager import MessagesManager

        assert hasattr(MessagesManager, "handle_high_rate_data")
        assert hasattr(MessagesManager, "consolidate_and_send_high_rate_data")
        assert hasattr(MessagesManager, "start_high_rate_timer")
        assert hasattr(MessagesManager, "check_and_start_high_rate_timer")

    def test_messages_manager_has_swarm_methods(self):
        from gcs_be.messages_manager import MessagesManager

        assert hasattr(MessagesManager, "get_latest_swarm_status")
        assert hasattr(MessagesManager, "process_swarm_mission_data")
        assert hasattr(MessagesManager, "update_agent_mission_data")
        assert hasattr(MessagesManager, "update_pushed_mission")

    def test_messages_manager_has_eagle_pilot_methods(self):
        from gcs_be.messages_manager import MessagesManager

        assert hasattr(MessagesManager, "handle_eagle_pilot_status")
        assert hasattr(MessagesManager, "execute_eagle_pilot_command")
        assert hasattr(MessagesManager, "handle_eagle_pilot_status_request")

    def test_messages_manager_has_command_methods(self):
        from gcs_be.messages_manager import MessagesManager

        assert hasattr(MessagesManager, "handle_command_response_message")
        assert hasattr(MessagesManager, "get_active_agents")
        assert hasattr(MessagesManager, "execute_agent_command")
        assert hasattr(MessagesManager, "execute_swarm_command")
        assert hasattr(MessagesManager, "send_message_to_redis_client")
        assert hasattr(MessagesManager, "handle_manage_data_message")

    def test_messages_manager_has_status_push_methods(self):
        from gcs_be.messages_manager import MessagesManager

        assert hasattr(MessagesManager, "start_status_push_timer")
        assert hasattr(MessagesManager, "stop_status_push_timer")
        assert hasattr(MessagesManager, "start_all_push_timers")
        assert hasattr(MessagesManager, "stop_all_push_timers")


class TestHighRateHandler:
    """Tests for HighRateHandlerMixin."""

    def test_handle_high_rate_data_empty_message(self):
        from gcs_be.handlers.high_rate_handler import HighRateHandlerMixin

        class MockManager(HighRateHandlerMixin):
            pass

        manager = MockManager()
        result = manager.handle_high_rate_data({})

        assert result is None

    def test_handle_high_rate_data_no_content(self):
        from gcs_be.handlers.high_rate_handler import HighRateHandlerMixin

        class MockManager(HighRateHandlerMixin):
            pass

        manager = MockManager()
        result = manager.handle_high_rate_data({"type": "test"})

        assert result is None


class TestSwarmHandler:
    """Tests for SwarmHandlerMixin."""

    def test_update_agent_mission_data_removes_orbit_geofence(self):
        from gcs_be.handlers.swarm_handler import SwarmHandlerMixin

        class MockManager(SwarmHandlerMixin):
            pass

        manager = MockManager()
        swarm_data = {
            "agents": ["uav1", "uav2"],
            "orbit": {"lat": 48.0, "lon": 11.0},
            "geofence": {"radius": 2000},
        }

        result = manager.update_agent_mission_data(swarm_data, {})

        assert "orbit" not in result
        assert "geofence" not in result
        assert "agents" in result


class TestEaglePilotHandler:
    """Tests for EaglePilotHandlerMixin."""

    def test_handle_eagle_pilot_status_no_api_client(self):
        from gcs_be.handlers.eagle_pilot_handler import EaglePilotHandlerMixin

        class MockManager(EaglePilotHandlerMixin):
            api_client = None

        manager = MockManager()
        result = manager.handle_eagle_pilot_status({"content": {"active": True}})

        assert result is None


class TestCommandHandler:
    """Tests for CommandHandlerMixin."""

    def test_get_active_agents_empty(self):
        from gcs_be.handlers.command_handler import CommandHandlerMixin

        class MockManager(CommandHandlerMixin):
            redis_client = MagicMock()

        manager = MockManager()
        manager.redis_client.get.return_value = None

        result = manager.get_active_agents()

        assert result == {"data": []}

    def test_get_active_agents_with_data(self):
        import json
        from gcs_be.handlers.command_handler import CommandHandlerMixin

        class MockManager(CommandHandlerMixin):
            redis_client = MagicMock()

        manager = MockManager()
        manager.redis_client.get.return_value = json.dumps(["uav1", "uav2"]).encode()

        result = manager.get_active_agents()

        assert result["data"] == ["uav1", "uav2"]


class TestMixinInheritance:
    """Test that mixin methods can access parent class attributes."""

    def test_mixin_can_access_redis_client(self):
        from gcs_be.handlers.command_handler import CommandHandlerMixin

        class TestClass(CommandHandlerMixin):
            def __init__(self):
                self.redis_client = MagicMock()
                self.redis_client.get.return_value = None

        instance = TestClass()
        result = instance.get_active_agents()

        assert result == {"data": []}


class TestStatusPushHandler:
    """Tests for StatusPushHandlerMixin."""

    def _make_manager(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        class MockManager(StatusPushHandlerMixin):
            pass

        manager = MockManager()
        manager._data_push_active = True
        manager.status_push_timer = None
        manager._last_active_agents = None
        manager._swarm_key_hashes = {}
        manager._cached_swarm_agents = []
        manager.api_client = MagicMock()
        manager.redis_client = MagicMock()
        manager.redis_client.hget.return_value = None
        manager.redis_client.mget.return_value = [None] * 4
        return manager

    def test_start_status_push_timer_stores_swarm_id(self):
        manager = self._make_manager()
        manager.start_status_push_timer("swarm1")

        assert manager.push_swarm_id == "swarm1"
        assert manager.status_push_timer is not None
        manager.status_push_timer.cancel()

    def test_stop_status_push_timer_clears_timer(self):
        manager = self._make_manager()
        manager.start_status_push_timer("swarm1")
        assert manager.status_push_timer is not None

        manager.stop_status_push_timer()
        assert manager.status_push_timer is None
        assert manager._last_active_agents is None
        assert manager._swarm_key_hashes == {}
        assert manager._cached_swarm_agents == []

    def test_push_status_data_sends_swarm_when_changed(self):
        manager = self._make_manager()
        manager._data_push_active = False
        manager.push_swarm_id = "swarm1"
        manager._swarm_key_hashes = {"swarm_data": "old_hash"}
        manager.api_client.send_active_agents_if_changed.return_value = None

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [b"new_data", [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock

        manager._push_status_data()

        manager.api_client.send_swarm_status.assert_called_once_with("swarm1")
        manager.api_client.send_active_agents_if_changed.assert_called_once_with(None)

    def test_push_status_data_skips_swarm_when_unchanged(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._data_push_active = False
        manager.push_swarm_id = "swarm1"
        manager._cached_swarm_agents = []
        manager.api_client.send_active_agents_if_changed.return_value = None

        static_values = [None] * 4
        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, static_values]
        manager.redis_client.pipeline.return_value = pipe_mock

        manager._swarm_key_hashes = {}
        manager._swarm_key_hashes["swarm_data"] = StatusPushHandlerMixin._hash_value(
            None
        )
        for key in [
            "active_nodes",
            "discoverable_agents",
            "silvus_nodes_data",
            "current_swarm_orbit",
        ]:
            manager._swarm_key_hashes[key] = StatusPushHandlerMixin._hash_value(None)

        manager._push_status_data()

        manager.api_client.send_swarm_status.assert_not_called()

    def test_start_sends_immediate_snapshot(self):
        manager = self._make_manager()
        manager.start_status_push_timer("swarm1")

        manager.api_client.send_active_agents.assert_called_once()
        manager.api_client.send_swarm_status.assert_called_once_with("swarm1")
        manager.status_push_timer.cancel()

    def test_active_agents_change_detection(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._data_push_active = False
        manager.push_swarm_id = "swarm1"
        manager._last_active_agents = ["uav1"]
        manager.api_client.send_active_agents_if_changed.return_value = ["uav1", "uav2"]

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock
        manager._swarm_key_hashes["swarm_data"] = StatusPushHandlerMixin._hash_value(
            None
        )
        for key in [
            "active_nodes",
            "discoverable_agents",
            "silvus_nodes_data",
            "current_swarm_orbit",
        ]:
            manager._swarm_key_hashes[key] = StatusPushHandlerMixin._hash_value(None)

        manager._push_status_data()

        assert manager._last_active_agents == ["uav1", "uav2"]

    def test_active_agents_no_push_when_unchanged(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._data_push_active = False
        manager.push_swarm_id = "swarm1"
        manager._last_active_agents = ["uav1"]
        manager.api_client.send_active_agents_if_changed.return_value = None

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock
        manager._swarm_key_hashes["swarm_data"] = StatusPushHandlerMixin._hash_value(
            None
        )
        for key in [
            "active_nodes",
            "discoverable_agents",
            "silvus_nodes_data",
            "current_swarm_orbit",
        ]:
            manager._swarm_key_hashes[key] = StatusPushHandlerMixin._hash_value(None)

        manager._push_status_data()

        assert manager._last_active_agents == ["uav1"]


class TestSwarmChangeDetection:
    """Tests for per-key hash change detection in StatusPushHandlerMixin."""

    def _make_manager(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        class MockManager(StatusPushHandlerMixin):
            pass

        manager = MockManager()
        manager._data_push_active = False
        manager.status_push_timer = None
        manager._last_active_agents = None
        manager._swarm_key_hashes = {}
        manager._cached_swarm_agents = []
        manager.push_swarm_id = "swarm1"
        manager.api_client = MagicMock()
        manager.redis_client = MagicMock()
        return manager

    def test_hash_value_none(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        h = StatusPushHandlerMixin._hash_value(None)
        assert isinstance(h, str)
        assert len(h) == 32

    def test_hash_value_deterministic(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        h1 = StatusPushHandlerMixin._hash_value(b"test_data")
        h2 = StatusPushHandlerMixin._hash_value(b"test_data")
        assert h1 == h2

    def test_hash_value_different_for_different_data(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        h1 = StatusPushHandlerMixin._hash_value(b"data_a")
        h2 = StatusPushHandlerMixin._hash_value(b"data_b")
        assert h1 != h2

    def test_build_swarm_key_list_static_only(self):
        manager = self._make_manager()
        manager._cached_swarm_agents = []

        keys = manager._build_swarm_key_list()
        assert keys == [
            "active_nodes",
            "discoverable_agents",
            "silvus_nodes_data",
            "current_swarm_orbit",
        ]

    def test_build_swarm_key_list_with_agents(self):
        manager = self._make_manager()
        manager._cached_swarm_agents = ["uav1", "uav2"]

        keys = manager._build_swarm_key_list()
        assert "uav1_agent_status" in keys
        assert "uav2_agent_status" in keys
        assert len(keys) == 6

    def test_populate_swarm_key_hashes_empty_redis(self):
        manager = self._make_manager()
        manager.redis_client.hget.return_value = None
        manager.redis_client.mget.return_value = [None] * 4

        manager._populate_swarm_key_hashes()

        assert "swarm_data" in manager._swarm_key_hashes
        assert len(manager._swarm_key_hashes) == 5

    def test_populate_swarm_key_hashes_extracts_agents(self):
        manager = self._make_manager()
        swarm_data = json.dumps({"agents": ["uav1", "uav3"]}).encode()
        manager.redis_client.hget.return_value = swarm_data
        manager.redis_client.mget.return_value = [None] * 6

        manager._populate_swarm_key_hashes()

        assert manager._cached_swarm_agents == ["uav1", "uav3"]
        assert "uav1_agent_status" in manager._swarm_key_hashes
        assert "uav3_agent_status" in manager._swarm_key_hashes

    def test_check_swarm_data_changed_returns_true_on_change(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._cached_swarm_agents = []
        manager._swarm_key_hashes = {
            "swarm_data": "old_hash",
            "active_nodes": StatusPushHandlerMixin._hash_value(None),
            "discoverable_agents": StatusPushHandlerMixin._hash_value(None),
            "silvus_nodes_data": StatusPushHandlerMixin._hash_value(None),
            "current_swarm_orbit": StatusPushHandlerMixin._hash_value(None),
        }

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [b"new_swarm_data", [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock

        assert manager._check_swarm_data_changed() is True

    def test_check_swarm_data_changed_returns_false_when_same(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._cached_swarm_agents = []
        h_none = StatusPushHandlerMixin._hash_value(None)
        manager._swarm_key_hashes = {
            "swarm_data": h_none,
            "active_nodes": h_none,
            "discoverable_agents": h_none,
            "silvus_nodes_data": h_none,
            "current_swarm_orbit": h_none,
        }

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock

        assert manager._check_swarm_data_changed() is False

    def test_check_swarm_data_updates_hashes_on_change(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._cached_swarm_agents = []
        h_none = StatusPushHandlerMixin._hash_value(None)
        old_hashes = {
            "swarm_data": h_none,
            "active_nodes": h_none,
            "discoverable_agents": h_none,
            "silvus_nodes_data": h_none,
            "current_swarm_orbit": h_none,
        }
        manager._swarm_key_hashes = dict(old_hashes)

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, [b"new_nodes", None, None, None]]
        manager.redis_client.pipeline.return_value = pipe_mock

        assert manager._check_swarm_data_changed() is True
        assert manager._swarm_key_hashes["active_nodes"] != h_none

    def test_check_swarm_data_updates_cached_agents_on_swarm_change(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._cached_swarm_agents = ["uav1"]
        h_none = StatusPushHandlerMixin._hash_value(None)
        manager._swarm_key_hashes = {
            "swarm_data": "old_hash",
            "active_nodes": h_none,
            "discoverable_agents": h_none,
            "silvus_nodes_data": h_none,
            "current_swarm_orbit": h_none,
            "uav1_agent_status": h_none,
        }

        new_swarm = json.dumps({"agents": ["uav1", "uav2"]}).encode()
        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [new_swarm, [None] * 5]
        manager.redis_client.pipeline.return_value = pipe_mock

        manager._check_swarm_data_changed()

        assert "uav2" in manager._cached_swarm_agents

    def test_check_swarm_data_does_not_update_hashes_when_same(self):
        from gcs_be.handlers.status_push_handler import StatusPushHandlerMixin

        manager = self._make_manager()
        manager._cached_swarm_agents = []
        h_none = StatusPushHandlerMixin._hash_value(None)
        original_hashes = {
            "swarm_data": h_none,
            "active_nodes": h_none,
            "discoverable_agents": h_none,
            "silvus_nodes_data": h_none,
            "current_swarm_orbit": h_none,
        }
        manager._swarm_key_hashes = dict(original_hashes)

        pipe_mock = MagicMock()
        pipe_mock.execute.return_value = [None, [None] * 4]
        manager.redis_client.pipeline.return_value = pipe_mock

        manager._check_swarm_data_changed()

        assert manager._swarm_key_hashes == original_hashes

    def test_check_swarm_data_returns_true_on_redis_error(self):
        manager = self._make_manager()
        manager._cached_swarm_agents = []
        manager._swarm_key_hashes = {"swarm_data": "some_hash"}
        manager.redis_client.pipeline.side_effect = Exception("Redis down")

        assert manager._check_swarm_data_changed() is True


class TestHighRateTimerGating:
    """Tests for high-rate timer gating with _data_push_active flag."""

    def test_stop_high_rate_timer(self):
        from gcs_be.handlers.high_rate_handler import HighRateHandlerMixin

        class MockManager(HighRateHandlerMixin):
            pass

        manager = MockManager()
        manager.high_rate_timer = MagicMock()
        manager.check_active_agents_timer = MagicMock()

        manager.stop_high_rate_timer()

        manager.high_rate_timer is None
        manager.check_active_agents_timer is None

    def test_consolidate_does_not_reschedule_when_inactive(self):
        from gcs_be.handlers.high_rate_handler import HighRateHandlerMixin

        class MockManager(HighRateHandlerMixin):
            pass

        manager = MockManager()
        manager._data_push_active = False
        manager.high_rate_timer = None
        manager.redis_client = MagicMock()
        manager.redis_client.get.return_value = None
        manager.high_rate_fields = []
        manager.external_high_rate_fields = []
        manager.api_client = None
        manager.position_history_manager = MagicMock()

        manager.consolidate_and_send_high_rate_data()

        assert manager.high_rate_timer is None

    def test_check_timer_does_not_reschedule_when_inactive(self):
        from gcs_be.handlers.high_rate_handler import HighRateHandlerMixin

        class MockManager(HighRateHandlerMixin):
            pass

        manager = MockManager()
        manager._data_push_active = False
        manager.high_rate_timer = None
        manager.check_active_agents_timer = None

        manager.check_and_start_high_rate_timer()

        assert manager.check_active_agents_timer is None


class TestPushTimerLifecycle:
    """Tests for MessagesManager start/stop all push timers lifecycle."""

    @patch("gcs_be.messages_manager.MessagesManager.connect_to_redis")
    @patch("gcs_be.messages_manager.sleep")
    def test_data_push_active_defaults_false(self, mock_sleep, mock_redis):
        from gcs_be.messages_manager import MessagesManager

        mock_redis.return_value = MagicMock()
        manager = MessagesManager()

        assert manager._data_push_active is False
        manager.stop_all_push_timers()

    @patch("gcs_be.messages_manager.MessagesManager.connect_to_redis")
    @patch("gcs_be.messages_manager.sleep")
    def test_no_timers_running_on_init(self, mock_sleep, mock_redis):
        from gcs_be.messages_manager import MessagesManager

        mock_redis.return_value = MagicMock()
        manager = MessagesManager()

        assert manager.high_rate_timer is None
        assert manager.check_active_agents_timer is None
        assert manager.status_push_timer is None
        manager.stop_all_push_timers()

    @patch("gcs_be.messages_manager.MessagesManager.connect_to_redis")
    @patch("gcs_be.messages_manager.sleep")
    def test_start_all_push_timers_activates_flag(self, mock_sleep, mock_redis):
        from gcs_be.messages_manager import MessagesManager

        mock_redis.return_value = MagicMock()
        manager = MessagesManager()
        manager.api_client = MagicMock()

        manager.start_all_push_timers("swarm1")

        assert manager._data_push_active is True
        manager.stop_all_push_timers()

    @patch("gcs_be.messages_manager.MessagesManager.connect_to_redis")
    @patch("gcs_be.messages_manager.sleep")
    def test_stop_all_push_timers_deactivates_flag(self, mock_sleep, mock_redis):
        from gcs_be.messages_manager import MessagesManager

        mock_redis.return_value = MagicMock()
        manager = MessagesManager()
        manager.api_client = MagicMock()

        manager.start_all_push_timers("swarm1")
        assert manager._data_push_active is True

        manager.stop_all_push_timers()

        assert manager._data_push_active is False
        assert manager.status_push_timer is None
        assert manager.high_rate_timer is None
        assert manager.check_active_agents_timer is None


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
