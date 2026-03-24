"""
Tests that GUI-driven actions (injection profile and agent state) correctly
update Redis, that Redis accepts those changes, and that the injector
(later) uses those Redis values when generating data.

Uses an in-memory Redis-like mock so tests run without a real Redis server.
"""

import json
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

sandbox_root = Path(__file__).resolve().parent.parent
sandbox_manager_dir = sandbox_root / "sandbox_manager"
if str(sandbox_manager_dir) not in sys.path:
    sys.path.insert(0, str(sandbox_manager_dir))

from injection_profile_client import (
    SANDBOX_INJECTION_PROFILE_KEY,
    get_profile,
    set_profile,
)
from injection_profile import InjectionProfileManager
from data_handlers.agent_status_handler import AgentStatusHandler
from data_handlers.battery_handler import BatteryHandler
from data_handlers.gps_health_handler import GPSHealthHandler
from data_handlers.silvus_handler import SilvusHandler
from system_state_manager import SystemStateManager

SANDBOX_AGENTS_OFFLINE_KEY = "sandbox:agents_offline"


class FakeRedis:
    """In-memory Redis-like client used by the injection_profile_client (get/set)."""

    def __init__(self):
        self._store = {}

    def get(self, key: str):
        val = self._store.get(key)
        if val is None:
            return None
        if isinstance(val, str):
            return val.encode("utf-8")
        return val

    def set(self, key: str, value) -> None:
        if isinstance(value, bytes):
            self._store[key] = value.decode("utf-8")
        else:
            self._store[key] = value


def set_agent_state_effect(redis: FakeRedis, agent_id: str, offline: bool) -> None:
    """
    Apply the same logic the GUI uses when changing State (Online/Offline).
    Verifies that this logic is what we test against Redis.
    """
    if not agent_id or agent_id == "(no agents)":
        return
    raw = redis.get("active_agents")
    try:
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else (raw or "[]")
        active = json.loads(decoded)
    except Exception:
        active = []
    if not isinstance(active, list):
        active = []
    raw_off = redis.get(SANDBOX_AGENTS_OFFLINE_KEY)
    try:
        off_list = json.loads(
            raw_off.decode("utf-8") if isinstance(raw_off, bytes) else (raw_off or "[]")
        )
        off = set(off_list) if isinstance(off_list, list) else set()
    except Exception:
        off = set()
    if offline:
        off.add(agent_id)
        active = [a for a in active if a != agent_id]
    else:
        off.discard(agent_id)
        if agent_id not in active:
            active = active + [agent_id]
    redis.set(SANDBOX_AGENTS_OFFLINE_KEY, json.dumps(list(off)))
    redis.set("active_agents", json.dumps(active))
    redis.set("active_nodes", json.dumps(active))


def get_offline_agents_from_redis(redis: FakeRedis) -> list:
    raw = redis.get(SANDBOX_AGENTS_OFFLINE_KEY)
    if not raw:
        return []
    try:
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        out = json.loads(decoded)
        return out if isinstance(out, list) else []
    except Exception:
        return []


def get_active_agents_from_redis(redis: FakeRedis) -> list:
    raw = redis.get("active_agents")
    if not raw:
        return []
    try:
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        out = json.loads(decoded)
        return out if isinstance(out, list) else []
    except Exception:
        return []


def redis_adapter_for_injector(fake_redis: FakeRedis):
    """Adapter so InjectionProfileManager and handlers can read from FakeRedis via .client.get()."""

    class Adapter:
        client = fake_redis

    return Adapter()


def redis_adapter_for_system_state_manager(fake_redis: FakeRedis):
    """Adapter so SystemStateManager can use .client.get() and .set_key(key, value)."""

    class Adapter:
        def __init__(self):
            self.client = fake_redis

        def set_key(self, key: str, value) -> None:
            self.client.set(
                key, json.dumps(value) if not isinstance(value, str) else value
            )

    return Adapter()


