"""Test plan execution with condition-based completion."""

import json
import math
import sys
import time
from pathlib import Path
from typing import Any, Dict, List
from unittest.mock import MagicMock

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))
sys.path.insert(0, str(sandbox_path / "sandbox_manager"))

from plan_player import PlanPlayer
from commands import (
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    LandingCommandExecutor,
)


class MockRedisClient:
    """Mock Redis client for testing."""

    def __init__(self):
        self.data = {}
        self.hash_data = {}
        self.update_history = []

    def set_key(self, key: str, value: any) -> None:
        """Set a key."""
        self.data[key] = value
        self.update_history.append(("set_key", key, value))

    def get_key(self, key: str) -> any:
        """Get a key."""
        return self.data.get(key)

    def set_hash(self, hash_name: str, hash_data: dict) -> None:
        """Set a hash."""
        self.hash_data[hash_name] = hash_data
        self.update_history.append(("set_hash", hash_name, hash_data))

    def set_hash_field(self, hash_name: str, field: str, value: any) -> None:
        """Set a hash field."""
        if hash_name not in self.hash_data:
            self.hash_data[hash_name] = {}
        self.hash_data[hash_name][field] = value
        self.update_history.append(("set_hash_field", hash_name, field, value))

    def inject_initial_state(self, state: dict) -> None:
        """Inject initial state."""
        for key, value in state.get("keys", {}).items():
            self.set_key(key, value)
        for hash_name, hash_data in state.get("hashes", {}).items():
            for field, value in hash_data.items():
                self.set_hash_field(hash_name, field, value)
        for agent_id, agent_data in state.get("agents", {}).items():
            for data_type, data in agent_data.items():
                self.set_key(f"{agent_id}_{data_type}", data)


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two lat/lon points in meters."""
    R = 6371000
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def test_plan_execution():
    """Test complete plan execution with all commands."""
    print("=" * 60)
    print("PLAN EXECUTION TEST")
    print("=" * 60)

    # Load plan
    plan_path = sandbox_path / "scenarios" / "basic_single_uav" / "plan.json"
    assert plan_path.exists(), f"Plan file not found: {plan_path}"
    with open(plan_path, "r") as f:
        plan = json.load(f)

    # Load initial state
    initial_state_path = (
        sandbox_path / "scenarios" / "basic_single_uav" / "initial_state.json"
    )
    with open(initial_state_path, "r") as f:
        initial_state = json.load(f)

    print(f"\nLoaded plan with {len(plan['commands'])} commands:")
    for i, cmd in enumerate(plan["commands"]):
        params = cmd.get("params", {})
        if cmd["type"] == "takeoff":
            print(
                f"  {i+1}. {cmd['type']} - target: {params.get('target_altitude', 0)}m at {params.get('vertical_speed_mps', 0)}m/s"
            )
        elif cmd["type"] == "navigate":
            waypoints = params.get("waypoints", [])
            print(
                f"  {i+1}. {cmd['type']} - {len(waypoints)} waypoint(s) at {params.get('speed_mps', 0)}m/s"
            )
            if waypoints:
                wp = waypoints[0]
                start_lat = initial_state["agents"]["uav1"]["global_position"][
                    "latitude"
                ]
                start_lon = initial_state["agents"]["uav1"]["global_position"][
                    "longitude"
                ]
                dist = haversine_distance(
                    start_lat, start_lon, wp["latitude"], wp["longitude"]
                )
                print(
                    f"      Distance: {dist:.0f}m ({dist/1000:.3f}km), estimated time: {dist/params.get('speed_mps', 12):.1f}s"
                )
        elif cmd["type"] == "landing":
            print(
                f"  {i+1}. {cmd['type']} - to ({params.get('home_lat', 0)}, {params.get('home_lon', 0)}) at {params.get('descent_speed_mps', 0)}m/s"
            )

    # Create mock Redis and plan player
    redis_client = MockRedisClient()
    plan_player = PlanPlayer(redis_client, update_interval=0.05)

    plan_player.load_plan(plan)
    plan_player.start(initial_state)

    # Track execution
    positions = []
    command_states = []
    max_simulation_time = 300.0  # 5 minutes max
    simulation_step = 0.1
    current_time = 0.0

    print("\n" + "=" * 60)
    print("EXECUTING PLAN")
    print("=" * 60)

    start_wall_time = time.time()
    last_log_time = 0.0
    log_interval = 5.0  # Log every 5 seconds

    while current_time < max_simulation_time and plan_player._running:
        # Trigger update
        plan_player._update_redis_keys()

        # Track current state
        if "uav1" in plan_player._current_position:
            pos = plan_player._current_position["uav1"]
            positions.append(
                (current_time, pos["latitude"], pos["longitude"], pos["altitude"])
            )

        # Track command state
        if plan_player._current_command_executor:
            cmd_type = plan["commands"][plan_player._current_command_index].get("type")
            current_alt = (
                pos["altitude"] if "uav1" in plan_player._current_position else 0.0
            )
            command_states.append(
                (
                    current_time,
                    plan_player._current_command_index,
                    cmd_type,
                    current_alt,
                )
            )

            # Log progress periodically
            if current_time - last_log_time >= log_interval:
                if cmd_type == "takeoff":
                    print(
                        f"[{current_time:6.1f}s] {cmd_type.upper()}: altitude={current_alt:.1f}m"
                    )
                elif cmd_type == "navigate":
                    if len(positions) > 1:
                        prev_pos = (
                            positions[-10] if len(positions) > 10 else positions[0]
                        )
                        dist_traveled = haversine_distance(
                            prev_pos[1], prev_pos[2], pos["latitude"], pos["longitude"]
                        )
                        print(
                            f"[{current_time:6.1f}s] {cmd_type.upper()}: pos=({pos['latitude']:.6f}, {pos['longitude']:.6f}), alt={current_alt:.1f}m"
                        )
                elif cmd_type == "landing":
                    print(
                        f"[{current_time:6.1f}s] {cmd_type.upper()}: altitude={current_alt:.1f}m"
                    )
                last_log_time = current_time

        # Check for command transitions
        if len(command_states) > 1:
            prev_state = command_states[-2]
            curr_state = command_states[-1]
            if prev_state[1] != curr_state[1]:
                prev_pos = positions[-1] if positions else None
                print(
                    f"\n[{current_time:6.1f}s] ✓ Command {prev_state[1]+1} ({prev_state[2]}) COMPLETED"
                )
                if prev_pos:
                    print(
                        f"         Final position: ({prev_pos[1]:.6f}, {prev_pos[2]:.6f}, {prev_pos[3]:.1f}m)"
                    )
                print(
                    f"         → Starting Command {curr_state[1]+1} ({curr_state[2]})"
                )

        current_time += simulation_step
        # No sleep needed for simulation - we're just tracking state

        # Check if all commands completed
        if plan_player._current_command_index >= len(plan["commands"]):
            final_pos = positions[-1] if positions else None
            print(f"\n[{current_time:6.1f}s] ✓ All commands completed!")
            if final_pos:
                print(
                    f"         Final position: ({final_pos[1]:.6f}, {final_pos[2]:.6f}, {final_pos[3]:.1f}m)"
                )
            break

    plan_player.stop()
    elapsed_wall_time = time.time() - start_wall_time

    print("\n" + "=" * 60)
    print("EXECUTION RESULTS")
    print("=" * 60)

    # Analyze results
    assert len(positions) > 0, "No positions were tracked"

    print(f"\nExecution Summary:")
    print(f"  Total simulation time: {current_time:.1f}s")
    print(f"  Wall clock time: {elapsed_wall_time:.1f}s")
    print(f"  Position updates: {len(positions)}")

    # Verify takeoff
    print(f"\n1. TAKEOFF VERIFICATION:")
    takeoff_positions = [p for p in positions if p[0] < 20.0]
    if takeoff_positions:
        start_alt = takeoff_positions[0][3]
        max_alt = max(p[3] for p in takeoff_positions)
        print(f"   Start altitude: {start_alt:.1f}m")
        print(f"   Max altitude: {max_alt:.1f}m")
        assert max_alt >= 99.0, f"Takeoff should reach ~100m, got {max_alt:.1f}m"
        print(f"   ✓ Takeoff reached target altitude")

    # Verify navigation
    print(f"\n2. NAVIGATION VERIFICATION:")
    nav_start_time = 10.0
    nav_end_time = 200.0
    nav_positions = [p for p in positions if nav_start_time <= p[0] <= nav_end_time]
    if nav_positions:
        nav_start = nav_positions[0]
        nav_end = nav_positions[-1]
        nav_distance = haversine_distance(
            nav_start[1], nav_start[2], nav_end[1], nav_end[2]
        )
        print(f"   Start: ({nav_start[1]:.6f}, {nav_start[2]:.6f})")
        print(f"   End: ({nav_end[1]:.6f}, {nav_end[2]:.6f})")
        print(f"   Distance traveled: {nav_distance:.0f}m")
        assert (
            nav_distance > 1800
        ), f"Navigation should cover ~2000m, got {nav_distance:.0f}m"
        print(f"   ✓ Navigation covered expected distance")

    # Verify landing
    print(f"\n3. LANDING VERIFICATION:")
    landing_positions = [p for p in positions if p[0] > 180.0]
    if landing_positions:
        land_start_alt = landing_positions[0][3]
        land_end_alt = landing_positions[-1][3]
        print(f"   Start altitude: {land_start_alt:.1f}m")
        print(f"   End altitude: {land_end_alt:.1f}m")
        assert land_end_alt <= 1.0, f"Landing should reach ~0m, got {land_end_alt:.1f}m"
        print(f"   ✓ Landing reached ground level")

    # Verify waypoint injection
    print(f"\n4. WAYPOINT INJECTION VERIFICATION:")
    waypoint_keys = [k for k in redis_client.data.keys() if "global_position" in k]
    print(f"   Redis keys with position data: {len(waypoint_keys)}")
    if "uav1_global_position" in redis_client.data:
        final_pos = redis_client.data["uav1_global_position"]
        print(
            f"   Final position in Redis: ({final_pos['latitude']:.6f}, {final_pos['longitude']:.6f}, {final_pos['altitude']:.1f}m)"
        )
    assert len(waypoint_keys) > 0, "No waypoints were injected to Redis"
    print(f"   ✓ Waypoints were injected to Redis")

    # Verify command sequence
    print(f"\n5. COMMAND SEQUENCE VERIFICATION:")
    unique_commands = set(cmd[2] for cmd in command_states)
    print(f"   Commands executed: {sorted(unique_commands)}")
    assert "takeoff" in unique_commands, "Takeoff command should be executed"
    assert "navigate" in unique_commands, "Navigation command should be executed"
    assert "landing" in unique_commands, "Landing command should be executed"
    print(f"   ✓ All commands executed in sequence")

    print("\n" + "=" * 60)
    print("ALL TESTS PASSED ✓")
    print("=" * 60)

    return True


def main():
    """Run plan execution test."""
    try:
        test_plan_execution()
        return 0
    except AssertionError as e:
        print(f"\n✗ TEST FAILED: {e}")
        import traceback

        traceback.print_exc()
        return 1
    except Exception as e:
        print(f"\n✗ ERROR: {e}")
        import traceback

        traceback.print_exc()
        return 1


if __name__ == "__main__":
    exit(main())
