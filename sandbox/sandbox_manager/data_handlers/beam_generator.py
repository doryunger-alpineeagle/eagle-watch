"""
Generate radar beam (start/end) coordinates for sandbox FOV injection.

Beams are defined from drone position with radar offset -90°. Output format
matches gcs_be parse_structured_fov_message: start_lat/lon/alt, end_lat/lon/alt,
azimuth_deg, elevation_deg, timestamp.

Supports three modes:
- Simple mode: Uniform grid across full FOV
- Artificial horizon mode: Three-zone beam generation for horizon display
  - Green zone: No beams below GREEN_TOP_DEG (frontend fills green)
  - Orange zone: Beams with forced low end_alt (triggers hasGroundContact)
  - Red zone: Beams with geometric end_alt
- Target bubble mode: Circular beam pattern for focused scanning
  - Circle radius depends on marker distance (closer = larger)
"""

import math
import time
from typing import Any, Dict, List

METERS_PER_DEG_LAT = 111320.0

GREEN_TOP_DEG = -5.0
ORANGE_TOP_DEG = 10.0
GROUND_CONTACT_END_ALT_M = 40.0

TARGET_BUBBLE_MIN_DISTANCE_M = 100.0
TARGET_BUBBLE_MAX_DISTANCE_M = 2000.0
TARGET_BUBBLE_MIN_RADIUS_DEG = 5.0
TARGET_BUBBLE_MAX_RADIUS_DEG = 30.0


def _to_rad(deg: float) -> float:
    return math.radians(deg)


def generate_beams(
    lat_deg: float,
    lon_deg: float,
    alt_m: float,
    heading_deg: float,
    min_azimuth_deg: float = -60.0,
    max_azimuth_deg: float = 60.0,
    min_elevation_deg: float = -36.0,
    max_elevation_deg: float = 36.0,
    range_m: float = 2000.0,
    radar_offset_deg: float = -90.0,
    num_elevation_steps: int = 13,
    num_azimuth_steps: int = 25,
    timestamp: float = None,
    artificial_horizon: bool = False,
    target_bubble: bool = False,
    marker_distance_m: float = None,
    center_azimuth_deg: float = None,
    center_elevation_deg: float = 0.0,
    fov_min_azimuth_deg: float = None,
    fov_max_azimuth_deg: float = None,
    fov_min_elevation_deg: float = None,
    fov_max_elevation_deg: float = None,
) -> List[Dict[str, Any]]:
    """
    Generate beams in a uniform grid across the FOV.

    Args:
        lat_deg: Latitude of drone in degrees
        lon_deg: Longitude of drone in degrees
        alt_m: Altitude of drone in meters
        heading_deg: Heading of drone in degrees (NED yaw)
        min_azimuth_deg: Minimum azimuth angle in degrees (default -60)
        max_azimuth_deg: Maximum azimuth angle in degrees (default 60)
        min_elevation_deg: Minimum elevation angle in degrees (default -36)
        max_elevation_deg: Maximum elevation angle in degrees (default 36)
        range_m: Beam range in meters (default 2000)
        radar_offset_deg: Radar mount offset from heading (default -90)
        num_elevation_steps: Number of elevation steps in grid (default 13)
        num_azimuth_steps: Number of azimuth steps in grid (default 25)
        timestamp: Beam timestamp (default: current time)
        artificial_horizon: If True, generate beams for artificial horizon display
            with three zones (green/orange/red). If False, uniform grid.
        target_bubble: If True, generate beams in a circular pattern.
        marker_distance_m: Distance to marker in meters (required for target_bubble).
        center_azimuth_deg: Bubble azimuth center (defaults to midpoint of az range).
        center_elevation_deg: Bubble elevation center (default 0).
        fov_min_azimuth_deg: FOV clipping bound (left).
        fov_max_azimuth_deg: FOV clipping bound (right).
        fov_min_elevation_deg: FOV clipping bound (bottom).
        fov_max_elevation_deg: FOV clipping bound (top).

    Returns:
        List of beam dictionaries with start/end coordinates
    """
    if timestamp is None:
        timestamp = time.time()

    lat_rad = _to_rad(lat_deg)
    radar_forward_deg = heading_deg + radar_offset_deg

    if target_bubble and marker_distance_m is not None:
        if center_azimuth_deg is None:
            center_azimuth_deg = (min_azimuth_deg + max_azimuth_deg) / 2.0
        return _generate_target_bubble_beams(
            lat_deg=lat_deg,
            lon_deg=lon_deg,
            alt_m=alt_m,
            lat_rad=lat_rad,
            radar_forward_deg=radar_forward_deg,
            range_m=range_m,
            marker_distance_m=marker_distance_m,
            center_azimuth_deg=center_azimuth_deg,
            center_elevation_deg=center_elevation_deg,
            num_azimuth_steps=num_azimuth_steps,
            num_elevation_steps=num_elevation_steps,
            timestamp=timestamp,
            fov_min_az=fov_min_azimuth_deg,
            fov_max_az=fov_max_azimuth_deg,
            fov_min_el=fov_min_elevation_deg,
            fov_max_el=fov_max_elevation_deg,
        )

    if artificial_horizon:
        return _generate_artificial_horizon_beams(
            lat_deg=lat_deg,
            lon_deg=lon_deg,
            alt_m=alt_m,
            lat_rad=lat_rad,
            radar_forward_deg=radar_forward_deg,
            min_azimuth_deg=min_azimuth_deg,
            max_azimuth_deg=max_azimuth_deg,
            min_elevation_deg=min_elevation_deg,
            max_elevation_deg=max_elevation_deg,
            range_m=range_m,
            num_azimuth_steps=num_azimuth_steps,
            timestamp=timestamp,
        )

    beams: List[Dict[str, Any]] = []

    for el_idx in range(num_elevation_steps):
        if num_elevation_steps > 1:
            el_deg = min_elevation_deg + (max_elevation_deg - min_elevation_deg) * (
                el_idx / (num_elevation_steps - 1)
            )
        else:
            el_deg = (min_elevation_deg + max_elevation_deg) / 2

        for az_idx in range(num_azimuth_steps):
            if num_azimuth_steps > 1:
                az_deg = min_azimuth_deg + (max_azimuth_deg - min_azimuth_deg) * (
                    az_idx / (num_azimuth_steps - 1)
                )
            else:
                az_deg = (min_azimuth_deg + max_azimuth_deg) / 2

            beam_compass_deg = radar_forward_deg + az_deg
            beam_compass_rad = _to_rad(beam_compass_deg)
            el_rad = _to_rad(el_deg)

            cn = math.cos(el_rad) * math.cos(beam_compass_rad)
            ce = math.cos(el_rad) * math.sin(beam_compass_rad)
            cu = math.sin(el_rad)

            d_lat_deg = (range_m / METERS_PER_DEG_LAT) * cn
            d_lon_deg = (range_m / (METERS_PER_DEG_LAT * math.cos(lat_rad))) * ce
            d_alt_m = range_m * cu

            end_alt = alt_m + d_alt_m

            beam = {
                "start_lat": lat_deg,
                "start_lon": lon_deg,
                "start_alt": alt_m,
                "end_lat": lat_deg + d_lat_deg,
                "end_lon": lon_deg + d_lon_deg,
                "end_alt": end_alt,
                "azimuth_deg": az_deg,
                "elevation_deg": el_deg,
                "timestamp": timestamp,
            }
            beams.append(beam)

    return beams