class TestInjectionProfileGuiEffect:
    """Test that injection profile values chosen in the GUI are stored and read correctly in Redis."""

    def test_set_profile_per_agent_stored_in_redis(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_ok", "gps": "gps_health_low"},
            redis_client=redis,
            agent_id="uav1",
        )
        raw = redis.get(SANDBOX_INJECTION_PROFILE_KEY)
        assert raw is not None
        data = json.loads(raw.decode("utf-8"))
        assert "agents" in data
        assert "uav1" in data["agents"]
        assert data["agents"]["uav1"]["battery"] == "battery_ok"
        assert data["agents"]["uav1"]["gps"] == "gps_health_low"

    def test_get_profile_returns_effective_values_for_agent(self):
        redis = FakeRedis()
        set_profile({"battery": "battery_ok"}, redis_client=redis, agent_id="uav1")
        set_profile({"gps": "gps_health_critical"}, redis_client=redis, agent_id="uav2")
        out1 = get_profile(redis_client=redis, agent_id="uav1")
        out2 = get_profile(redis_client=redis, agent_id="uav2")
        assert out1["profile"].get("battery") == "battery_ok"
        assert out2["profile"].get("gps") == "gps_health_critical"
        assert (
            out1["profile"].get("gps") is None
            or out1["profile"].get("gps") != "gps_health_critical"
        )
        assert (
            out2["profile"].get("battery") is None
            or out2["profile"].get("battery") != "battery_ok"
        )

    def test_profile_changes_accepted_by_redis_and_read_back(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_low", "silvus": "signal_weak"},
            redis_client=redis,
            agent_id="uav1",
        )
        got = get_profile(redis_client=redis, agent_id="uav1")
        assert got["profile"]["battery"] == "battery_low"
        assert got["profile"]["silvus"] == "signal_weak"
        set_profile(
            {"battery": "battery_critical"}, redis_client=redis, agent_id="uav1"
        )
        got2 = get_profile(redis_client=redis, agent_id="uav1")
        assert got2["profile"]["battery"] == "battery_critical"
        assert got2["profile"]["silvus"] == "signal_weak"

    def test_multiple_agents_independent_profiles(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_ok", "gps": "gps_health_ok"},
            redis_client=redis,
            agent_id="uav1",
        )
        set_profile(
            {"battery": "battery_critical", "gps": "gps_health_critical"},
            redis_client=redis,
            agent_id="uav2",
        )
        p1 = get_profile(redis_client=redis, agent_id="uav1")["profile"]
        p2 = get_profile(redis_client=redis, agent_id="uav2")["profile"]
        assert p1["battery"] == "battery_ok" and p1["gps"] == "gps_health_ok"
        assert (
            p2["battery"] == "battery_critical" and p2["gps"] == "gps_health_critical"
        )

    def test_get_profile_with_options_includes_preset_choices(self):
        redis = FakeRedis()
        out = get_profile(redis_client=redis, with_options=True, agent_id="uav1")
        assert "profile" in out
        assert "options" in out
        opts = out["options"]
        assert "battery" in opts
        assert "gps" in opts
        assert "signal_ok" in opts.get("silvus", []) or "signal_weak" in opts.get(
            "silvus", []
        )


