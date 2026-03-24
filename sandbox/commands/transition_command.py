"""Transition command executor for smooth arc transitions between commands."""

import logging
import math
from typing import Any, Dict, List, Optional

from .base_command import BaseCommandExecutor
from .path_generator import (
    generate_heading_transition_arc,
    calculate_distance_meters,
    calculate_bearing_degrees,
)

logger = logging.getLogger(__name__)


class TransitionCommandExecutor(BaseCommandExecutor):
    """Executes transition arcs between commands."""

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        """
        Initialize transition command executor.

        Args:
            agent_id: The agent ID
            command_params: Must contain:
                - start_position: Starting position with lat, lon, alt
                - start_heading: Incoming heading in degrees
                - end_position: Ending position with lat, lon, alt
                - end_heading: Outgoing heading in degrees
                - min_spacing_m: Minimum spacing in meters (default: 100.0)
                - speed_mps: Speed in meters per second (default: 12.0)
                - update_rate: Updates per second (default: 10.0)
                - min_turn_radius: Minimum turn radius in meters (default: 200.0)
                - max_curve_factor: Maximum curve factor - radius capped at distance * factor (default: 5.0)
        """
        super().__init__(agent_id, command_params)

        self.start_position = command_params.get("start_position")
        self.start_heading = command_params.get("start_heading")
        self.end_position = command_params.get("end_position")
        self.end_heading = command_params.get("end_heading")
        self.min_spacing_m = command_params.get("min_spacing_m", 100.0)
        self.speed_mps = command_params.get("speed_mps", 12.0)
        self.update_rate = command_params.get("update_rate", 10.0)
        self.min_turn_radius = command_params.get("min_turn_radius", 200.0)
        self.max_curve_factor = command_params.get("max_curve_factor", 5.0)

        if self.start_position is None or self.end_position is None:
            raise ValueError(
                "Transition command requires 'start_position' and 'end_position'"
            )
        if self.start_heading is None or self.end_heading is None:
            raise ValueError(
                "Transition command requires 'start_heading' and 'end_heading'"
            )

        logger.info(
            f"Transition command initialized: "
            f"start_heading={self.start_heading}°, end_heading={self.end_heading}°, "
            f"min_spacing={self.min_spacing_m}m, turn_radius={self.min_turn_radius}m"
        )

    def initialize_waypoints(self, start_position: Dict[str, float]) -> None:
        """
        Pre-generate all waypoints for transition arc with yaw values.

        The yaw is smoothly interpolated from start_heading to end_heading
        along the transition path.

        Args:
            start_position: Starting position (should match self.start_position)
        """
        transition_waypoints = generate_heading_transition_arc(
            self.start_position,
            self.start_heading,
            self.end_position,
            self.end_heading,
            self.min_spacing_m,
            self.speed_mps,
            self.update_rate,
            self.min_turn_radius,
            self.max_curve_factor,
        )

        self.waypoints = []
        num_waypoints = len(transition_waypoints)

        for i, wp in enumerate(transition_waypoints):
            if i + 1 < num_waypoints:
                next_wp = transition_waypoints[i + 1]
                yaw = calculate_bearing_degrees(
                    wp["latitude"],
                    wp["longitude"],
                    next_wp["latitude"],
                    next_wp["longitude"],
                )
            else:
                yaw = self.end_heading

            yaw = round(yaw, 2)
            yaw = (yaw + 360) % 360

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
                        "yaw": yaw,
                    },
                }
            )

        logger.info(
            f"Pre-generated {len(self.waypoints)} transition waypoints with yaw "
            f"(start_heading={self.start_heading:.1f}°, end_heading={self.end_heading:.1f}°, "
            f"spacing: {self.speed_mps / self.update_rate:.2f}m per waypoint)"
        )

    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if transition is complete: reached the end position.

        Args:
            current_position: Current position with lat, lon, alt

        Returns:
            True if within 5m of end position, False otherwise
        """
        if not self.waypoints:
            return True

        final_waypoint = self.waypoints[-1]
        final_pos = final_waypoint.get("global_position", {})

        if not final_pos:
            return False

        dist = calculate_distance_meters(
            current_position["latitude"],
            current_position["longitude"],
            final_pos["latitude"],
            final_pos["longitude"],
        )
        alt_diff = abs(
            current_position.get("altitude", 0) - final_pos.get("altitude", 0)
        )
        total_dist = (dist**2 + alt_diff**2) ** 0.5

        return total_dist <= 5.0
