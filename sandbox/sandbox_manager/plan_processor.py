"""Shared plan processing utilities for plan execution and visualization."""

import logging
import math
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

sandbox_root = Path(__file__).resolve().parent.parent
if str(sandbox_root) not in sys.path:
    sys.path.insert(0, str(sandbox_root))

from commands.path_generator import (
    calculate_orbit_entry_point,
    calculate_orbit_exit_point,
)

logger = logging.getLogger(__name__)


def insert_transition_commands(commands: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Insert transition commands between navigation commands.

    Transitions are inserted:
    - Between navigate commands
    - Before landing commands
    - NOT after takeoff commands (takeoff handles its own transition)

    Args:
        commands: Original command list

    Returns:
        Command list with transition commands inserted
    """
    if len(commands) < 2:
        return commands

    result = []

    for i, cmd in enumerate(commands):
        current_type = cmd.get("type")
        agent_id = cmd.get("agent_id")
        current_id = cmd.get("id", i + 1)

        result.append(cmd)

        if i + 1 >= len(commands):
            continue

        next_cmd = commands[i + 1]
        next_type = next_cmd.get("type")
        next_id = next_cmd.get("id", i + 2)

        if current_type == "takeoff":
            continue

        if next_type in ["navigate", "landing", "orbit"]:
            transition_id = f"transition_{current_id}_{next_id}"
            transition_cmd = {
                "id": transition_id,
                "type": "transition",
                "agent_id": agent_id,
                "params": {},
            }
            result.append(transition_cmd)
            logger.debug(
                f"Inserted transition command id={transition_id} between "
                f"command {current_id} ({current_type}) and {next_id} ({next_type})"
            )

    return result


def _calculate_bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate bearing from point 1 to point 2 in degrees (NED: 0=North, 90=East)."""
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    dlon_rad = math.radians(lon2 - lon1)

    east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
    north_comp = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
        lat1_rad
    ) * math.cos(lat2_rad) * math.cos(dlon_rad)

    bearing_rad = math.atan2(east_comp, north_comp)
    bearing_deg = math.degrees(bearing_rad)
    return (bearing_deg + 360) % 360