class TestAgentStateGuiEffect:
    """Test that State (Online/Offline) choices in the GUI correctly update Redis and are accepted."""

    def test_set_offline_removes_agent_from_active_agents_and_records_offline(self):
        redis = FakeRedis()
        redis.set("active_agents", json.dumps(["uav1", "uav2"]))
        redis.set("active_nodes", json.dumps(["uav1", "uav2"]))
        set_agent_state_effect(redis, "uav1", offline=True)
        assert get_offline_agents_from_redis(redis) == ["uav1"]
        assert set(get_active_agents_from_redis(redis)) == {"uav2"}
        raw_nodes = redis.get("active_nodes")
        nodes = json.loads(raw_nodes.decode("utf-8"))
        assert "uav1" not in nodes and "uav2" in nodes

    def test_set_online_adds_agent_back_to_active_agents(self):
        redis = FakeRedis()
        redis.set("active_agents", json.dumps(["uav2"]))
        redis.set("active_nodes", json.dumps(["uav2"]))
        redis.set(SANDBOX_AGENTS_OFFLINE_KEY, json.dumps(["uav1"]))
        set_agent_state_effect(redis, "uav1", offline=False)
        assert get_offline_agents_from_redis(redis) == []
        assert set(get_active_agents_from_redis(redis)) == {"uav1", "uav2"}

    def test_redis_accepts_offline_then_online_roundtrip(self):
        redis = FakeRedis()
        redis.set("active_agents", json.dumps(["uav1", "uav2"]))
        redis.set("active_nodes", json.dumps(["uav1", "uav2"]))
        set_agent_state_effect(redis, "uav1", offline=True)
        set_agent_state_effect(redis, "uav2", offline=True)
        assert set(get_active_agents_from_redis(redis)) == set()
        assert set(get_offline_agents_from_redis(redis)) == {"uav1", "uav2"}
        set_agent_state_effect(redis, "uav1", offline=False)
        assert set(get_active_agents_from_redis(redis)) == {"uav1"}
        set_agent_state_effect(redis, "uav2", offline=False)
        assert set(get_active_agents_from_redis(redis)) == {"uav1", "uav2"}
        assert get_offline_agents_from_redis(redis) == []

    def test_ignores_no_agents_placeholder(self):
        redis = FakeRedis()
        redis.set("active_agents", json.dumps(["uav1"]))
        redis.set("active_nodes", json.dumps(["uav1"]))
        set_agent_state_effect(redis, "(no agents)", offline=True)
        assert get_active_agents_from_redis(redis) == ["uav1"]


class TestProfileAndStateTogether:
    """Test that profile and agent-state updates both work and do not interfere."""

    def test_profile_and_state_independent_in_redis(self):
        redis = FakeRedis()
        redis.set("active_agents", json.dumps(["uav1", "uav2"]))
        redis.set("active_nodes", json.dumps(["uav1", "uav2"]))
        set_profile({"battery": "battery_low"}, redis_client=redis, agent_id="uav1")
        set_agent_state_effect(redis, "uav1", offline=True)
        assert (
            get_profile(redis_client=redis, agent_id="uav1")["profile"]["battery"]
            == "battery_low"
        )
        assert "uav1" in get_offline_agents_from_redis(redis)
        assert "uav1" not in get_active_agents_from_redis(redis)
        raw_profile = redis.get(SANDBOX_INJECTION_PROFILE_KEY)
        assert raw_profile is not None
        data = json.loads(raw_profile.decode("utf-8"))
        assert data["agents"]["uav1"]["battery"] == "battery_low"


