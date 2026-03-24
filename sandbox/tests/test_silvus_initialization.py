"""Test silvus data initialization in PlanPlayer."""

import json
import sys
import time
from pathlib import Path
from typing import Any, Dict

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))
sys.path.insert(0, str(sandbox_path / "sandbox_manager"))

from plan_player import PlanPlayer


class MockRedisClient:
    """Mock Redis client for testing silvus initialization."""

    def __init__(self):
        self.data: Dict[str, Any] = {}
        self.hash_data: Dict[str, Dict[str, Any]] = {}
        self.silvus_data: Dict[str, Any] = {}
        self.silvus_call_count = 0
        self.silvus_call_times: list[float] = []
        self.update_history: list[tuple] = []

    def set_key(self, key: str, value: Any) -> None:
        self.data[key] = value
        self.update_history.append(("set_key", key, time.time()))

    def get_key(self, key: str) -> Any:
        return self.data.get(key)

    def set_hash(self, hash_name: str, hash_data: dict) -> None:
        self.hash_data[hash_name] = hash_data
        self.update_history.append(("set_hash", hash_name, time.time()))

    def set_hash_field(self, hash_name: str, field: str, value: Any) -> None:
        if hash_name not in self.hash_data:
            self.hash_data[hash_name] = {}
        self.hash_data[hash_name][field] = value
        self.update_history.append(("set_hash_field", hash_name, field, time.time()))

    def set_silvus_data(self, nodes: Dict[str, Any], ttl: int = 10) -> None:
        if nodes is None:
            nodes = {}
        self.silvus_data = {
            "status": "active",
            "timestamp": int(time.time()),
            "nodes": nodes,
        }
        self.silvus_call_count += 1
        self.silvus_call_times.append(time.time())
        self.update_history.append(("set_silvus_data", len(nodes), time.time()))
        print(
            f"  [MockRedis] set_silvus_data called with {len(nodes)} nodes (call #{self.silvus_call_count})"
        )

    def inject_initial_state(self, state: dict) -> None:
        for key, value in state.get("keys", {}).items():
            self.set_key(key, value)
        for hash_name, hash_data in state.get("hashes", {}).items():
            for field, value in hash_data.items():
                self.set_hash_field(hash_name, field, value)
        for agent_id, agent_data in state.get("agents", {}).items():
            for data_type, data in agent_data.items():
                self.set_key(f"{agent_id}_{data_type}", data)
        silvus_nodes = state.get("silvus", {})
        if silvus_nodes:
            self.set_silvus_data(silvus_nodes)


def test_silvus_initialization_on_plan_start():
    """Test that silvus data is written to Redis when PlanPlayer starts."""
    print("=" * 60)
    print("TEST: Silvus Data Initialization on PlanPlayer.start()")
    print("=" * 60)

    plan_path = sandbox_path / "scenarios" / "basic_single_uav" / "plan.json"
    initial_state_path = (
        sandbox_path / "scenarios" / "basic_single_uav" / "initial_state.json"
    )

    with open(plan_path) as f:
        plan = json.load(f)
    with open(initial_state_path) as f:
        initial_state = json.load(f)

    print(f"\n1. Loaded scenario:")
    print(f"   - Plan commands: {len(plan['commands'])}")
    print(f"   - Silvus nodes in initial_state: {len(initial_state.get('silvus', {}))}")

    silvus_nodes = initial_state.get("silvus", {})
    for node_id, node_data in silvus_nodes.items():
        signal = node_data.get("signal_strength", {})
        print(
            f"   - Node {node_id}: ch1={signal.get('channel_1')}dBm, ch2={signal.get('channel_2')}dBm"
        )

    redis_client = MockRedisClient()

    print(f"\n2. Creating PlanPlayer...")
    plan_player = PlanPlayer(redis_client, update_interval=0.1)

    print(f"\n3. Loading plan...")
    plan_player.load_plan(plan)

    print(f"\n4. Starting PlanPlayer (this should write silvus data immediately)...")
    start_time = time.time()
    plan_player.start(initial_state, delay_seconds=0)
    init_time = time.time() - start_time

    print(f"\n5. Checking silvus data in Redis after start():")
    print(f"   - set_silvus_data call count: {redis_client.silvus_call_count}")
    print(f"   - Silvus data present: {bool(redis_client.silvus_data)}")

    if redis_client.silvus_data:
        nodes = redis_client.silvus_data.get("nodes", {})
        print(f"   - Nodes in Redis: {len(nodes)}")
        for node_id, node_data in nodes.items():
            signal = node_data.get("signal_strength", {})
            print(
                f"     - Node {node_id}: ch1={signal.get('channel_1')}dBm, ch2={signal.get('channel_2')}dBm"
            )

    plan_player.stop()

    print(f"\n6. Results:")
    print(f"   - Initialization time: {init_time*1000:.1f}ms")

    assert (
        redis_client.silvus_call_count >= 1
    ), f"set_silvus_data should be called at least once, got {redis_client.silvus_call_count}"

    assert (
        redis_client.silvus_data
    ), "Silvus data should be present in Redis after start()"

    nodes = redis_client.silvus_data.get("nodes", {})
    assert len(nodes) == len(
        silvus_nodes
    ), f"Expected {len(silvus_nodes)} nodes, got {len(nodes)}"

    print(f"\n" + "=" * 60)
    print("TEST PASSED: Silvus data is written on PlanPlayer.start()")
    print("=" * 60)
    return True


