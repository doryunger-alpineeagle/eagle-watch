"""Landing command executor that navigates to home then descends vertically."""

import logging
import math
from typing import Any, Dict, Optional

from .base_command import BaseCommandExecutor
from .path_generator import (
    generate_waypoints_between,
    generate_hermite_spline,
    calculate_distance_meters,
)

logger = logging.getLogger(__name__)


class LandingCommandExecutor(BaseCommandExecutor):
    """Executes a landing command: navigate to home, then descend vertically."""

    def __init__(self, agent_id: str, command_params: Dict[str, Any]):
        """
        Initialize landing command executor.

        Args:
            agent_id: The agent ID
            command_params: Must contain:
                - home_lat: Latitude of home/landing position
                - home_lon: Longitude of home/landing position
                - home_alt: Altitude of landing (ground level, typically 0.0)
                - speed_mps: Speed for navigation phase (default: 12.0)
                - vertical_speed_mps: Vertical speed for descent phase (default: 2.0)
                - descent_speed_mps: Deprecated, use vertical_speed_mps instead
                - update_rate: Updates per second (default: 2.0)
        """
        super().__init__(agent_id, command_params)

        self.home_lat = command_params.get("home_lat")
        self.home_lon = command_params.get("home_lon")
        self.home_alt = command_params.get("home_alt", 0.0)

        if self.home_lat is None or self.home_lon is None:
            raise ValueError(
                "Landing command requires home_lat and home_lon parameters"
            )
        self.speed_mps = command_params.get("speed_mps", 12.0)
        self.descent_speed_mps = command_params.get(
            "vertical_speed_mps"
        ) or command_params.get("descent_speed_mps", 2.0)
        self.update_rate = command_params.get("update_rate", 2.0)

        logger.info(
            f"Landing command initialized: home=({self.home_lat}, {self.home_lon}), "
            f"landing_alt={self.home_alt}m, nav_speed={self.speed_mps}m/s, "
            f"descent_speed={self.descent_speed_mps}m/s"
        )

    def initialize_waypoints(
        self, start_position: Dict[str, float], start_heading: Optional[float] = None
    ) -> None:
        """
        Pre-generate all waypoints for landing: navigation to home, then descent.
        Waypoints are spaced based on speed_mps/vertical_speed_mps and update_rate.
        Yaw is derived from bearing for navigation, preserved during descent.

        Args:
            start_position: Starting position with lat, lon, alt
            start_heading: Optional starting heading in degrees (preserved during descent)
        """
        start_lat = start_position["latitude"]
        start_lon = start_position["longitude"]
        start_alt = start_position.get("altitude", 0.0)

        horizontal_distance = calculate_distance_meters(
            start_lat, start_lon, self.home_lat, self.home_lon
        )

        if horizontal_distance > 0.1:
            home_pos = {
                "latitude": self.home_lat,
                "longitude": self.home_lon,
                "altitude": start_alt,
            }

            lat1_rad = math.radians(start_lat)
            lat2_rad = math.radians(self.home_lat)
            dlon_rad = math.radians(self.home_lon - start_lon)

            east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
            north_comp = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
                lat1_rad
            ) * math.cos(lat2_rad) * math.cos(dlon_rad)

            target_bearing_rad = math.atan2(east_comp, north_comp)
            target_heading_deg = math.degrees(target_bearing_rad)
            target_heading_deg = (target_heading_deg + 360) % 360

            if start_heading is not None:
                nav_waypoints = generate_hermite_spline(
                    start_position,
                    start_heading,
                    home_pos,
                    target_heading_deg,
                    self.speed_mps,
                    self.update_rate,
                )
                logger.info(
                    f"Using smooth Hermite spline transition for landing navigation: "
                    f"start_heading={start_heading}°, target_heading={target_heading_deg}°"
                )
            else:
                nav_waypoints = generate_waypoints_between(
                    start_position,
                    home_pos,
                    self.speed_mps,
                    self.update_rate,
                )
                logger.info(
                    f"Using straight-line navigation to home (no start_heading provided)"
                )
        else:
            nav_waypoints = []

        descent_distance = abs(start_alt - self.home_alt)
        if descent_distance > 0.1:
            descent_start = {
                "latitude": self.home_lat,
                "longitude": self.home_lon,
                "altitude": start_alt,
            }
            descent_end = {
                "latitude": self.home_lat,
                "longitude": self.home_lon,
                "altitude": self.home_alt,
            }
            descent_waypoints = generate_waypoints_between(
                descent_start,
                descent_end,
                self.descent_speed_mps,
                self.update_rate,
            )
            if nav_waypoints:
                descent_waypoints = descent_waypoints[1:]
        else:
            descent_waypoints = []

        all_path_waypoints = nav_waypoints + descent_waypoints
        self.waypoints = []

        preserved_yaw = None

        for i, wp in enumerate(all_path_waypoints):
            if i < len(nav_waypoints):
                is_last_nav = i == len(nav_waypoints) - 1
                next_wp = (
                    all_path_waypoints[i + 1]
                    if i + 1 < len(all_path_waypoints)
                    else {"latitude": self.home_lat, "longitude": self.home_lon}
                )

                lat_diff = abs(wp["latitude"] - next_wp["latitude"])
                lon_diff = abs(wp["longitude"] - next_wp["longitude"])

                if is_last_nav and (lat_diff < 1e-6 and lon_diff < 1e-6):
                    if preserved_yaw is not None:
                        yaw = preserved_yaw
                    elif start_heading is not None:
                        yaw = start_heading
                        preserved_yaw = yaw
                    else:
                        yaw = 0.0
                else:
                    lat1_rad = math.radians(wp["latitude"])
                    lat2_rad = math.radians(next_wp["latitude"])
                    dlon_rad = math.radians(next_wp["longitude"] - wp["longitude"])

                    east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
                    north_comp = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
                        lat1_rad
                    ) * math.cos(lat2_rad) * math.cos(dlon_rad)

                    bearing_rad = math.atan2(east_comp, north_comp)
                    bearing = math.degrees(bearing_rad)
                    yaw = (bearing + 360) % 360
                    preserved_yaw = yaw
            else:
                if preserved_yaw is not None:
                    yaw = preserved_yaw
                elif start_heading is not None:
                    yaw = start_heading
                else:
                    yaw = 0.0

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
            f"Pre-generated {len(self.waypoints)} landing waypoints "
            f"({len(nav_waypoints)} navigation + {len(descent_waypoints)} descent)"
        )

        self._num_nav_waypoints = len(nav_waypoints)

    def get_final_direction(self) -> Optional[float]:
        """
        Get the final direction (yaw) when exiting the landing command.

        For landing commands, this returns the direction from the last navigation waypoint
        (before descent), since descent waypoints are vertical and don't have a meaningful
        horizontal bearing.

        Returns:
            Final yaw angle in degrees, or None if not available
        """
        if not self.waypoints or len(self.waypoints) < 2:
            return None

        if self._num_nav_waypoints > 1:
            last_nav_idx = self._num_nav_waypoints - 1
            prev_nav_idx = self._num_nav_waypoints - 2

            last_nav_wp = self.waypoints[last_nav_idx]
            prev_nav_wp = self.waypoints[prev_nav_idx]

            last_pos = last_nav_wp.get("global_position", {})
            prev_pos = prev_nav_wp.get("global_position", {})

            if not last_pos or not prev_pos:
                return None

            lat1_rad = math.radians(prev_pos["latitude"])
            lat2_rad = math.radians(last_pos["latitude"])
            dlon_rad = math.radians(last_pos["longitude"] - prev_pos["longitude"])

            east_component = math.sin(dlon_rad) * math.cos(lat2_rad)
            north_component = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
                lat1_rad
            ) * math.cos(lat2_rad) * math.cos(dlon_rad)

            bearing_rad = math.atan2(east_component, north_component)
            bearing = math.degrees(bearing_rad)
            yaw = (bearing + 360) % 360

            logger.debug(
                f"Landing final direction: using last navigation waypoint, yaw={yaw}°"
            )

            return yaw
        elif self._num_nav_waypoints == 1:
            nav_wp = self.waypoints[0]
            nav_pos = nav_wp.get("global_position", {})
            if nav_pos:
                imu_data = nav_wp.get("imu_data", {})
                yaw = imu_data.get("yaw")
                if yaw is not None:
                    return yaw

        return None

    def is_complete(self, current_position: Dict[str, float]) -> bool:
        """
        Check if landing is complete: altitude <= home_alt.

        Args:
            current_position: Current position with lat, lon, alt

        Returns:
            True if altitude <= home_alt, False otherwise
        """
        current_alt = current_position.get("altitude", 0.0)
        return current_alt <= self.home_alt
