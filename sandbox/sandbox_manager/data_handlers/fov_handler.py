"""Field of View (FOV) configuration data handler."""

import json
import logging
import math
import os
import time
from typing import Any, Dict, Optional, Tuple

from .base_handler import BaseDataHandler
from .beam_generator import generate_beams

logger = logging.getLogger(__name__)


SANDBOX_RADAR_BEAMS_KEY = "sandbox_radar_beams"
SCANNING_MARKER_KEY = "scanning_marker"


def _get_radar_offset_deg() -> float:
    """
    Get radar offset - must match frontend's RadarFOVLayer calculation.
    Default is -90 degrees (radar points perpendicular to drone heading).
    """
    return float(os.getenv("DEFAULT_RADAR_YAW_OFFSET", "-90"))


def _calculate_relative_azimuth_elevation(
    drone_lat: float,
    drone_lon: float,
    drone_alt: float,
    drone_heading: float,
    marker_lat: float,
    marker_lon: float,
    marker_alt: float,
) -> Tuple[float, float, float]:
    """
    Calculate relative azimuth and elevation from drone to marker.

    The azimuth is calculated relative to the RADAR forward direction,
    which is drone_heading + RADAR_OFFSET_DEG (default -90°).

    Returns:
        Tuple of (relative_azimuth_deg, elevation_deg, distance_m)
        - relative_azimuth_deg: Angle relative to radar forward (-180 to 180)
        - elevation_deg: Vertical angle from horizontal (-90 to 90)
        - distance_m: Horizontal distance in meters
    """
    d_lat = marker_lat - drone_lat
    d_lon = marker_lon - drone_lon

    lat_m_per_deg = 111320.0
    lon_m_per_deg = 111320.0 * math.cos(math.radians(drone_lat))

    dx = d_lon * lon_m_per_deg
    dy = d_lat * lat_m_per_deg
    dz = marker_alt - drone_alt

    horizontal_distance = math.sqrt(dx * dx + dy * dy)

    if horizontal_distance < 1.0:
        return 0.0, 0.0, horizontal_distance

    absolute_bearing = math.degrees(math.atan2(dx, dy))
    if absolute_bearing < 0:
        absolute_bearing += 360.0

    radar_forward = drone_heading + _get_radar_offset_deg()
    relative_azimuth = absolute_bearing - radar_forward
    if relative_azimuth > 180:
        relative_azimuth -= 360
    elif relative_azimuth < -180:
        relative_azimuth += 360

    elevation = math.degrees(math.atan2(dz, horizontal_distance))

    return relative_azimuth, elevation, horizontal_distance


def _is_marker_in_fov(
    relative_azimuth: float,
    elevation: float,
    min_azimuth: float,
    max_azimuth: float,
    min_elevation: float,
    max_elevation: float,
) -> bool:
    """Check if the marker's relative position is within the FOV bounds."""
    az_in_range = min_azimuth <= relative_azimuth <= max_azimuth
    el_in_range = min_elevation <= elevation <= max_elevation
    return az_in_range and el_in_range


