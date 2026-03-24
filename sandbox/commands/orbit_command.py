"""Orbit command executor for circular orbit patterns."""

import logging
import math
import time
from typing import Any, Dict, List, Optional, Tuple

from .base_command import BaseCommandExecutor
from .path_generator import (
    angle_on_circle_from_position,
    calculate_bearing_degrees,
    calculate_distance_meters,
    calculate_orbit_entry_point,
    calculate_orbit_exit_point,
    calculate_orbit_tangent_heading,
    generate_orbit_waypoints,
)

logger = logging.getLogger(__name__)


class OrbitCommandExecutor(BaseCommandExecutor):
    """
    Executor for orbit commands that fly circular patterns around a center point.

    Supports:
    - Clockwise and counter-clockwise orbits
    - Smooth entry transitions aligned with orbit tangent
    - Smooth exit transitions to next command
    - Duration-based or continuous orbiting
    """

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        super().__init__(agent_id, command_params)

        self.center_lat = command_params.get("center_lat")
        self.center_lon = command_params.get("center_lon")
        self.center_alt = command_params.get("center_alt", 100.0)
        self.radius = abs(command_params.get("radius", 150.0))
        self.clockwise = command_params.get("clockwise", True)
        self.speed_mps = command_params.get("speed_mps", 12.0)
        self.duration = command_params.get("duration", 0.0)

        if self.duration > 0:
            circumference = 2 * math.pi * self.radius
            orbit_time = circumference / self.speed_mps if self.speed_mps > 0 else 1.0
            self.num_orbits = self.duration / orbit_time
        else:
            self.num_orbits = command_params.get("num_orbits", 1.0)

        self._entry_position: Optional[Dict[str, float]] = None
        self._entry_heading: Optional[float] = None
        self._entry_angle: Optional[float] = None
        self._exit_position: Optional[Dict[str, float]] = None
        self._exit_heading: Optional[float] = None
        self._start_time: Optional[float] = None
        self._orbit_complete = False

        if self.center_lat is None or self.center_lon is None:
            raise ValueError("Orbit command requires center_lat and center_lon")

    @property
    def center(self) -> Dict[str, float]:
        """Get orbit center as a position dict."""
        return {
            "latitude": self.center_lat,
            "longitude": self.center_lon,
            "altitude": self.center_alt,
        }

    def calculate_entry(
        self, start_position: Dict[str, float]
    ) -> Tuple[Dict[str, float], float]:
        """
        Calculate optimal entry point for this orbit.

        Args:
            start_position: Current drone position

        Returns:
            Tuple of (entry_position, entry_heading)
        """
        entry_pos, entry_heading = calculate_orbit_entry_point(
            start_position, self.center, self.radius, self.clockwise
        )
        self._entry_position = entry_pos
        self._entry_heading = entry_heading
        self._entry_angle = angle_on_circle_from_position(self.center, entry_pos)
        return entry_pos, entry_heading

    def calculate_exit(
        self, target_position: Dict[str, float]
    ) -> Tuple[Dict[str, float], float]:
        """
        Calculate optimal exit point for this orbit.

        Args:
            target_position: Next command's target position

        Returns:
            Tuple of (exit_position, exit_heading)
        """
        exit_pos, exit_heading = calculate_orbit_exit_point(
            self.center, self.radius, self.clockwise, target_position
        )
        self._exit_position = exit_pos
        self._exit_heading = exit_heading
        return exit_pos, exit_heading

    def initialize_waypoints(
        self, start_position: Dict[str, float], start_heading: Optional[float] = None
    ) -> None:
        """
        Initialize orbit waypoints starting from entry position.

        If the start_position is on or very close to the orbit circle, uses that
        position as the entry point. Otherwise, calculates the optimal entry.

        Args:
            start_position: Starting position (should be entry point after transition)
            start_heading: Optional incoming heading (accepted for interface compatibility)
        """
        distance_to_center = calculate_distance_meters(
            start_position["latitude"],
            start_position["longitude"],
            self.center_lat,
            self.center_lon,
        )

        if abs(distance_to_center - self.radius) < 50.0:
            entry_angle = angle_on_circle_from_position(self.center, start_position)
            self._entry_position = start_position.copy()
            self._entry_heading = calculate_orbit_tangent_heading(
                entry_angle, self.clockwise
            )
            self._entry_angle = entry_angle
            logger.debug(
                f"Orbit: start_position is on circle (dist={distance_to_center:.1f}m, "
                f"radius={self.radius}m), using entry_angle={entry_angle:.1f}°"
            )
        elif self._entry_angle is None:
            self.calculate_entry(start_position)
            entry_angle = self._entry_angle
        else:
            entry_angle = self._entry_angle

        self.waypoints = generate_orbit_waypoints(
            center_lat=self.center_lat,
            center_lon=self.center_lon,
            altitude=self.center_alt,
            radius=self.radius,
            start_angle_deg=entry_angle,
            end_angle_deg=entry_angle,
            clockwise=self.clockwise,
            speed_mps=self.speed_mps,
            update_rate=self.update_rate,
            num_orbits=self.num_orbits,
        )

        self._current_waypoint_index = 0
        self._start_time = time.time()

        duration_info = (
            f"duration={self.duration}s"
            if self.duration > 0
            else f"orbits={self.num_orbits:.1f}"
        )
        logger.info(
            f"Orbit initialized: center=({self.center_lat:.6f}, {self.center_lon:.6f}), "
            f"radius={self.radius}m, {'CW' if self.clockwise else 'CCW'}, "
            f"{duration_info}, waypoints={len(self.waypoints)}"
        )

    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if orbit is complete based on duration or waypoints consumed.

        Args:
            current_position: Current drone position

        Returns:
            True if orbit is complete
        """
        if self._orbit_complete:
            return True

        if self._current_waypoint_index >= len(self.waypoints):
            self._orbit_complete = True
            return True

        if self.duration > 0 and self._start_time is not None:
            elapsed = time.time() - self._start_time
            if elapsed >= self.duration:
                self._orbit_complete = True
                return True

        return False

    def on_command_start(
        self, agent_status: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        """
        Called when orbit command starts. Sets orbit status in agent_status.

        Args:
            agent_status: Current agent status

        Returns:
            Updates to apply to agent_status
        """
        self._start_time = time.time()
        self._orbit_complete = False
        self._current_waypoint_index = 0
        return {
            "orbit_status": "active",
            "raw_orbit_data": {
                "x": int(self.center_lat * 1e7),
                "y": int(self.center_lon * 1e7),
                "z": self.center_alt,
                "radius": self.radius,
                "clockwise": self.clockwise,
            },
        }

    def on_command_end(self, agent_status: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """
        Called when orbit command ends. Clears orbit status from agent_status.

        Args:
            agent_status: Current agent status

        Returns:
            Updates to apply to agent_status
        """
        return {
            "orbit_status": None,
            "raw_orbit_data": None,
        }

    def get_entry_info(self) -> Optional[Tuple[Dict[str, float], float]]:
        """
        Get the calculated entry position and heading.

        Returns:
            Tuple of (entry_position, entry_heading) or None if not calculated
        """
        if self._entry_position is None or self._entry_heading is None:
            return None
        return self._entry_position, self._entry_heading

    def get_exit_info(self) -> Optional[Tuple[Dict[str, float], float]]:
        """
        Get the calculated exit position and heading.

        Returns:
            Tuple of (exit_position, exit_heading) or None if not calculated
        """
        if self._exit_position is None or self._exit_heading is None:
            return None
        return self._exit_position, self._exit_heading

    def get_final_direction(self) -> Optional[float]:
        """
        Get the final heading of the orbit (tangent at exit or last waypoint).

        Returns:
            Final yaw angle in degrees
        """
        if self._exit_heading is not None:
            return self._exit_heading

        return super().get_final_direction()