def _generate_artificial_horizon_beams(
    lat_deg: float,
    lon_deg: float,
    alt_m: float,
    lat_rad: float,
    radar_forward_deg: float,
    min_azimuth_deg: float,
    max_azimuth_deg: float,
    min_elevation_deg: float,
    max_elevation_deg: float,
    range_m: float,
    num_azimuth_steps: int,
    timestamp: float,
) -> List[Dict[str, Any]]:
    """
    Generate beams for artificial horizon display with three zones.

    Zones:
    - Green zone (min_elevation to GREEN_TOP_DEG): No beams, frontend fills green
    - Orange zone (GREEN_TOP_DEG to ORANGE_TOP_DEG): Forced low end_alt for ground contact
    - Red zone (ORANGE_TOP_DEG to max_elevation): Geometric end_alt

    Frontend coloring rule: hasGroundContact = (altitudeDrop > 20 OR end_alt < 50)
    """
    beams: List[Dict[str, Any]] = []

    orange_el_min = max(min_elevation_deg, GREEN_TOP_DEG)
    orange_el_max = min(max_elevation_deg, ORANGE_TOP_DEG)

    red_el_min = max(min_elevation_deg, ORANGE_TOP_DEG)
    red_el_max = max_elevation_deg

    bands = []
    if orange_el_max > orange_el_min:
        bands.append((orange_el_min, orange_el_max, True))
    if red_el_max > red_el_min:
        bands.append((red_el_min, red_el_max, False))

    num_el_per_band = 13

    for el_min, el_max, force_ground_contact in bands:
        el_range = el_max - el_min
        if el_range <= 0:
            continue

        for el_idx in range(num_el_per_band):
            if num_el_per_band > 1:
                el_deg = el_min + el_range * (el_idx / (num_el_per_band - 1))
            else:
                el_deg = (el_min + el_max) / 2

            for az_idx in range(num_azimuth_steps):
                if num_azimuth_steps > 1:
                    az_deg = min_azimuth_deg + (max_azimuth_deg - min_azimuth_deg) * (
                        az_idx / (num_azimuth_steps - 1)
                    )
                else:
                    az_deg = (min_azimuth_deg + max_azimuth_deg) / 2

                beam_compass_deg = radar_forward_deg + az_deg
                beam_compass_rad = _to_rad(beam_compass_deg)
                el_rad = _to_rad(el_deg)

                cn = math.cos(el_rad) * math.cos(beam_compass_rad)
                ce = math.cos(el_rad) * math.sin(beam_compass_rad)
                cu = math.sin(el_rad)

                d_lat_deg = (range_m / METERS_PER_DEG_LAT) * cn
                d_lon_deg = (range_m / (METERS_PER_DEG_LAT * math.cos(lat_rad))) * ce
                d_alt_m = range_m * cu

                if force_ground_contact:
                    end_alt = GROUND_CONTACT_END_ALT_M
                else:
                    end_alt = alt_m + d_alt_m

                beam = {
                    "start_lat": lat_deg,
                    "start_lon": lon_deg,
                    "start_alt": alt_m,
                    "end_lat": lat_deg + d_lat_deg,
                    "end_lon": lon_deg + d_lon_deg,
                    "end_alt": end_alt,
                    "azimuth_deg": az_deg,
                    "elevation_deg": el_deg,
                    "timestamp": timestamp,
                }
                beams.append(beam)

    return beams


