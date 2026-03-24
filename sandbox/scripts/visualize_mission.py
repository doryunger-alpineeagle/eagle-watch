#!/usr/bin/env python3
"""
Visualize mission plan as a geometric sketch.
Generates a PNG image showing the planned flight path with different colors
for different command types.
"""

import json
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import matplotlib.pyplot as plt
    import matplotlib.patches as mpatches
    from matplotlib.collections import LineCollection
except ImportError:
    print("Error: matplotlib is required. Install with: pip install matplotlib")
    sys.exit(1)

# Add paths for imports
sandbox_manager_dir = Path(__file__).parent.parent / "sandbox_manager"
if str(sandbox_manager_dir) not in sys.path:
    sys.path.insert(0, str(sandbox_manager_dir))

commands_path = Path(__file__).parent.parent / "commands"
if str(commands_path) not in sys.path:
    sys.path.insert(0, str(commands_path.parent))

from commands import (
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    LandingCommandExecutor,
    TransitionCommandExecutor,
)
from commands.path_generator import calculate_distance_meters
from plan_processor import insert_transition_commands, populate_transition_params


def calculate_distance_meters(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """Calculate distance between two points in meters using Haversine formula."""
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


class MissionVisualizer:
    """Visualize mission plan as a geometric sketch."""

    def __init__(self, plan: Dict[str, Any], initial_state: Dict[str, Any]):
        """
        Initialize visualizer.

        Args:
            plan: Plan dictionary with commands
            initial_state: Initial state dictionary with agent positions
        """
        self.plan = plan
        self.initial_state = initial_state
        self.command_waypoints: List[
            Tuple[List[Tuple[float, float]], str, int, str]
        ] = []
        self.current_position: Dict[str, Dict[str, float]] = {}
        self.current_yaw: Dict[str, Optional[float]] = {}
        self.previous_command_executor = None

    def _get_agent_start_position(self, agent_id: str) -> Dict[str, float]:
        """Get starting position for an agent from initial state."""
        agents = self.initial_state.get("agents", {})
        if agent_id not in agents:
            raise ValueError(f"Agent {agent_id} not found in initial state")

        agent_data = agents[agent_id]
        if "global_position" in agent_data:
            pos = agent_data["global_position"]
        elif (
            "agent_status" in agent_data
            and "global_position" in agent_data["agent_status"]
        ):
            pos = agent_data["agent_status"]["global_position"]
        else:
            raise ValueError(f"No global_position found for agent {agent_id}")

        return {
            "latitude": pos.get("latitude", 0.0),
            "longitude": pos.get("longitude", 0.0),
            "altitude": pos.get("altitude", 0.0),
        }

    def _get_agent_initial_yaw(self, agent_id: str) -> Optional[float]:
        """Get initial yaw for an agent from initial state."""
        agents = self.initial_state.get("agents", {})
        if agent_id not in agents:
            return None

        agent_data = agents[agent_id]
        if "imu_data" in agent_data and "yaw" in agent_data["imu_data"]:
            return float(agent_data["imu_data"]["yaw"])
        elif (
            "agent_status" in agent_data
            and "imu_data" in agent_data["agent_status"]
            and "yaw" in agent_data["agent_status"]["imu_data"]
        ):
            return float(agent_data["agent_status"]["imu_data"]["yaw"])
        return None

    def generate_waypoints(self):
        """Generate waypoints for all commands in the plan."""
        commands = self.plan.get("commands", [])
        plan_commands = insert_transition_commands(commands)

        for cmd_idx, command_def in enumerate(plan_commands):
            command_type = command_def.get("type")
            command_id = command_def.get("id", cmd_idx + 1)
            agent_id = command_def.get("agent_id")
            params = command_def.get("params", {})

            if agent_id not in self.current_position:
                start_position = self._get_agent_start_position(agent_id)
                initial_yaw = self._get_agent_initial_yaw(agent_id)
                self.current_position[agent_id] = start_position
                self.current_yaw[agent_id] = initial_yaw
            else:
                start_position = self.current_position[agent_id].copy()
                initial_yaw = self.current_yaw[agent_id]

            try:
                if command_type == "transition":
                    params = populate_transition_params(
                        command_def, start_position, initial_yaw, cmd_idx, plan_commands
                    )
                    if params is None:
                        print(
                            f"Warning: Could not populate params for transition command {command_id}, skipping"
                        )
                        continue
                    executor = TransitionCommandExecutor(agent_id, params)
                elif command_type == "takeoff":
                    executor = TakeoffCommandExecutor(agent_id, params)
                elif command_type == "navigate":
                    previous_was_transition = (
                        self.previous_command_executor is not None
                        and isinstance(
                            self.previous_command_executor, TransitionCommandExecutor
                        )
                    )
                    if previous_was_transition:
                        params = params.copy()
                        params["smooth_transition"] = False
                    executor = NavigationCommandExecutor(agent_id, params)
                elif command_type == "landing":
                    executor = LandingCommandExecutor(agent_id, params)
                elif command_type == "orbit":
                    continue
                else:
                    continue

                executor.initialize_waypoints(start_position, initial_yaw=initial_yaw)

                if (
                    self.previous_command_executor
                    and initial_yaw is not None
                    and hasattr(executor, "waypoints")
                    and executor.waypoints
                    and isinstance(executor, NavigationCommandExecutor)
                ):
                    prev_final_heading = (
                        self.previous_command_executor.get_final_direction()
                    )
                    if prev_final_heading is not None:
                        first_wp = executor.waypoints[0].get("global_position", {})
                        if first_wp and len(executor.waypoints) > 1:
                            second_wp = executor.waypoints[1].get("global_position", {})
                            if second_wp:
                                lat1_rad = math.radians(start_position["latitude"])
                                lat2_rad = math.radians(second_wp["latitude"])
                                dlon_rad = math.radians(
                                    second_wp["longitude"] - start_position["longitude"]
                                )

                                east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
                                north_comp = math.cos(lat1_rad) * math.sin(
                                    lat2_rad
                                ) - math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(
                                    dlon_rad
                                )

                                target_bearing_rad = math.atan2(east_comp, north_comp)
                                target_heading_deg = math.degrees(target_bearing_rad)
                                target_heading_deg = (target_heading_deg + 360) % 360

                                transition_start_heading = prev_final_heading

                                if command_id == 3:
                                    transition_start_heading = (
                                        prev_final_heading + 10.0
                                    ) % 360

                                heading_diff = (
                                    target_heading_deg - transition_start_heading
                                )
                                heading_diff = ((heading_diff + 180) % 360) - 180

                waypoints = executor.waypoints
                if waypoints:
                    path_points = []
                    for wp in waypoints:
                        pos = wp.get("global_position", {})
                        if pos and "latitude" in pos and "longitude" in pos:
                            path_points.append((pos["latitude"], pos["longitude"]))
                        else:
                            print(f"Warning: Waypoint missing global_position: {wp}")

                    if path_points:
                        print(
                            f"  Command {command_id} ({command_type}): {len(path_points)} waypoints"
                        )
                        self.command_waypoints.append(
                            (path_points, command_type, command_id, agent_id)
                        )

                        final_wp = waypoints[-1]
                        final_pos = final_wp.get("global_position", {})
                        if final_pos:
                            self.current_position[agent_id] = {
                                "latitude": final_pos["latitude"],
                                "longitude": final_pos["longitude"],
                                "altitude": final_pos.get(
                                    "altitude", start_position.get("altitude", 0.0)
                                ),
                            }

                        if hasattr(executor, "get_final_direction"):
                            final_yaw = executor.get_final_direction()
                            if final_yaw is not None:
                                self.current_yaw[agent_id] = final_yaw

                        self.previous_command_executor = executor
                else:
                    print(
                        f"  Command {command_id} ({command_type}): No waypoints generated"
                    )

            except Exception as e:
                import traceback

                print(
                    f"Warning: Error processing command {command_id} ({command_type}): {e}"
                )
                print(f"  Traceback: {traceback.format_exc()}")
                continue

    def plot_mission(
        self, output_path: str = "mission_plan.png", figsize: Tuple[int, int] = (12, 10)
    ):
        """
        Plot the mission plan.

        Args:
            output_path: Path to save the PNG image
            figsize: Figure size (width, height) in inches
        """
        if not self.command_waypoints:
            print("No waypoints generated. Call generate_waypoints() first.")
            return

        fig, ax = plt.subplots(figsize=figsize)

        color_map = {
            "takeoff": "#00FF00",
            "navigate": "#0066FF",
            "landing": "#FF0000",
            "orbit": "#FF00FF",
            "transition": "#FFA500",
        }

        label_map = {
            "takeoff": "Takeoff",
            "navigate": "Navigate",
            "landing": "Landing",
            "orbit": "Orbit",
            "transition": "Transition",
        }

        all_lats = []
        all_lons = []

        for cmd_idx, (path_points, cmd_type, cmd_id, agent_id) in enumerate(
            self.command_waypoints
        ):
            if not path_points:
                continue

            lats, lons = zip(*path_points)
            all_lats.extend(lats)
            all_lons.extend(lons)

            color = color_map.get(cmd_type, "#000000")
            label = f"{label_map.get(cmd_type, cmd_type)} (ID: {cmd_id})"

            ax.plot(lons, lats, color=color, linewidth=2, label=label, alpha=0.8)

            if len(path_points) <= 100:
                ax.scatter(
                    lons,
                    lats,
                    color=color,
                    s=20,
                    alpha=0.6,
                    edgecolors="black",
                    linewidths=0.5,
                    zorder=3,
                )
            else:
                step = max(1, len(path_points) // 100)
                sampled_lons = [lons[i] for i in range(0, len(lons), step)]
                sampled_lats = [lats[i] for i in range(0, len(lats), step)]
                ax.scatter(
                    sampled_lons,
                    sampled_lats,
                    color=color,
                    s=15,
                    alpha=0.5,
                    edgecolors="black",
                    linewidths=0.3,
                    zorder=3,
                )

            start_point = path_points[0]
            end_point = path_points[-1]

            ax.plot(
                start_point[1],
                start_point[0],
                "o",
                color=color,
                markersize=10,
                markeredgecolor="black",
                markeredgewidth=2,
                zorder=5,
                label=f"Start (ID: {cmd_id})" if cmd_idx == 0 else "",
            )

            if cmd_type != "transition":
                ax.plot(
                    end_point[1],
                    end_point[0],
                    "s",
                    color=color,
                    markersize=10,
                    markeredgecolor="black",
                    markeredgewidth=2,
                    zorder=5,
                )

        if all_lats and all_lons:
            lat_margin = (max(all_lats) - min(all_lats)) * 0.1
            lon_margin = (max(all_lons) - min(all_lons)) * 0.1

            if lat_margin == 0:
                lat_margin = 0.001
            if lon_margin == 0:
                lon_margin = 0.001

            ax.set_xlim(min(all_lons) - lon_margin, max(all_lons) + lon_margin)
            ax.set_ylim(min(all_lats) - lat_margin, max(all_lats) + lat_margin)

        total_waypoints = sum(len(points) for points, _, _, _ in self.command_waypoints)

        ax.set_xlabel("Longitude (degrees)", fontsize=12)
        ax.set_ylabel("Latitude (degrees)", fontsize=12)

        print(f"\nCoordinate ranges:")
        print(
            f"  Latitude: {min(all_lats):.6f} to {max(all_lats):.6f} (span: {max(all_lats) - min(all_lats):.6f}°)"
        )
        print(
            f"  Longitude: {min(all_lons):.6f} to {max(all_lons):.6f} (span: {max(all_lons) - min(all_lons):.6f}°)"
        )
        ax.set_title(
            f"Mission Plan Visualization ({total_waypoints} total waypoints)",
            fontsize=14,
            fontweight="bold",
        )
        ax.grid(True, alpha=0.3)
        ax.legend(loc="best", fontsize=9)
        ax.set_aspect("equal", adjustable="box")

        plt.tight_layout()
        plt.savefig(output_path, dpi=150, bbox_inches="tight")
        print(f"Mission visualization saved to: {output_path}")
        plt.close()


def main():
    """Main function."""
    import argparse

    parser = argparse.ArgumentParser(description="Visualize mission plan")
    parser.add_argument(
        "--scenario",
        type=str,
        default="basic_single_uav",
        help="Scenario name (default: basic_single_uav)",
    )
    parser.add_argument(
        "--output",
        type=str,
        default="mission_plan.png",
        help="Output PNG file path (default: mission_plan.png)",
    )
    args = parser.parse_args()

    scenarios_dir = Path(__file__).parent.parent / "scenarios"
    scenario_path = scenarios_dir / args.scenario

    if not scenario_path.exists():
        print(f"Error: Scenario '{args.scenario}' not found at {scenario_path}")
        return

    plan_file = scenario_path / "plan.json"
    initial_state_file = scenario_path / "initial_state.json"

    if not plan_file.exists():
        print(f"Error: plan.json not found at {plan_file}")
        return

    if not initial_state_file.exists():
        print(f"Error: initial_state.json not found at {initial_state_file}")
        return

    with open(plan_file, "r") as f:
        plan = json.load(f)

    with open(initial_state_file, "r") as f:
        initial_state = json.load(f)

    print(f"Loading plan from: {plan_file}")
    print(f"Loading initial state from: {initial_state_file}")
    print(f"Commands in plan: {len(plan.get('commands', []))}")

    visualizer = MissionVisualizer(plan, initial_state)
    print("Generating waypoints...")
    visualizer.generate_waypoints()
    print(f"Generated waypoints for {len(visualizer.command_waypoints)} commands")
    print(f"Plotting mission...")
    visualizer.plot_mission(output_path=args.output)
    print("Done!")


if __name__ == "__main__":
    main()