class FOVHandler(BaseDataHandler):
    """
    Handler for Field of View (FOV) configuration data.

    Updates FOV configuration including azimuth, elevation, search/track modes.
    When redis_client is set and Radar Beams "Show" is on, fills beams from
    current position/heading at 2 Hz.
    """

    def __init__(
        self,
        initial_data: Optional[Dict[str, Any]] = None,
        redis_client: Any = None,
    ):
        """
        Initialize FOV handler.

        Args:
            initial_data: Initial FOV configuration from initial_state.json
            redis_client: Redis client for reading radar beams config
        """
        super().__init__(initial_data)
        self._initial_fov: Dict[str, Any] = {}
        self._redis_client = redis_client

        if initial_data:
            self._initial_fov = initial_data.copy()

    @property
    def data_type(self) -> str:
        return "fov_configuration"

    def _radar_beams_config(self) -> Optional[Dict[str, Any]]:
        if not self._redis_client:
            return None
        try:
            if hasattr(self._redis_client, "get_key"):
                return self._redis_client.get_key(SANDBOX_RADAR_BEAMS_KEY)
            raw = self._redis_client.get(SANDBOX_RADAR_BEAMS_KEY)
            if raw:
                s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                return json.loads(s) if isinstance(s, str) else raw
        except Exception:
            pass
        return None

    def _get_scanning_marker(self) -> Optional[Dict[str, Any]]:
        """
        Check if there's an active scanning marker.

        Returns marker data with current lat, lon, alt from map_markers if scanning is active.
        The scanning_marker key only has the marker_id; we look up current position from map_markers.
        """
        if not self._redis_client:
            return None
        try:
            scanning_data = None
            if hasattr(self._redis_client, "get_key"):
                scanning_data = self._redis_client.get_key(SCANNING_MARKER_KEY)
            else:
                raw = self._redis_client.get(SCANNING_MARKER_KEY)
                if raw:
                    s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                    scanning_data = json.loads(s) if isinstance(s, str) else raw

            if not isinstance(scanning_data, dict) or not scanning_data.get("active"):
                return None

            marker_id = scanning_data.get("marker_id")
            if not marker_id:
                return scanning_data

            map_markers = None
            if hasattr(self._redis_client, "get_key"):
                map_markers = self._redis_client.get_key("map_markers")
            else:
                raw = self._redis_client.get("map_markers")
                if raw:
                    s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                    map_markers = json.loads(s) if isinstance(s, str) else raw

            if isinstance(map_markers, list):
                for marker in map_markers:
                    if marker.get("id") == marker_id:
                        lat = marker.get("lat")
                        lon = marker.get("lon")
                        alt = marker.get("altitude", marker.get("alt", 0))
                        if lat is not None and lon is not None:
                            return {
                                "active": True,
                                "lat": lat,
                                "lon": lon,
                                "alt": alt,
                                "marker_id": marker_id,
                            }

            return scanning_data
        except Exception:
            pass
        return None

    @property
    def update_rate_hz(self) -> float:
        cfg = self._radar_beams_config()
        if cfg and cfg.get("show"):
            return 2.0
        return 0.1

    @property
    def data_structure(self) -> Dict[str, Any]:
        return {
            "timestamp": 1737525600,
            "min_azimuth_deg": -60,
            "max_azimuth_deg": 60,
            "min_elevation_deg": -36,
            "max_elevation_deg": 36,
            "search_mode_active": True,
            "track_mode_active": False,
            "horizontal_range_km": 3.0,
            "beams": [],
        }

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        if current_state and "fov_configuration" in current_state:
            updated_fov = current_state["fov_configuration"].copy()
        else:
            updated_fov = self._initial_fov.copy()

        updated_fov["timestamp"] = int(current_time)

        show = False
        distance_range = 2000
        focused_range = 15
        cfg = self._radar_beams_config()
        if isinstance(cfg, dict):
            show = bool(cfg.get("show"))
            distance_range = int(cfg.get("distance_range", 2000))
            focused_range = int(cfg.get("focused_range", 15))
            logger.debug(
                "[Radar Beams] FOV config from Redis: show=%s distance=%s focused=%s",
                show,
                distance_range,
                focused_range,
            )

        scanning_marker = self._get_scanning_marker()
        target_bubble = scanning_marker is not None

        if show and current_state:
            pos = current_state.get("global_position") or (
                current_state.get("agent_status") or {}
            ).get("global_position")
            imu = current_state.get("imu_data") or {}
            yaw = imu.get("yaw", 0.0)

            if pos:
                lat = pos.get("latitude") or pos.get("lat")
                lon = pos.get("longitude") or pos.get("lon")
                alt = pos.get("altitude") or pos.get("alt", 0.0)

                if lat is not None and lon is not None:
                    envelope_az_min = updated_fov.get("min_azimuth_deg", -60)
                    envelope_az_max = updated_fov.get("max_azimuth_deg", 60)
                    fov_el_min = updated_fov.get("min_elevation_deg", -36)
                    fov_el_max = updated_fov.get("max_elevation_deg", 36)

                    beams = []
                    skip_beams = False

                    if target_bubble:
                        marker_lat = scanning_marker.get("lat")
                        marker_lon = scanning_marker.get("lon")
                        marker_alt = scanning_marker.get("alt", 0.0)

                        if marker_lat is not None and marker_lon is not None:
                            rel_az, rel_el, dist = (
                                _calculate_relative_azimuth_elevation(
                                    float(lat),
                                    float(lon),
                                    float(alt),
                                    float(yaw),
                                    float(marker_lat),
                                    float(marker_lon),
                                    float(marker_alt or 0.0),
                                )
                            )

                            fov_az_min = max(envelope_az_min, rel_az - focused_range)
                            fov_az_max = min(envelope_az_max, rel_az + focused_range)

                            if fov_az_min >= fov_az_max:
                                logger.info(
                                    "[Radar Beams] %s: marker at az=%.1f° — focused window "
                                    "[%.1f, %.1f] outside full envelope [%.1f, %.1f], 0 beams",
                                    agent_id,
                                    rel_az,
                                    rel_az - focused_range,
                                    rel_az + focused_range,
                                    envelope_az_min,
                                    envelope_az_max,
                                )
                                skip_beams = True
                            else:
                                logger.info(
                                    "[Radar Beams] %s: marker at az=%.1f° el=%.1f° "
                                    "(dist=%.0fm), focused window [%.1f, %.1f]",
                                    agent_id,
                                    rel_az,
                                    rel_el,
                                    dist,
                                    fov_az_min,
                                    fov_az_max,
                                )
                        else:
                            logger.warning(
                                "[Radar Beams] Target Bubble: invalid marker coordinates (lat=%s, lon=%s)",
                                marker_lat,
                                marker_lon,
                            )
                            skip_beams = True
                    else:
                        fov_az_min = envelope_az_min
                        fov_az_max = envelope_az_max

                    if not skip_beams:
                        use_target_bubble = target_bubble and not skip_beams
                        beam_range = (
                            dist if use_target_bubble else float(distance_range)
                        )
                        beams = generate_beams(
                            lat_deg=float(lat),
                            lon_deg=float(lon),
                            alt_m=float(alt),
                            heading_deg=float(yaw),
                            min_azimuth_deg=float(fov_az_min),
                            max_azimuth_deg=float(fov_az_max),
                            min_elevation_deg=float(fov_el_min),
                            max_elevation_deg=float(fov_el_max),
                            range_m=float(beam_range),
                            radar_offset_deg=_get_radar_offset_deg(),
                            timestamp=current_time,
                            artificial_horizon=not use_target_bubble,
                            target_bubble=use_target_bubble,
                            marker_distance_m=dist if use_target_bubble else None,
                            center_azimuth_deg=rel_az if use_target_bubble else None,
                            center_elevation_deg=rel_el if use_target_bubble else 0.0,
                            fov_min_azimuth_deg=float(fov_az_min),
                            fov_max_azimuth_deg=float(fov_az_max),
                            fov_min_elevation_deg=float(fov_el_min),
                            fov_max_elevation_deg=float(fov_el_max),
                        )

                    if beams:
                        azimuths = [b["azimuth_deg"] for b in beams]
                        logger.info(
                            "[Radar Beams] %s: %d beams, az=[%.1f to %.1f], target_bubble=%s",
                            agent_id,
                            len(beams),
                            min(azimuths),
                            max(azimuths),
                            target_bubble,
                        )

                    updated_fov["beams"] = beams
                else:
                    logger.info(
                        "[Radar Beams] Show on but missing lat/lon for %s, skipping beams",
                        agent_id,
                    )
                    updated_fov["beams"] = []
            else:
                logger.info(
                    "[Radar Beams] Show on but no position for %s, skipping beams",
                    agent_id,
                )
                updated_fov["beams"] = []
        else:
            updated_fov["beams"] = []

        return updated_fov

    def initialize(self, agent_id: str, initial_data: Dict[str, Any]) -> Dict[str, Any]:
        return initial_data.copy() if initial_data else {}
