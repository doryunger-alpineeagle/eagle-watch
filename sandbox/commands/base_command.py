"""Base command executor interface."""

import logging
import math
from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional

logger = logging.getLogger(__name__)


class BaseCommandExecutor(ABC):
    """Base class for command executors that pre-generate waypoints."""

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        """
        Initialize the command executor.

        Args:
            agent_id: The agent ID this command is for
            command_params: Command-specific parameters
        """
        self.agent_id = agent_id
        self.command_params = command_params
        self.update_rate = max(0.1, command_params.get("update_rate", 10.0))

        self.waypoints: List[Dict[str, Any]] = []
        self._current_waypoint_index: int = 0

    @abstractmethod
    def initialize_waypoints(self, start_position: Dict[str, float]) -> None:
        """
        Initialize and pre-generate all waypoints for the command.
        Called once when command starts. Waypoints should be spaced based on:
        distance_per_waypoint = speed / update_rate

        Args:
            start_position: Starting position with lat, lon, alt
        """
        pass

    def get_next_waypoint(self) -> Optional[Dict[str, Any]]:
        """
        Get the next waypoint from the pre-generated array.
        Returns None when all waypoints have been injected.

        Returns:
            Dictionary with position update in format:
            {
                "global_position": {"latitude": float, "longitude": float, "altitude": float},
                "imu_data": {"roll": float, "pitch": float, "yaw": float}  # optional
            }
            Or None if no more waypoints
        """
        if self._current_waypoint_index >= len(self.waypoints):
            return None

        waypoint = self.waypoints[self._current_waypoint_index]
        self._current_waypoint_index += 1
        return waypoint

    def get_next_update_time(self, current_time: float) -> float:
        """
        Calculate the next update time based on update rate.

        Args:
            current_time: Current elapsed time

        Returns:
            Next update time (no duration limit - condition-based completion handles stopping)
        """
        return current_time + (1.0 / self.update_rate)

    @abstractmethod
    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if command is complete based on current position.

        Args:
            current_position: Current position with lat, lon, alt

        Returns:
            True if command is complete, False otherwise
        """
        pass

    def on_command_start(
        self, agent_status: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        """
        Called when command starts. Can return state updates to apply.

        Args:
            agent_status: Current agent_status dictionary from Redis

        Returns:
            Dictionary of updates to apply to agent_status, or None
        """
        return None

    def on_command_end(self, agent_status: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        Called when command ends. Can return state updates to apply (e.g., cleanup).

        Args:
            agent_status: Current agent_status dictionary from Redis

        Returns:
            Dictionary of updates to apply to agent_status, or None
        """
        return None

    def get_final_direction(self) -> Optional[float]:
        """
        Get the final direction (yaw) of the command's path.

        Prefers the yaw from the last waypoint's imu_data if available,
        otherwise calculates the bearing from the last two waypoints.

        Returns:
            Final yaw angle in degrees, or None if not available
        """
        if not self.waypoints or len(self.waypoints) < 1:
            return None

        final_waypoint = self.waypoints[-1]

        imu_data = final_waypoint.get("imu_data", {})
        if imu_data and "yaw" in imu_data:
            yaw = imu_data["yaw"]
            if yaw is not None:
                return yaw

        if len(self.waypoints) < 2:
            return None

        prev_waypoint = self.waypoints[-2]

        final_pos = final_waypoint.get("global_position", {})
        prev_pos = prev_waypoint.get("global_position", {})

        if not final_pos or not prev_pos:
            return None

        lat1_rad = math.radians(prev_pos["latitude"])
        lat2_rad = math.radians(final_pos["latitude"])
        dlon_rad = math.radians(final_pos["longitude"] - prev_pos["longitude"])

        east_component = math.sin(dlon_rad) * math.cos(lat2_rad)
        north_component = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
            lat1_rad
        ) * math.cos(lat2_rad) * math.cos(dlon_rad)

        bearing_rad = math.atan2(east_component, north_component)
        bearing = math.degrees(bearing_rad)
        yaw = (bearing + 360) % 360

        return yaw