def _calculate_distance_meters(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """Calculate distance between two points in meters using Haversine formula."""
    R = 6371000.0
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def populate_transition_params(
    command_def: Dict[str, Any],
    start_position: Dict[str, float],
    start_heading: Optional[float],
    cmd_idx: int,
    plan_commands: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """
    Populate transition command parameters dynamically.

    Calculates end_heading based on the next command:
    - For navigate: bearing from transition end to first waypoint
    - For landing: inherit start_heading (no forced yaw change)

    Args:
        command_def: Transition command definition
        start_position: Starting position
        start_heading: Start heading in degrees (from previous command's final direction)
        cmd_idx: Current command index in plan_commands
        plan_commands: Full list of plan commands (with transitions)

    Returns:
        Populated params dict, or None if cannot populate
    """
    if cmd_idx + 1 >= len(plan_commands):
        return None

    next_cmd = plan_commands[cmd_idx + 1]
    next_type = next_cmd.get("type")
    next_params = next_cmd.get("params", {})

    params = command_def.get("params", {}).copy()
    params["start_position"] = start_position.copy()
    params["start_heading"] = start_heading if start_heading is not None else 0.0

    if "speed_mps" not in params and cmd_idx > 0:
        prev_cmd = plan_commands[cmd_idx - 1]
        prev_speed = prev_cmd.get("params", {}).get("speed_mps")
        if prev_speed is not None:
            params["speed_mps"] = prev_speed

    target_pos = None
    end_heading = None

    if next_type == "navigate":
        waypoints = next_params.get("waypoints", [])
        if not waypoints:
            logger.warning(
                f"Cannot populate transition params: next navigate command has no waypoints"
            )
            return None

        first_waypoint = waypoints[0]
        target_pos = {
            "latitude": first_waypoint["latitude"],
            "longitude": first_waypoint["longitude"],
            "altitude": first_waypoint.get(
                "altitude", start_position.get("altitude", 0.0)
            ),
        }

        if "yaw" in first_waypoint:
            end_heading = first_waypoint["yaw"]
        else:
            end_heading = _calculate_bearing(
                start_position["latitude"],
                start_position["longitude"],
                target_pos["latitude"],
                target_pos["longitude"],
            )

    elif next_type == "orbit":
        center_lat = next_params.get("center_lat")
        center_lon = next_params.get("center_lon")
        center_alt = next_params.get("center_alt", start_position.get("altitude", 0.0))
        radius = abs(next_params.get("radius", 150.0))
        clockwise = next_params.get("clockwise", True)

        if center_lat is None or center_lon is None:
            logger.warning(
                "Cannot populate transition params: orbit command missing center_lat/center_lon"
            )
            return None

        orbit_center = {
            "latitude": center_lat,
            "longitude": center_lon,
            "altitude": center_alt,
        }

        entry_position, entry_heading = calculate_orbit_entry_point(
            start_position, orbit_center, radius, clockwise
        )

        target_pos = entry_position
        end_heading = entry_heading

        logger.debug(
            f"Orbit entry: center=({center_lat:.6f}, {center_lon:.6f}), "
            f"radius={radius}m, {'CW' if clockwise else 'CCW'}, "
            f"entry_heading={entry_heading:.1f}°"
        )

    elif next_type == "landing":
        home_lat = next_params.get("home_lat")
        home_lon = next_params.get("home_lon")

        if home_lat is not None and home_lon is not None:
            dist_to_home = _calculate_distance_meters(
                start_position["latitude"],
                start_position["longitude"],
                home_lat,
                home_lon,
            )
            if dist_to_home < 50.0:
                logger.debug(
                    f"Skipping transition: already at landing position (distance={dist_to_home:.1f}m)"
                )
                return None

            target_pos = {
                "latitude": home_lat,
                "longitude": home_lon,
                "altitude": start_position.get("altitude", 0.0),
            }
            end_heading = _calculate_bearing(
                start_position["latitude"],
                start_position["longitude"],
                home_lat,
                home_lon,
            )
        else:
            target_pos = start_position.copy()
            end_heading = start_heading if start_heading is not None else 0.0

    else:
        logger.warning(
            f"Cannot populate transition params: unsupported next command type '{next_type}'"
        )
        return None

    if next_type == "orbit":
        params["end_position"] = target_pos.copy()
        params["end_heading"] = end_heading

        logger.debug(
            f"Populated orbit entry transition: directly to entry point, "
            f"end_heading={end_heading:.1f}°"
        )
    else:
        min_spacing = params.get("min_spacing_m", 200.0)
        start_heading_val = start_heading if start_heading is not None else 0.0

        heading_diff = abs(end_heading - start_heading_val)
        heading_diff = min(heading_diff, 360 - heading_diff)

        transition_distance = min_spacing
        if heading_diff > 10:
            additional_distance = (heading_diff / 45.0) * min_spacing
            transition_distance = min_spacing + additional_distance

        bearing_to_target = _calculate_bearing(
            start_position["latitude"],
            start_position["longitude"],
            target_pos["latitude"],
            target_pos["longitude"],
        )

        lat1_rad = math.radians(start_position["latitude"])
        bearing_rad = math.radians(bearing_to_target)
        meters_per_degree_lat = 111000.0
        meters_per_degree_lon = 111000.0 * math.cos(lat1_rad)

        end_pos = {
            "latitude": start_position["latitude"]
            + (transition_distance / meters_per_degree_lat) * math.cos(bearing_rad),
            "longitude": start_position["longitude"]
            + (transition_distance / meters_per_degree_lon) * math.sin(bearing_rad),
            "altitude": target_pos.get("altitude", start_position.get("altitude", 0.0)),
        }

        params["end_position"] = end_pos
        params["end_heading"] = end_heading

        logger.debug(
            f"Populated transition params: start_heading={start_heading_val:.1f}°, "
            f"end_heading={end_heading:.1f}°, distance={transition_distance:.1f}m"
        )

    return params


def populate_orbit_exit_transition_params(
    command_def: Dict[str, Any],
    orbit_center: Dict[str, float],
    orbit_radius: float,
    clockwise: bool,
    cmd_idx: int,
    plan_commands: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """
    Populate transition command parameters for exit from an orbit.

    Calculates the optimal exit point on the orbit based on the next command's
    target position, and creates a smooth transition path.

    Args:
        command_def: Transition command definition
        orbit_center: Orbit center position with lat, lon, alt
        orbit_radius: Orbit radius in meters
        clockwise: True for clockwise orbit
        cmd_idx: Current command index in plan_commands
        plan_commands: Full list of plan commands

    Returns:
        Populated params dict, or None if cannot populate
    """
    if cmd_idx + 1 >= len(plan_commands):
        return None

    next_cmd = plan_commands[cmd_idx + 1]
    next_type = next_cmd.get("type")
    next_params = next_cmd.get("params", {})

    target_pos = None

    if next_type == "navigate":
        waypoints = next_params.get("waypoints", [])
        if not waypoints:
            logger.warning(
                "Cannot populate orbit exit transition: next navigate has no waypoints"
            )
            return None
        first_waypoint = waypoints[0]
        target_pos = {
            "latitude": first_waypoint["latitude"],
            "longitude": first_waypoint["longitude"],
            "altitude": first_waypoint.get(
                "altitude", orbit_center.get("altitude", 0.0)
            ),
        }

    elif next_type == "landing":
        home_lat = next_params.get("home_lat")
        home_lon = next_params.get("home_lon")
        if home_lat is None or home_lon is None:
            logger.warning(
                "Cannot populate orbit exit transition: landing has no home position"
            )
            return None
        target_pos = {
            "latitude": home_lat,
            "longitude": home_lon,
            "altitude": orbit_center.get("altitude", 0.0),
        }

    elif next_type == "orbit":
        center_lat = next_params.get("center_lat")
        center_lon = next_params.get("center_lon")
        if center_lat is None or center_lon is None:
            logger.warning(
                "Cannot populate orbit exit transition: next orbit has no center"
            )
            return None
        target_pos = {
            "latitude": center_lat,
            "longitude": center_lon,
            "altitude": next_params.get(
                "center_alt", orbit_center.get("altitude", 0.0)
            ),
        }

    else:
        logger.warning(
            f"Cannot populate orbit exit transition: unsupported next command type '{next_type}'"
        )
        return None

    exit_position, exit_heading = calculate_orbit_exit_point(
        orbit_center, orbit_radius, clockwise, target_pos
    )

    params = command_def.get("params", {}).copy()
    params["start_position"] = exit_position.copy()
    params["start_heading"] = exit_heading

    if "speed_mps" not in params and cmd_idx > 0:
        prev_cmd = plan_commands[cmd_idx - 1]
        prev_speed = prev_cmd.get("params", {}).get("speed_mps")
        if prev_speed is not None:
            params["speed_mps"] = prev_speed

    end_heading = _calculate_bearing(
        exit_position["latitude"],
        exit_position["longitude"],
        target_pos["latitude"],
        target_pos["longitude"],
    )

    min_spacing = params.get("min_spacing_m", 200.0)
    heading_diff = abs(end_heading - exit_heading)
    heading_diff = min(heading_diff, 360 - heading_diff)

    transition_distance = min_spacing
    if heading_diff > 10:
        additional_distance = (heading_diff / 45.0) * min_spacing
        transition_distance = min_spacing + additional_distance

    bearing_to_target = _calculate_bearing(
        exit_position["latitude"],
        exit_position["longitude"],
        target_pos["latitude"],
        target_pos["longitude"],
    )

    lat1_rad = math.radians(exit_position["latitude"])
    bearing_rad = math.radians(bearing_to_target)
    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(lat1_rad)

    end_pos = {
        "latitude": exit_position["latitude"]
        + (transition_distance / meters_per_degree_lat) * math.cos(bearing_rad),
        "longitude": exit_position["longitude"]
        + (transition_distance / meters_per_degree_lon) * math.sin(bearing_rad),
        "altitude": target_pos.get("altitude", orbit_center.get("altitude", 0.0)),
    }

    params["end_position"] = end_pos
    params["end_heading"] = end_heading

    logger.debug(
        f"Populated orbit exit transition: exit_heading={exit_heading:.1f}°, "
        f"end_heading={end_heading:.1f}°, distance={transition_distance:.1f}m"
    )

    return params