class TestRedisChangesAffectInjector:
    """
    Test that after the GUI (or test) writes to Redis, the injector components
    read those values and their output reflects them.
    """

    def test_injection_profile_manager_reads_profile_from_redis(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_critical", "gps": "gps_health_low"},
            redis_client=redis,
            agent_id="uav1",
        )
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        keywords = manager.get_active_keywords(adapter, agent_id="uav1")
        assert keywords.get("battery") == "battery_critical"
        assert keywords.get("gps") == "gps_health_low"

    def test_battery_handler_output_follows_redis_profile(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_critical"}, redis_client=redis, agent_id="uav1"
        )
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        handler = BatteryHandler(
            initial_data={"percentage": 0.5},
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert "percentage" in out
        assert out["percentage"] == 0.15

    def test_battery_handler_uses_drain_when_no_profile_keyword(self):
        redis = FakeRedis()
        set_profile({"gps": "gps_health_ok"}, redis_client=redis, agent_id="uav1")
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        handler = BatteryHandler(
            initial_data={"percentage": 0.5},
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=100.0,
        )
        assert "percentage" in out
        assert out["percentage"] != 0.15

    def test_gps_handler_output_follows_redis_profile(self):
        redis = FakeRedis()
        set_profile({"gps": "gps_health_low"}, redis_client=redis, agent_id="uav1")
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        handler = GPSHealthHandler(
            initial_data={"fix_type": 3, "satellites_visible": 14},
            enable_variation=False,
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert out.get("fix_type") == 2
        assert out.get("satellites_visible") == 6
        assert out.get("eph_cm") == 200
        assert out.get("h_acc_mm") == 1500

    def test_silvus_handler_output_follows_redis_profile(self):
        redis = FakeRedis()
        set_profile({"silvus": "signal_weak"}, redis_client=redis)
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        initial_nodes = {
            "101": {
                "node_label": "Ground Station",
                "tof": 0.000001,
                "age": 0.5,
                "distance": 150.0,
                "signal_strength": {"channel_1": -45.0, "channel_2": -52.0},
                "total_air_time": 23.5,
                "timestamp": 1737525600,
            }
        }
        handler = SilvusHandler(
            initial_data=initial_nodes,
            enable_variation=False,
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert "101" in out
        assert out["101"]["signal_strength"]["channel_1"] == -75.0
        assert out["101"]["signal_strength"]["channel_2"] == -78.0

    def test_agent_status_handler_connection_follows_redis_profile(self):
        redis = FakeRedis()
        set_profile(
            {"connection": "connection_offline"},
            redis_client=redis,
            agent_id="uav1",
        )
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        initial_status = {
            "global_position": {"latitude": 48.3, "longitude": 11.9, "altitude": 0.0},
            "state": {"armed": False, "mode": "AUTO.LOITER"},
            "isOnline": True,
        }
        handler = AgentStatusHandler(
            initial_data=initial_status,
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert out.get("isOnline") is False

    def test_agent_status_handler_connection_online_preset(self):
        redis = FakeRedis()
        set_profile(
            {"connection": "connection_online"},
            redis_client=redis,
            agent_id="uav1",
        )
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        initial_status = {
            "global_position": {"latitude": 48.3, "longitude": 11.9, "altitude": 0.0},
            "state": {"armed": False, "mode": "AUTO.LOITER"},
            "isOnline": False,
        }
        handler = AgentStatusHandler(
            initial_data=initial_status,
            profile_manager=manager,
            redis_client=adapter,
        )
        out = handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert out.get("isOnline") is True

    def test_system_state_manager_excludes_offline_agents_from_active(self):
        redis = FakeRedis()
        redis.set(SANDBOX_AGENTS_OFFLINE_KEY, json.dumps(["uav1"]))
        adapter = redis_adapter_for_system_state_manager(redis)
        initial_state = {"agents": {"uav1": {}, "uav2": {}}, "hashes": {}}
        manager = SystemStateManager(
            redis_client=adapter,
            initial_state=initial_state,
        )
        manager._running = True
        noop_timer = type("NoopTimer", (), {"start": lambda self: None})()
        with patch("system_state_manager.threading.Timer", lambda *a, **kw: noop_timer):
            manager._update_system_state()
        raw = redis.get("active_agents")
        assert raw is not None
        active = json.loads(raw.decode("utf-8"))
        assert "uav2" in active
        assert "uav1" not in active

    def test_different_agent_gets_different_injected_values(self):
        redis = FakeRedis()
        set_profile(
            {"battery": "battery_ok", "gps": "gps_health_ok"},
            redis_client=redis,
            agent_id="uav1",
        )
        set_profile(
            {"battery": "battery_critical", "gps": "gps_health_critical"},
            redis_client=redis,
            agent_id="uav2",
        )
        adapter = redis_adapter_for_injector(redis)
        manager = InjectionProfileManager()
        battery_handler = BatteryHandler(
            initial_data={"percentage": 0.5},
            profile_manager=manager,
            redis_client=adapter,
        )
        gps_handler = GPSHealthHandler(
            initial_data={"fix_type": 3, "satellites_visible": 14},
            enable_variation=False,
            profile_manager=manager,
            redis_client=adapter,
        )
        out_battery_uav1 = battery_handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        out_battery_uav2 = battery_handler.generate_update(
            agent_id="uav2",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        out_gps_uav1 = gps_handler.generate_update(
            agent_id="uav1",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        out_gps_uav2 = gps_handler.generate_update(
            agent_id="uav2",
            current_time=0.0,
            current_state={},
            elapsed_time=0.0,
        )
        assert out_battery_uav1["percentage"] == 0.85
        assert out_battery_uav2["percentage"] == 0.15
        assert out_gps_uav1["fix_type"] == 3
        assert out_gps_uav1["satellites_visible"] == 14
        assert out_gps_uav2["fix_type"] == 1
        assert out_gps_uav2["satellites_visible"] == 2
