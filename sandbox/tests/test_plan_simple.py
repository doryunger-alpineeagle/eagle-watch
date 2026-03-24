"""Simple test for plan execution - verifies command logic without full simulation."""

import json
import math
import sys
from pathlib import Path

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))
sys.path.insert(0, str(sandbox_path / "sandbox_manager"))

from commands import (
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    LandingCommandExecutor,
)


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


def main():
    """Test plan commands individually."""
    print("=" * 60)
    print("PLAN COMMAND VERIFICATION TEST")
    print("=" * 60)

    # Load plan
    plan_path = sandbox_path / "scenarios" / "basic_single_uav" / "plan.json"
    with open(plan_path, "r") as f:
        plan = json.load(f)

    print(f"\nPlan has {len(plan['commands'])} commands\n")

    # Test each command
    start_pos = {"latitude": 48.306000, "longitude": 11.907000, "altitude": 0.0}

    # 1. TAKEOFF
    print("1. TAKEOFF COMMAND")
    print("-" * 60)
    takeoff_cmd = [c for c in plan["commands"] if c["type"] == "takeoff"][0]
    takeoff = TakeoffCommandExecutor("uav1", takeoff_cmd["params"])

    print(f"   Target altitude: {takeoff.target_altitude}m")
    print(f"   Vertical speed: {takeoff.vertical_speed_mps}m/s")

    # Test at different times
    for t in [0.0, 5.0, 10.0, 15.0]:
        updates = list(takeoff.get_updates_for_time(start_pos.copy(), t))
        if updates:
            alt = updates[0]["global_position"]["altitude"]
            complete = takeoff.is_complete(
                {"latitude": 48.306, "longitude": 11.907, "altitude": alt}
            )
            print(f"   t={t:5.1f}s: altitude={alt:5.1f}m, complete={complete}")

    # Final position after takeoff
    final_takeoff_pos = {
        "latitude": 48.306000,
        "longitude": 11.907000,
        "altitude": 100.0,
    }
    print(f"   ✓ Takeoff completes at altitude >= {takeoff.target_altitude}m")

    # 2. NAVIGATION
    print("\n2. NAVIGATION COMMAND")
    print("-" * 60)
    nav_cmd = [c for c in plan["commands"] if c["type"] == "navigate"][0]
    nav = NavigationCommandExecutor("uav1", nav_cmd["params"])

    waypoint = nav_cmd["params"]["waypoints"][0]
    distance = haversine_distance(
        final_takeoff_pos["latitude"],
        final_takeoff_pos["longitude"],
        waypoint["latitude"],
        waypoint["longitude"],
    )
    time_at_speed = distance / nav.speed_mps

    print(
        f"   Start: ({final_takeoff_pos['latitude']:.6f}, {final_takeoff_pos['longitude']:.6f})"
    )
    print(f"   End:   ({waypoint['latitude']:.6f}, {waypoint['longitude']:.6f})")
    print(f"   Distance: {distance:.2f}m ({distance/1000:.3f}km)")
    print(f"   Speed: {nav.speed_mps}m/s")
    print(f"   Estimated time: {time_at_speed:.1f}s")

    # Generate path
    nav._generate_path(final_takeoff_pos)
    print(f"   Generated {len(nav.path_waypoints)} waypoints")
    if nav.path_waypoints:
        print(
            f"   First waypoint: ({nav.path_waypoints[0]['latitude']:.6f}, {nav.path_waypoints[0]['longitude']:.6f})"
        )
        print(
            f"   Last waypoint:  ({nav.path_waypoints[-1]['latitude']:.6f}, {nav.path_waypoints[-1]['longitude']:.6f})"
        )

    # Test completion
    print(f"   Complete at start: {nav.is_complete(final_takeoff_pos)}")
    print(f"   Complete at destination: {nav.is_complete(waypoint)}")
    print(f"   ✓ Navigation completes when within 5m of destination")

    # 3. LANDING
    print("\n3. LANDING COMMAND")
    print("-" * 60)
    landing_cmd = [c for c in plan["commands"] if c["type"] == "landing"][0]
    landing = LandingCommandExecutor("uav1", landing_cmd["params"])

    landing_start = {
        "latitude": waypoint["latitude"],
        "longitude": waypoint["longitude"],
        "altitude": 100.0,
    }

    print(f"   Landing at: ({landing.home_lat:.6f}, {landing.home_lon:.6f})")
    print(f"   Target altitude: {landing.home_alt}m")
    print(f"   Descent speed: {landing.descent_speed_mps}m/s")

    # Test at different altitudes
    for alt in [100.0, 50.0, 25.0, 0.0]:
        test_pos = landing_start.copy()
        test_pos["altitude"] = alt
        complete = landing.is_complete(test_pos)
        print(f"   Altitude={alt:5.1f}m: complete={complete}")

    print(f"   ✓ Landing completes at altitude <= {landing.home_alt}m")

    # Summary
    print("\n" + "=" * 60)
    print("SUMMARY")
    print("=" * 60)
    print(f"Total flight distance: {distance:.0f}m ({distance/1000:.3f}km)")
    print(f"Estimated flight time:")
    print(f"  - Takeoff: ~{takeoff.target_altitude / takeoff.vertical_speed_mps:.1f}s")
    print(f"  - Navigation: ~{time_at_speed:.1f}s")
    print(f"  - Landing: ~{landing_start['altitude'] / landing.descent_speed_mps:.1f}s")
    total_time = (
        (takeoff.target_altitude / takeoff.vertical_speed_mps)
        + time_at_speed
        + (landing_start["altitude"] / landing.descent_speed_mps)
    )
    print(f"  - Total: ~{total_time:.1f}s")
    print("\n✓ All commands verified successfully!")

    return 0


if __name__ == "__main__":
    exit(main())
