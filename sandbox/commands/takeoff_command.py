"""Takeoff command executor that only changes altitude."""

import logging
from typing import Any, Dict, Optional

from .base_command import BaseCommandExecutor
from .path_generator import generate_waypoints_between

logger = logging.getLogger(__name__)


class TakeoffCommandExecutor(BaseCommandExecutor):
    """Executes a takeoff command by only changing altitude, keeping position constant."""

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        """
        Initialize takeoff command executor.

        Args:
            agent_id: The agent ID
            command_params: Must contain:
                - target_altitude: Target altitude in meters (AMSL or relative)
                - vertical_speed_mps: Vertical speed in m/s
                - update_rate: Updates per second (default: 2.0)
                - altitude_type: "amsl" or "relative" (default: "relative")
        """
        super().__init__(agent_id, command_params)

        self.target_altitude = command_params.get("target_altitude", 100.0)
        self.altitude_type = command_params.get("altitude_type", "relative")
        self.vertical_speed_mps = command_params.get("vertical_speed_mps")

        if not self.vertical_speed_mps:
            raise ValueError("Takeoff command requires vertical_speed_mps parameter")

        logger.info(
            f"Takeoff command initialized: target_altitude={self.target_altitude}m, "
            f"vertical_speed={self.vertical_speed_mps}m/s, altitude_type={self.altitude_type}"
        )

    def initialize_waypoints(
        self, start_position: Dict[str, float], start_heading: Optional[float] = None
    ) -> None:
        """
        Pre-generate all waypoints for takeoff.
        Waypoints are spaced based on vertical_speed_mps and update_rate.

        Args:
            start_position: Starting position with lat, lon, alt
            start_heading: Optional starting heading in degrees (preserves yaw during takeoff)
        """
        start_alt = start_position.get("altitude", 0.0)

        start_pos = {
            "latitude": start_position["latitude"],
            "longitude": start_position["longitude"],
            "altitude": start_alt,
        }
        end_pos = {
            "latitude": start_position["latitude"],
            "longitude": start_position["longitude"],
            "altitude": self.target_altitude,
        }

        raw_waypoints = generate_waypoints_between(
            start_pos, end_pos, self.vertical_speed_mps, self.update_rate
        )

        self.waypoints = []
        preserved_yaw = start_heading if start_heading is not None else 0.0

        for wp in raw_waypoints:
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
                        "yaw": preserved_yaw,
                    },
                }
            )

        logger.info(
            f"Pre-generated {len(self.waypoints)} takeoff waypoints "
            f"(spacing: {self.vertical_speed_mps / self.update_rate:.2f}m per waypoint, "
            f"yaw={preserved_yaw:.1f}°)"
        )

    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if takeoff is complete: altitude >= target_altitude.

        Args:
            current_position: Current position with lat, lon, alt

        Returns:
            True if altitude >= target_altitude, False otherwise
        """
        current_alt = current_position.get("altitude", 0.0)
        return current_alt >= self.target_altitude
