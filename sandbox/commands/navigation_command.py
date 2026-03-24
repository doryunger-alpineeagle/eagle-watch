"""Navigation command executor for waypoint-to-waypoint movement."""

import logging
import math
from typing import Any, Dict, List, Optional

from .base_command import BaseCommandExecutor
from .path_generator import (
    generate_waypoints_between,
    generate_hermite_spline,
    calculate_distance_meters,
    calculate_point_at_distance,
)

logger = logging.getLogger(__name__)


def calculate_ned_yaw_from_bearing(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """
    Calculate NED yaw (heading) from bearing between two points.

    Args:
        lat1: Starting latitude
        lon1: Starting longitude
        lat2: Ending latitude
        lon2: Ending longitude

    Returns:
        NED yaw in degrees (0-360, where 0° = North, 90° = East)
    """
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    dlon_rad = math.radians(lon2 - lon1)

    east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
    north_comp = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
        lat1_rad
    ) * math.cos(lat2_rad) * math.cos(dlon_rad)

    bearing_rad = math.atan2(east_comp, north_comp)
    yaw_deg = math.degrees(bearing_rad)
    yaw_deg = (yaw_deg + 360) % 360

    return yaw_deg


class NavigationCommandExecutor(BaseCommandExecutor):
    """Executes navigation between waypoints with smooth path generation."""

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        """
        Initialize navigation command executor.

        Args:
            agent_id: The agent ID
            command_params: Must contain:
                - waypoints: List of waypoints to navigate through
                - speed_mps: Speed in meters per second (default: 12.0)
                - update_rate: Updates per second (default: 10.0)
                - smooth_transition: If True, add smooth transition arc from previous command (default: True)
                - transition_turn_radius: Turn radius for transition arc in meters (default: 200.0)
        """
        super().__init__(agent_id, command_params)

        self._input_waypoints = command_params.get("waypoints", [])
        self.speed_mps = command_params.get("speed_mps", 12.0)
        self.update_rate = command_params.get("update_rate", 10.0)
        self.smooth_transition = command_params.get("smooth_transition", False)
        self.transition_turn_radius = command_params.get(
            "transition_turn_radius", 200.0
        )
        self.transition_max_curve_factor = command_params.get(
            "transition_max_curve_factor", 5.0
        )
        self.min_waypoint_spacing = command_params.get("min_waypoint_spacing", 100.0)

        if len(self._input_waypoints) < 1:
            raise ValueError("Navigation command requires at least 1 waypoint")

        logger.info(
            f"Navigation command initialized: {len(self._input_waypoints)} waypoints, "
            f"speed={self.speed_mps}m/s, path_type=straight (condition-based completion)"
        )

    def initialize_waypoints(
        self, start_position: Dict[str, float], start_heading: Optional[float] = None
    ) -> None:
        """
        Pre-generate all waypoints for navigation with NED yaw values.

        Waypoints are spaced based on speed_mps and update_rate.
        Enforces minimum spacing from previous command.
        Uses Hermite splines for smooth transitions if start_heading is provided.
        All waypoints include NED yaw in imu_data.

        Args:
            start_position: Starting position with lat, lon, alt
            start_heading: Optional starting heading in degrees (NED frame, for smooth spline transitions)
        """
        if not self._input_waypoints:
            self.waypoints = []
            return

        path_waypoints: List[Dict[str, float]] = []
        first_target = self._input_waypoints[0].copy()

        distance_to_first = calculate_distance_meters(
            start_position["latitude"],
            start_position["longitude"],
            first_target["latitude"],
            first_target["longitude"],
        )

        if distance_to_first < self.min_waypoint_spacing:
            target_yaw = calculate_ned_yaw_from_bearing(
                start_position["latitude"],
                start_position["longitude"],
                first_target["latitude"],
                first_target["longitude"],
            )

            new_lat, new_lon = calculate_point_at_distance(
                start_position["latitude"],
                start_position["longitude"],
                target_yaw,
                self.min_waypoint_spacing,
            )

            first_target["latitude"] = new_lat
            first_target["longitude"] = new_lon
            logger.info(
                f"Adjusted first waypoint to maintain {self.min_waypoint_spacing}m spacing: "
                f"({new_lat:.6f}, {new_lon:.6f})"
            )

        current_start = start_position

        target_heading_deg = calculate_ned_yaw_from_bearing(
            current_start["latitude"],
            current_start["longitude"],
            first_target["latitude"],
            first_target["longitude"],
        )

        if start_heading is not None:
            segment_waypoints = generate_hermite_spline(
                current_start,
                start_heading,
                first_target,
                target_heading_deg,
                self.speed_mps,
                self.update_rate,
            )
        else:
            segment_waypoints = generate_waypoints_between(
                current_start, first_target, self.speed_mps, self.update_rate
            )
        path_waypoints.extend(segment_waypoints)
        current_heading = target_heading_deg

        for i in range(len(self._input_waypoints) - 1):
            start = self._input_waypoints[i]
            end = self._input_waypoints[i + 1]

            end_heading_deg = calculate_ned_yaw_from_bearing(
                start["latitude"],
                start["longitude"],
                end["latitude"],
                end["longitude"],
            )

            if current_heading is not None:
                segment_waypoints = generate_hermite_spline(
                    start,
                    current_heading,
                    end,
                    end_heading_deg,
                    self.speed_mps,
                    self.update_rate,
                )
            else:
                segment_waypoints = generate_waypoints_between(
                    start, end, self.speed_mps, self.update_rate
                )
            path_waypoints.extend(segment_waypoints[1:])
            current_heading = end_heading_deg

        if self._input_waypoints and path_waypoints:
            final_waypoint = self._input_waypoints[-1]
            last_path_wp = path_waypoints[-1]
            dist = calculate_distance_meters(
                last_path_wp["latitude"],
                last_path_wp["longitude"],
                final_waypoint["latitude"],
                final_waypoint["longitude"],
            )
            if dist > 1.0:
                path_waypoints.append(final_waypoint)

        self.waypoints = []

        smoothed_yaw = None
        for i, wp in enumerate(path_waypoints):
            if i + 1 < len(path_waypoints):
                next_wp = path_waypoints[i + 1]
                calculated_yaw = calculate_ned_yaw_from_bearing(
                    wp["latitude"],
                    wp["longitude"],
                    next_wp["latitude"],
                    next_wp["longitude"],
                )

                if smoothed_yaw is None:
                    smoothed_yaw = calculated_yaw
                else:
                    yaw_diff = calculated_yaw - smoothed_yaw
                    if yaw_diff > 180:
                        yaw_diff -= 360
                    elif yaw_diff < -180:
                        yaw_diff += 360

                    if abs(yaw_diff) > 0.5:
                        smoothed_yaw = smoothed_yaw + yaw_diff * 0.3
                        if smoothed_yaw < 0:
                            smoothed_yaw += 360
                        elif smoothed_yaw >= 360:
                            smoothed_yaw -= 360

                ned_yaw = smoothed_yaw
            else:
                if smoothed_yaw is not None:
                    ned_yaw = smoothed_yaw
                elif i > 0:
                    prev_wp = path_waypoints[i - 1]
                    ned_yaw = calculate_ned_yaw_from_bearing(
                        prev_wp["latitude"],
                        prev_wp["longitude"],
                        wp["latitude"],
                        wp["longitude"],
                    )
                else:
                    ned_yaw = 0.0

            ned_yaw = round(ned_yaw, 2)
            ned_yaw = (ned_yaw + 360) % 360

            self.waypoints.append(
                {
                    "global_position": {
                        "latitude": wp["latitude"],
                        "longitude": wp["longitude"],
                        "altitude": wp["altitude"],
                    },
                    "imu_data": {
                        "roll": 0.0,
                        "pitch": 0.0,
                        "yaw": ned_yaw,
                    },
                }
            )

        logger.info(
            f"Pre-generated {len(self.waypoints)} navigation waypoints with NED yaw "
            f"(spacing: {self.speed_mps / self.update_rate:.2f}m per waypoint)"
        )

    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if navigation is complete: reached the final waypoint.

        Args:
            current_position: Current position with lat, lon, alt

        Returns:
            True if we've reached the final waypoint (within 5m), False otherwise
        """
        if not self.waypoints:
            return True

        final_waypoint_update = self.waypoints[-1]
        final_waypoint_pos = final_waypoint_update.get("global_position", {})

        if not final_waypoint_pos:
            return False

        dist = calculate_distance_meters(
            current_position["latitude"],
            current_position["longitude"],
            final_waypoint_pos["latitude"],
            final_waypoint_pos["longitude"],
        )
        alt_diff = abs(
            current_position.get("altitude", 0) - final_waypoint_pos.get("altitude", 0)
        )
        total_dist = (dist**2 + alt_diff**2) ** 0.5

        return total_dist <= 5.0
