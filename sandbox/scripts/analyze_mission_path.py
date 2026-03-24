#!/usr/bin/env python3
"""
Analyze mission path to understand why we get specific shapes.
Breaks down each command and explains the geometry.
"""

import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

sandbox_manager_dir = Path(__file__).parent.parent / "sandbox_manager"
if str(sandbox_manager_dir) not in sys.path:
    sys.path.insert(0, str(sandbox_manager_dir))

commands_path = Path(__file__).parent.parent / "commands"
if str(commands_path) not in sys.path:
    sys.path.insert(0, str(commands_path.parent))

from plan_processor import insert_transition_commands, populate_transition_params
from commands import (
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    LandingCommandExecutor,
    TransitionCommandExecutor,
)


def calculate_distance_meters(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """Calculate distance between two points in meters."""
    R = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def calculate_bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate bearing from point 1 to point 2 in degrees."""
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    dlon_rad = math.radians(lon2 - lon1)
    east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
    north_comp = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
        lat1_rad
    ) * math.cos(lat2_rad) * math.cos(dlon_rad)
    bearing_rad = math.atan2(east_comp, north_comp)
    bearing = math.degrees(bearing_rad)
    return (bearing + 360) % 360


def analyze_command(
    command_def: Dict[str, Any],
    start_position: Dict[str, float],
    initial_yaw: Optional[float],
    cmd_idx: int,
    plan_commands: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Analyze a single command and return detailed information."""
    command_type = command_def.get("type")
    command_id = command_def.get("id", cmd_idx + 1)
    agent_id = command_def.get("agent_id")
    params = command_def.get("params", {})

    analysis = {
        "command_id": command_id,
        "command_type": command_type,
        "start_position": start_position.copy(),
        "initial_yaw": initial_yaw,
    }

    try:
        if command_type == "transition":
            params = populate_transition_params(
                command_def, start_position, initial_yaw, cmd_idx, plan_commands
            )
            if params:
                analysis["transition_params"] = {
                    "start_heading": params.get("start_heading"),
                    "end_heading": params.get("end_heading"),
                    "start_position": params.get("start_position"),
                    "end_position": params.get("end_position"),
                    "min_spacing_m": params.get("min_spacing_m"),
                    "min_turn_radius": params.get("min_turn_radius"),
                }
                if params.get("start_position") and params.get("end_position"):
                    dist = calculate_distance_meters(
                        params["start_position"]["latitude"],
                        params["start_position"]["longitude"],
                        params["end_position"]["latitude"],
                        params["end_position"]["longitude"],
                    )
                    heading_diff = abs(
                        (
                            params.get("end_heading", 0)
                            - params.get("start_heading", 0)
                            + 180
                        )
                        % 360
                        - 180
                    )
                    analysis["transition_geometry"] = {
                        "distance": dist,
                        "heading_difference": heading_diff,
                    }
                executor = TransitionCommandExecutor(agent_id, params)
            else:
                analysis["error"] = "Could not populate transition params"
                return analysis
        elif command_type == "takeoff":
            executor = TakeoffCommandExecutor(agent_id, params)
        elif command_type == "navigate":
            executor = NavigationCommandExecutor(agent_id, params)
            analysis["navigate_params"] = {
                "waypoints": params.get("waypoints", []),
            }
        elif command_type == "landing":
            executor = LandingCommandExecutor(agent_id, params)
        else:
            analysis["error"] = f"Unknown command type: {command_type}"
            return analysis

        executor.initialize_waypoints(start_position, initial_yaw=initial_yaw)
        waypoints = executor.waypoints

        if waypoints:
            analysis["num_waypoints"] = len(waypoints)
            first_wp = waypoints[0].get("global_position", {})
            last_wp = waypoints[-1].get("global_position", {})
            if first_wp and last_wp:
                analysis["end_position"] = {
                    "latitude": last_wp["latitude"],
                    "longitude": last_wp["longitude"],
                    "altitude": last_wp.get("altitude", 0.0),
                }
                if len(waypoints) >= 2:
                    final_yaw = None
                    if hasattr(executor, "get_final_direction"):
                        final_yaw = executor.get_final_direction()
                    if final_yaw is None and len(waypoints) >= 2:
                        prev_wp = waypoints[-2].get("global_position", {})
                        if prev_wp:
                            final_yaw = calculate_bearing(
                                prev_wp["latitude"],
                                prev_wp["longitude"],
                                last_wp["latitude"],
                                last_wp["longitude"],
                            )
                    analysis["final_yaw"] = final_yaw

                    total_distance = 0.0
                    for i in range(len(waypoints) - 1):
                        wp1 = waypoints[i].get("global_position", {})
                        wp2 = waypoints[i + 1].get("global_position", {})
                        if wp1 and wp2:
                            total_distance += calculate_distance_meters(
                                wp1["latitude"],
                                wp1["longitude"],
                                wp2["latitude"],
                                wp2["longitude"],
                            )
                    analysis["total_path_distance"] = total_distance

                    if command_type == "navigate":
                        analysis["path_type"] = "STRAIGHT"
                    elif command_type == "transition":
                        analysis["path_type"] = "TRANSITION_ARC"
                    else:
                        analysis["path_type"] = command_type.upper()
        else:
            analysis["error"] = "No waypoints generated"

    except Exception as e:
        analysis["error"] = str(e)
        import traceback

        analysis["traceback"] = traceback.format_exc()

    return analysis


def main():
    """Main analysis function."""
    import argparse

    parser = argparse.ArgumentParser(description="Analyze mission path geometry")
    parser.add_argument(
        "--scenario",
        type=str,
        default="basic_single_uav",
        help="Scenario name (default: basic_single_uav)",
    )
    args = parser.parse_args()

    scenarios_dir = Path(__file__).parent.parent / "scenarios"
    scenario_path = scenarios_dir / args.scenario

    plan_file = scenario_path / "plan.json"
    initial_state_file = scenario_path / "initial_state.json"

    with open(plan_file, "r") as f:
        plan = json.load(f)

    with open(initial_state_file, "r") as f:
        initial_state = json.load(f)

    commands = plan.get("commands", [])
    plan_commands = insert_transition_commands(commands)

    agents = initial_state.get("agents", {})
    agent_id = plan_commands[0].get("agent_id") if plan_commands else "uav1"
    agent_data = agents.get(agent_id, {})

    if "global_position" in agent_data:
        pos = agent_data["global_position"]
    elif (
        "agent_status" in agent_data and "global_position" in agent_data["agent_status"]
    ):
        pos = agent_data["agent_status"]["global_position"]
    else:
        pos = {"latitude": 48.306000, "longitude": 11.907000, "altitude": 0.0}

    start_position = {
        "latitude": pos.get("latitude", 0.0),
        "longitude": pos.get("longitude", 0.0),
        "altitude": pos.get("altitude", 0.0),
    }

    if "imu_data" in agent_data and "yaw" in agent_data["imu_data"]:
        initial_yaw = float(agent_data["imu_data"]["yaw"])
    elif (
        "agent_status" in agent_data
        and "imu_data" in agent_data["agent_status"]
        and "yaw" in agent_data["agent_status"]["imu_data"]
    ):
        initial_yaw = float(agent_data["agent_status"]["imu_data"]["yaw"])
    else:
        initial_yaw = None

    print("=" * 80)
    print("MISSION PATH ANALYSIS")
    print("=" * 80)
    print(f"\nOriginal commands: {len(commands)}")
    print(f"Commands with transitions: {len(plan_commands)}")
    print(
        f"Starting position: ({start_position['latitude']:.6f}, {start_position['longitude']:.6f})"
    )
    print(f"Initial yaw: {initial_yaw}°" if initial_yaw else "Initial yaw: None")
    print("\n" + "=" * 80)

    current_position = start_position.copy()
    current_yaw = initial_yaw

    for cmd_idx, command_def in enumerate(plan_commands):
        command_id = command_def.get("id", cmd_idx + 1)
        command_type = command_def.get("type")

        print(f"\n{'='*80}")
        print(
            f"COMMAND {cmd_idx + 1}/{len(plan_commands)}: ID {command_id} ({command_type.upper()})"
        )
        print(f"{'='*80}")

        analysis = analyze_command(
            command_def, current_position, current_yaw, cmd_idx, plan_commands
        )

        if "error" in analysis:
            print(f"❌ ERROR: {analysis['error']}")
            if "traceback" in analysis:
                print(f"\nTraceback:\n{analysis['traceback']}")
            continue

        print(
            f"Start position: ({analysis['start_position']['latitude']:.6f}, {analysis['start_position']['longitude']:.6f})"
        )
        print(
            f"Initial yaw: {analysis['initial_yaw']}°"
            if analysis["initial_yaw"]
            else "Initial yaw: None"
        )

        if command_type == "navigate":
            nav_params = analysis.get("navigate_params", {})
            print(f"\n📋 Navigation Parameters:")
            print(f"  Path type: STRAIGHT")
            print(f"  Path type detected: {analysis.get('path_type', 'UNKNOWN')}")

        if command_type == "transition":
            trans_params = analysis.get("transition_params", {})
            trans_geom = analysis.get("transition_geometry", {})
            print(f"\n🔄 Transition Parameters:")
            print(f"  Start heading: {trans_params.get('start_heading', 0):.2f}°")
            print(f"  End heading: {trans_params.get('end_heading', 0):.2f}°")
            print(
                f"  Heading difference: {trans_geom.get('heading_difference', 0):.2f}°"
            )
            print(f"  Transition distance: {trans_geom.get('distance', 0):.2f}m")
            print(f"  Min turn radius: {trans_params.get('min_turn_radius', 0)}m")

            heading_diff = trans_geom.get("heading_difference", 0)
            distance = trans_geom.get("distance", 0)
            if distance > 0 and heading_diff > 0:
                fixed_radius = 50.0
                print(f"  Fixed turn radius: {fixed_radius}m")
                print(f"  Curvature ratio: {fixed_radius/distance:.3f}")
                arc_angle_rad = distance / fixed_radius
                print(f"  Arc angle: {math.degrees(arc_angle_rad):.2f}°")

            if trans_geom.get("heading_difference", 0) > 30:
                print(f"  ⚠️  Large heading change - this will create a sharp arc!")

        if "end_position" in analysis:
            end_pos = analysis["end_position"]
            print(
                f"\nEnd position: ({end_pos['latitude']:.6f}, {end_pos['longitude']:.6f})"
            )
            if "final_yaw" in analysis and analysis["final_yaw"] is not None:
                print(f"Final yaw: {analysis['final_yaw']:.2f}°")

        if "num_waypoints" in analysis:
            print(f"Waypoints generated: {analysis['num_waypoints']}")
            if "total_path_distance" in analysis:
                print(f"Total path distance: {analysis['total_path_distance']:.2f}m")

        current_position = analysis.get("end_position", current_position)
        current_yaw = analysis.get("final_yaw", current_yaw)

    print("\n" + "=" * 80)
    print("ANALYSIS COMPLETE")
    print("=" * 80)


if __name__ == "__main__":
    main()