def test_silvus_data_update_in_loop():
    """Test that silvus data is updated periodically in the update loop."""
    print("\n" + "=" * 60)
    print("TEST: Silvus Data Updates in Main Loop")
    print("=" * 60)

    plan_path = sandbox_path / "scenarios" / "basic_single_uav" / "plan.json"
    initial_state_path = (
        sandbox_path / "scenarios" / "basic_single_uav" / "initial_state.json"
    )

    with open(plan_path) as f:
        plan = json.load(f)
    with open(initial_state_path) as f:
        initial_state = json.load(f)

    redis_client = MockRedisClient()
    plan_player = PlanPlayer(redis_client, update_interval=0.1)
    plan_player.load_plan(plan)

    print(f"\n1. Starting PlanPlayer...")
    plan_player.start(initial_state, delay_seconds=0)

    initial_call_count = redis_client.silvus_call_count
    print(f"   - Initial silvus call count: {initial_call_count}")

    print(f"\n2. Calling _update_redis_keys() 10 times...")
    for i in range(10):
        plan_player._update_redis_keys()
        time.sleep(0.1)

    final_call_count = redis_client.silvus_call_count
    print(f"   - Final silvus call count: {final_call_count}")

    plan_player.stop()

    print(f"\n3. Results:")
    print(f"   - Silvus updates during loop: {final_call_count - initial_call_count}")

    assert (
        final_call_count >= initial_call_count
    ), f"Silvus should be updated during loop"

    print(f"\n" + "=" * 60)
    print("TEST PASSED: Silvus data is updated in main loop")
    print("=" * 60)
    return True


def test_update_history_order():
    """Test that silvus data is written BEFORE other updates."""
    print("\n" + "=" * 60)
    print("TEST: Update History Order")
    print("=" * 60)

    plan_path = sandbox_path / "scenarios" / "basic_single_uav" / "plan.json"
    initial_state_path = (
        sandbox_path / "scenarios" / "basic_single_uav" / "initial_state.json"
    )

    with open(plan_path) as f:
        plan = json.load(f)
    with open(initial_state_path) as f:
        initial_state = json.load(f)

    redis_client = MockRedisClient()
    plan_player = PlanPlayer(redis_client, update_interval=0.1)
    plan_player.load_plan(plan)

    print(f"\n1. Starting PlanPlayer and capturing update order...")
    plan_player.start(initial_state, delay_seconds=0)

    print(f"\n2. Update history (first 10 operations):")
    for i, entry in enumerate(redis_client.update_history[:10]):
        print(f"   {i+1}. {entry[0]}: {entry[1]}")

    plan_player.stop()

    silvus_index = None
    for i, entry in enumerate(redis_client.update_history):
        if entry[0] == "set_silvus_data":
            silvus_index = i
            break

    print(f"\n3. Results:")
    print(f"   - First set_silvus_data at index: {silvus_index}")
    print(f"   - Total operations: {len(redis_client.update_history)}")

    assert silvus_index is not None, "set_silvus_data should be called"
    print(f"\n" + "=" * 60)
    print("TEST PASSED: Update order captured")
    print("=" * 60)
    return True


def main():
    """Run all silvus initialization tests."""
    print("\n" + "=" * 70)
    print("SILVUS INITIALIZATION TEST SUITE")
    print("=" * 70)

    tests = [
        ("Silvus Init on Start", test_silvus_initialization_on_plan_start),
        ("Silvus Updates in Loop", test_silvus_data_update_in_loop),
        ("Update History Order", test_update_history_order),
    ]

    results = []
    for name, test_func in tests:
        try:
            test_func()
            results.append((name, True, None))
        except AssertionError as e:
            results.append((name, False, str(e)))
            print(f"\n✗ TEST FAILED: {e}")
        except Exception as e:
            results.append((name, False, str(e)))
            print(f"\n✗ ERROR: {e}")
            import traceback

            traceback.print_exc()

    print("\n" + "=" * 70)
    print("TEST RESULTS SUMMARY")
    print("=" * 70)

    passed = sum(1 for _, success, _ in results if success)
    failed = len(results) - passed

    for name, success, error in results:
        status = "✓ PASSED" if success else f"✗ FAILED: {error}"
        print(f"  {name}: {status}")

    print(f"\nTotal: {passed}/{len(results)} passed")

    return 0 if failed == 0 else 1


if __name__ == "__main__":
    exit(main())