def _generate_target_bubble_beams(
    lat_deg: float,
    lon_deg: float,
    alt_m: float,
    lat_rad: float,
    radar_forward_deg: float,
    range_m: float,
    marker_distance_m: float,
    center_azimuth_deg: float,
    center_elevation_deg: float,
    num_azimuth_steps: int,
    num_elevation_steps: int,
    timestamp: float,
    fov_min_az: float = None,
    fov_max_az: float = None,
    fov_min_el: float = None,
    fov_max_el: float = None,
) -> List[Dict[str, Any]]:
    """
    Generate beams in a filled circular pattern for target bubble mode.

    The circle is centered at (center_azimuth_deg, center_elevation_deg) and
    its radius (in degrees) depends on marker distance (closer = larger).
    Beams that fall outside the FOV rectangle are clipped, producing a
    progressive partial-circle effect as the marker approaches any FOV edge.
    """
    beams: List[Dict[str, Any]] = []

    clamped_distance = max(
        TARGET_BUBBLE_MIN_DISTANCE_M,
        min(TARGET_BUBBLE_MAX_DISTANCE_M, marker_distance_m),
    )
    normalized_distance = (clamped_distance - TARGET_BUBBLE_MIN_DISTANCE_M) / (
        TARGET_BUBBLE_MAX_DISTANCE_M - TARGET_BUBBLE_MIN_DISTANCE_M
    )
    radius_deg = TARGET_BUBBLE_MAX_RADIUS_DEG - normalized_distance * (
        TARGET_BUBBLE_MAX_RADIUS_DEG - TARGET_BUBBLE_MIN_RADIUS_DEG
    )

    az_step = (2 * radius_deg) / max(num_azimuth_steps - 1, 1)
    el_step = (2 * radius_deg) / max(num_elevation_steps - 1, 1)

    for el_idx in range(num_elevation_steps):
        el_offset = -radius_deg + el_idx * el_step
        el_deg = center_elevation_deg + el_offset

        if fov_min_el is not None and el_deg < fov_min_el:
            continue
        if fov_max_el is not None and el_deg > fov_max_el:
            continue

        for az_idx in range(num_azimuth_steps):
            az_offset = -radius_deg + az_idx * az_step

            distance_from_center = math.sqrt(az_offset**2 + el_offset**2)
            if distance_from_center > radius_deg:
                continue

            az_deg = center_azimuth_deg + az_offset

            if fov_min_az is not None and az_deg < fov_min_az:
                continue
            if fov_max_az is not None and az_deg > fov_max_az:
                continue

            beam_compass_deg = radar_forward_deg + az_deg
            beam_compass_rad = _to_rad(beam_compass_deg)
            el_rad = _to_rad(el_deg)

            cn = math.cos(el_rad) * math.cos(beam_compass_rad)
            ce = math.cos(el_rad) * math.sin(beam_compass_rad)
            cu = math.sin(el_rad)

            d_lat_deg = (range_m / METERS_PER_DEG_LAT) * cn
            d_lon_deg = (range_m / (METERS_PER_DEG_LAT * math.cos(lat_rad))) * ce
            d_alt_m = range_m * cu

            end_alt = alt_m + d_alt_m

            beam = {
                "start_lat": lat_deg,
                "start_lon": lon_deg,
                "start_alt": alt_m,
                "end_lat": lat_deg + d_lat_deg,
                "end_lon": lon_deg + d_lon_deg,
                "end_alt": end_alt,
                "azimuth_deg": az_deg,
                "elevation_deg": el_deg,
                "timestamp": timestamp,
            }
            beams.append(beam)

    return beams
