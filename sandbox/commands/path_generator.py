"""Path generator utilities for creating smooth waypoint paths."""

import math
import logging
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


def generate_rectangle_perimeter(
    center_lat: float,
    center_lon: float,
    center_alt: float,
    width_meters: float,
    height_meters: float,
    rotation_degrees: float = 0.0,
) -> List[Dict[str, float]]:
    """
    Generate perimeter points for a rectangle from center point and dimensions.

    Args:
        center_lat: Latitude of rectangle center
        center_lon: Longitude of rectangle center
        center_alt: Altitude of rectangle
        width_meters: Width of rectangle in meters (east-west direction)
        height_meters: Height of rectangle in meters (north-south direction)
        rotation_degrees: Rotation angle in degrees (0 = north-south aligned, default: 0.0)

    Returns:
        List of 4 perimeter points defining the rectangle
    """
    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(center_lat))

    half_width_lat = (width_meters / 2.0) / meters_per_degree_lat
    half_width_lon = (width_meters / 2.0) / meters_per_degree_lon
    half_height_lat = (height_meters / 2.0) / meters_per_degree_lat
    half_height_lon = (height_meters / 2.0) / meters_per_degree_lon

    rotation_rad = math.radians(rotation_degrees)

    corners = [
        (-half_width_lon, -half_height_lat),
        (half_width_lon, -half_height_lat),
        (half_width_lon, half_height_lat),
        (-half_width_lon, half_height_lat),
    ]

    perimeter_points = []
    for lon_offset, lat_offset in corners:
        rotated_lon = lon_offset * math.cos(rotation_rad) - lat_offset * math.sin(
            rotation_rad
        )
        rotated_lat = lon_offset * math.sin(rotation_rad) + lat_offset * math.cos(
            rotation_rad
        )

        perimeter_points.append(
            {
                "latitude": center_lat + rotated_lat,
                "longitude": center_lon + rotated_lon,
                "altitude": center_alt,
            }
        )

    return perimeter_points


def generate_polygon_perimeter(
    center_lat: float,
    center_lon: float,
    center_alt: float,
    radius_meters: float,
    num_sides: int,
    rotation_degrees: float = 0.0,
) -> List[Dict[str, float]]:
    """
    Generate perimeter points for a regular polygon from center point and radius.

    Args:
        center_lat: Latitude of polygon center
        center_lon: Longitude of polygon center
        center_alt: Altitude of polygon
        radius_meters: Distance from center to vertices in meters
        num_sides: Number of sides (3 = triangle, 4 = square, 5 = pentagon, etc.)
        rotation_degrees: Rotation angle in degrees (default: 0.0)

    Returns:
        List of perimeter points defining the polygon
    """
    if num_sides < 3:
        raise ValueError("Polygon must have at least 3 sides")

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(center_lat))

    radius_lat = radius_meters / meters_per_degree_lat
    radius_lon = radius_meters / meters_per_degree_lon

    angle_step = 2 * math.pi / num_sides
    start_angle = math.radians(rotation_degrees)

    perimeter_points = []
    for i in range(num_sides):
        angle = start_angle + i * angle_step

        lat_offset = radius_lat * math.sin(angle)
        lon_offset = radius_lon * math.cos(angle)

        perimeter_points.append(
            {
                "latitude": center_lat + lat_offset,
                "longitude": center_lon + lon_offset,
                "altitude": center_alt,
            }
        )

    return perimeter_points


def calculate_distance_meters(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """
    Calculate distance between two points in meters using Haversine formula.

    Args:
        lat1: Latitude of first point
        lon1: Longitude of first point
        lat2: Latitude of second point
        lon2: Longitude of second point

    Returns:
        Distance in meters
    """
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

    distance = R * c
    return distance


def calculate_bearing_degrees(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """
    Calculate bearing (heading) from point 1 to point 2 in degrees.

    Args:
        lat1: Starting latitude
        lon1: Starting longitude
        lat2: Ending latitude
        lon2: Ending longitude

    Returns:
        Bearing in degrees (0-360, where 0 = North, 90 = East)
    """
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


def ensure_minimum_distance(
    start_pos: Dict[str, float],
    end_pos: Dict[str, float],
    min_distance_m: float = 200.0,
) -> Tuple[Dict[str, float], Dict[str, float], bool]:
    """
    Ensure minimum distance between two positions by adjusting waypoints if needed.

    If the distance is less than min_distance_m, this function adjusts the positions
    to ensure the minimum distance is met. It moves the end position away from the
    start position along the bearing between them.

    Special case: If horizontal distance is very small (< 1m) but there's a significant
    altitude difference, the minimum distance requirement is relaxed to allow
    vertical-only transitions (e.g., for landing).

    Args:
        start_pos: Starting position with lat, lon, alt
        end_pos: Ending position with lat, lon, alt
        min_distance_m: Minimum required distance in meters (default: 200.0)

    Returns:
        Tuple of (adjusted_start_pos, adjusted_end_pos, was_adjusted)
        where was_adjusted is True if positions were modified
    """
    horizontal_distance = calculate_distance_meters(
        start_pos["latitude"],
        start_pos["longitude"],
        end_pos["latitude"],
        end_pos["longitude"],
    )

    altitude_diff = abs(end_pos.get("altitude", 0.0) - start_pos.get("altitude", 0.0))

    if horizontal_distance < 1.0 and altitude_diff > 10.0:
        logger.info(
            f"Vertical-only transition detected (horizontal={horizontal_distance:.2f}m, "
            f"altitude_diff={altitude_diff:.1f}m): allowing transition without horizontal adjustment"
        )
        return start_pos.copy(), end_pos.copy(), False

    if horizontal_distance >= min_distance_m:
        return start_pos.copy(), end_pos.copy(), False

    bearing = calculate_bearing_degrees(
        start_pos["latitude"],
        start_pos["longitude"],
        end_pos["latitude"],
        end_pos["longitude"],
    )

    new_lat, new_lon = calculate_point_at_distance(
        start_pos["latitude"],
        start_pos["longitude"],
        bearing,
        min_distance_m,
    )

    adjusted_end = {
        "latitude": new_lat,
        "longitude": new_lon,
        "altitude": end_pos.get("altitude", start_pos.get("altitude", 0.0)),
    }

    logger.info(
        f"Adjusted end position for minimum distance: {horizontal_distance:.1f}m -> {min_distance_m}m"
    )

    return start_pos.copy(), adjusted_end, True


def calculate_point_at_distance(
    lat: float, lon: float, bearing_deg: float, distance_meters: float
) -> Tuple[float, float]:
    """
    Calculate a point at a given distance and bearing from a starting point.

    Args:
        lat: Starting latitude
        lon: Starting longitude
        bearing_deg: Bearing in degrees (0 = north, 90 = east)
        distance_meters: Distance in meters

    Returns:
        Tuple of (latitude, longitude) for the new point
    """
    R = 6371000.0

    lat1_rad = math.radians(lat)
    lon1_rad = math.radians(lon)
    bearing_rad = math.radians(bearing_deg)

    angular_distance = distance_meters / R

    lat2_rad = math.asin(
        math.sin(lat1_rad) * math.cos(angular_distance)
        + math.cos(lat1_rad) * math.sin(angular_distance) * math.cos(bearing_rad)
    )

    lon2_rad = lon1_rad + math.atan2(
        math.sin(bearing_rad) * math.sin(angular_distance) * math.cos(lat1_rad),
        math.cos(angular_distance) - math.sin(lat1_rad) * math.sin(lat2_rad),
    )

    return (math.degrees(lat2_rad), math.degrees(lon2_rad))


def modify_waypoints_for_heading_transition(
    waypoints: List[Dict[str, Any]],
    start_heading: float,
    target_heading: float,
    transition_distance: float = 200.0,
    from_end: bool = False,
) -> List[Dict[str, Any]]:
    """
    No-op function - returns waypoints unchanged.
    Transition logic has been removed.
    """
    return waypoints


def _resample_by_arc_length(
    dense_points: List[Dict[str, float]],
    speed_mps: float,
    update_rate: float,
) -> List[Dict[str, float]]:
    """
    Resample a densely-sampled curve at uniform arc-length intervals.

    Args:
        dense_points: Densely sampled points along a curve (lat, lon, alt)
        speed_mps: Desired constant speed in meters per second
        update_rate: Waypoint updates per second

    Returns:
        Waypoints spaced at uniform arc-length intervals for constant speed
    """
    if len(dense_points) < 2:
        return list(dense_points)

    cum_lengths = [0.0]
    for i in range(1, len(dense_points)):
        seg = calculate_distance_meters(
            dense_points[i - 1]["latitude"],
            dense_points[i - 1]["longitude"],
            dense_points[i]["latitude"],
            dense_points[i]["longitude"],
        )
        alt_diff = abs(
            dense_points[i].get("altitude", 0.0)
            - dense_points[i - 1].get("altitude", 0.0)
        )
        seg_3d = math.sqrt(seg**2 + alt_diff**2)
        cum_lengths.append(cum_lengths[-1] + seg_3d)

    total_arc_length = cum_lengths[-1]
    if total_arc_length < 0.1:
        return [dense_points[-1]]

    distance_per_waypoint = speed_mps / update_rate if update_rate > 0 else speed_mps
    num_waypoints = max(2, int(total_arc_length / distance_per_waypoint) + 1)

    waypoints = []
    dense_idx = 0

    for i in range(num_waypoints):
        target_length = (
            (i / (num_waypoints - 1)) * total_arc_length if num_waypoints > 1 else 0.0
        )

        while (
            dense_idx < len(cum_lengths) - 2
            and cum_lengths[dense_idx + 1] < target_length
        ):
            dense_idx += 1

        seg_start_len = cum_lengths[dense_idx]
        seg_end_len = (
            cum_lengths[dense_idx + 1]
            if dense_idx + 1 < len(cum_lengths)
            else seg_start_len
        )
        seg_len = seg_end_len - seg_start_len

        if seg_len > 0:
            frac = (target_length - seg_start_len) / seg_len
        else:
            frac = 0.0
        frac = max(0.0, min(1.0, frac))

        p0 = dense_points[dense_idx]
        p1 = dense_points[min(dense_idx + 1, len(dense_points) - 1)]

        waypoints.append(
            {
                "latitude": p0["latitude"] + (p1["latitude"] - p0["latitude"]) * frac,
                "longitude": p0["longitude"]
                + (p1["longitude"] - p0["longitude"]) * frac,
                "altitude": p0.get("altitude", 0.0)
                + (p1.get("altitude", 0.0) - p0.get("altitude", 0.0)) * frac,
            }
        )

    return waypoints


def generate_hermite_spline(
    start: Dict[str, float],
    start_heading_deg: float,
    end: Dict[str, float],
    end_heading_deg: float,
    speed_mps: float,
    update_rate: float = 10.0,
    heading_change_threshold_deg: float = 5.0,
) -> List[Dict[str, float]]:
    """
    Generate waypoints along a Hermite spline that respects start and end headings.

    Hermite splines are ideal for aviation/drone paths because they:
    - Guarantee smooth transitions (C¹ continuity)
    - Respect specified heading directions at waypoints
    - Automatically adapt curve tightness based on distance and heading change
    - Stay close to straight lines for small heading changes

    Uses arc-length parameterization to maintain constant speed throughout the curve.

    Args:
        start: Starting position with lat, lon, alt
        start_heading_deg: Starting heading in degrees (0-360, 0=North)
        end: Ending position with lat, lon, alt
        end_heading_deg: Ending heading in degrees (0-360, 0=North)
        speed_mps: Speed in meters per second
        update_rate: Waypoint updates per second (default: 10.0)
        heading_change_threshold_deg: Minimum heading change to use spline (default: 5.0)

    Returns:
        List of waypoints along the Hermite spline path
    """
    start_lat = start["latitude"]
    start_lon = start["longitude"]
    start_alt = start.get("altitude", 0.0)

    end_lat = end["latitude"]
    end_lon = end["longitude"]
    end_alt = end.get("altitude", 0.0)

    distance = calculate_distance_meters(start_lat, start_lon, end_lat, end_lon)

    if distance < 0.1:
        return [end]

    heading_diff = abs(end_heading_deg - start_heading_deg)
    heading_diff = min(heading_diff, 360 - heading_diff)

    if heading_diff < heading_change_threshold_deg:
        return generate_waypoints_between(start, end, speed_mps, update_rate)

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(start_lat))

    start_heading_rad = math.radians(start_heading_deg)
    end_heading_rad = math.radians(end_heading_deg)

    tangent_scale = distance * 0.3
    if heading_diff > 45:
        tangent_scale *= heading_diff / 45.0

    start_tangent_lat = (tangent_scale / meters_per_degree_lat) * math.cos(
        start_heading_rad
    )
    start_tangent_lon = (tangent_scale / meters_per_degree_lon) * math.sin(
        start_heading_rad
    )

    end_tangent_lat = (tangent_scale / meters_per_degree_lat) * math.cos(
        end_heading_rad
    )
    end_tangent_lon = (tangent_scale / meters_per_degree_lon) * math.sin(
        end_heading_rad
    )

    num_dense_samples = max(500, int(distance / 0.5))

    dense_points = []
    for i in range(num_dense_samples):
        t = i / (num_dense_samples - 1) if num_dense_samples > 1 else 0.0

        h00 = 2 * t**3 - 3 * t**2 + 1
        h10 = t**3 - 2 * t**2 + t
        h01 = -2 * t**3 + 3 * t**2
        h11 = t**3 - t**2

        lat = (
            h00 * start_lat
            + h10 * start_tangent_lat
            + h01 * end_lat
            + h11 * end_tangent_lat
        )

        lon = (
            h00 * start_lon
            + h10 * start_tangent_lon
            + h01 * end_lon
            + h11 * end_tangent_lon
        )

        alt = start_alt + (end_alt - start_alt) * t

        dense_points.append({"latitude": lat, "longitude": lon, "altitude": alt})

    waypoints = _resample_by_arc_length(dense_points, speed_mps, update_rate)

    logger.debug(
        f"Generated {len(waypoints)} waypoints for Hermite spline "
        f"(distance={distance:.1f}m, heading_change={heading_diff:.1f}°, "
        f"start_heading={start_heading_deg:.1f}°, end_heading={end_heading_deg:.1f}°)"
    )

    return waypoints


def generate_waypoints_between(
    start: Dict[str, float],
    end: Dict[str, float],
    speed_mps: float,
    update_rate: float = 10.0,
) -> List[Dict[str, float]]:
    """
    Generate waypoints between two points based on distance spacing.

    Creates waypoints along a straight line path spaced by distance_per_waypoint.
    Distance per waypoint = speed_mps / update_rate (e.g., 12 m/s at 2 Hz = 6m apart).

    Args:
        start: Starting position with lat, lon, alt
        end: Ending position with lat, lon, alt
        speed_mps: Speed in meters per second
        update_rate: Waypoint updates per second (default: 10.0)

    Returns:
        List of waypoints including start and end points, spaced by distance
    """
    start_lat = start["latitude"]
    start_lon = start["longitude"]
    start_alt = start.get("altitude", 0.0)

    end_lat = end["latitude"]
    end_lon = end["longitude"]
    end_alt = end.get("altitude", 0.0)

    horizontal_distance = calculate_distance_meters(
        start_lat, start_lon, end_lat, end_lon
    )

    vertical_distance = abs(end_alt - start_alt)

    total_distance = math.sqrt(horizontal_distance**2 + vertical_distance**2)

    if total_distance < 0.1:
        return [end]

    distance_per_waypoint = speed_mps / update_rate if update_rate > 0 else speed_mps

    num_waypoints = max(2, int(total_distance / distance_per_waypoint) + 1)

    waypoints = []
    for i in range(num_waypoints):
        progress = i / (num_waypoints - 1) if num_waypoints > 1 else 0.0

        lat = start_lat + (end_lat - start_lat) * progress
        lon = start_lon + (end_lon - start_lon) * progress
        alt = start_alt + (end_alt - start_alt) * progress

        waypoints.append(
            {
                "latitude": lat,
                "longitude": lon,
                "altitude": alt,
            }
        )

    logger.debug(
        f"Generated {len(waypoints)} waypoints for {total_distance:.1f}m path "
        f"at {speed_mps}m/s, spacing={distance_per_waypoint:.2f}m (update_rate={update_rate}Hz)"
    )

    return waypoints


def generate_heading_transition_arc(
    start_pos: Dict[str, float],
    start_heading_deg: float,
    end_pos: Dict[str, float],
    end_heading_deg: float,
    min_spacing_m: float = 100.0,
    speed_mps: float = 12.0,
    update_rate: float = 10.0,
    min_turn_radius: float = 200.0,
    max_curve_factor: float = 5.0,
) -> List[Dict[str, float]]:
    """
    Generate waypoints for a smooth heading transition arc using Hermite splines.

    This creates a curved path that smoothly transitions from the start heading
    to the end heading while moving from start_pos to end_pos.

    Args:
        start_pos: Starting position with lat, lon, alt
        start_heading_deg: Starting heading in degrees (NED: 0=North, 90=East)
        end_pos: Ending position with lat, lon, alt
        end_heading_deg: Ending heading in degrees (NED: 0=North, 90=East)
        min_spacing_m: Minimum spacing between waypoints in meters (default: 100.0)
        speed_mps: Speed in meters per second (default: 12.0)
        update_rate: Updates per second (default: 10.0)
        min_turn_radius: Minimum turn radius in meters (default: 200.0)
        max_curve_factor: Maximum curve factor (default: 5.0)

    Returns:
        List of waypoints along the transition arc with lat, lon, alt
    """
    distance = calculate_distance_meters(
        start_pos["latitude"],
        start_pos["longitude"],
        end_pos["latitude"],
        end_pos["longitude"],
    )

    if distance < 1.0:
        logger.debug(
            f"Transition arc: distance too small ({distance:.1f}m), returning end position only"
        )
        return [end_pos.copy()]

    waypoints = generate_hermite_spline(
        start_pos,
        start_heading_deg,
        end_pos,
        end_heading_deg,
        speed_mps,
        update_rate,
    )

    logger.info(
        f"Generated {len(waypoints)} transition arc waypoints "
        f"(distance={distance:.1f}m, start_heading={start_heading_deg:.1f}°, "
        f"end_heading={end_heading_deg:.1f}°)"
    )

    return waypoints


def generate_arc_path_between(
    start: Dict[str, float],
    end: Dict[str, float],
    speed_mps: float,
    update_rate: float = 10.0,
    turn_radius: float = 200.0,
    turn_direction: str = "auto",
) -> List[Dict[str, float]]:
    """
    Generate waypoints along an arc path between two points.

    Uses arc-length parameterization to maintain constant speed throughout the arc.

    Args:
        start: Starting position with lat, lon, alt
        end: Ending position with lat, lon, alt
        speed_mps: Speed in meters per second
        update_rate: Waypoint updates per second (default: 10.0)
        turn_radius: Turn radius in meters (default: 200.0)
        turn_direction: "left", "right", or "auto" (default: "auto")

    Returns:
        List of waypoints along the arc path
    """
    start_lat = start["latitude"]
    start_lon = start["longitude"]
    start_alt = start.get("altitude", 0.0)

    end_lat = end["latitude"]
    end_lon = end["longitude"]
    end_alt = end.get("altitude", 0.0)

    distance = calculate_distance_meters(start_lat, start_lon, end_lat, end_lon)

    if distance < 0.1:
        return [end]

    lat1_rad = math.radians(start_lat)
    lat2_rad = math.radians(end_lat)
    dlon_rad = math.radians(end_lon - start_lon)

    bearing_rad = math.atan2(
        math.sin(dlon_rad) * math.cos(lat2_rad),
        math.cos(lat1_rad) * math.sin(lat2_rad)
        - math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(dlon_rad),
    )

    mid_lat = (start_lat + end_lat) / 2.0
    mid_lon = (start_lon + end_lon) / 2.0

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(lat1_rad)

    if turn_direction == "auto" or turn_direction == "right":
        perpendicular_bearing = bearing_rad + math.pi / 2.0
    else:
        perpendicular_bearing = bearing_rad - math.pi / 2.0

    offset_lat = turn_radius / meters_per_degree_lat * math.cos(perpendicular_bearing)
    offset_lon = turn_radius / meters_per_degree_lon * math.sin(perpendicular_bearing)

    control_lat = mid_lat + offset_lat
    control_lon = mid_lon + offset_lon

    num_dense_samples = max(500, int(distance / 0.5))

    dense_points = []
    for i in range(num_dense_samples):
        t = i / (num_dense_samples - 1) if num_dense_samples > 1 else 0.0

        lat = (1 - t) ** 2 * start_lat + 2 * (1 - t) * t * control_lat + t**2 * end_lat
        lon = (1 - t) ** 2 * start_lon + 2 * (1 - t) * t * control_lon + t**2 * end_lon
        alt = start_alt + (end_alt - start_alt) * t

        dense_points.append({"latitude": lat, "longitude": lon, "altitude": alt})

    waypoints = _resample_by_arc_length(dense_points, speed_mps, update_rate)

    logger.debug(
        f"Generated {len(waypoints)} waypoints for arc path "
        f"(distance={distance:.1f}m, turn_radius={turn_radius}m)"
    )

    return waypoints


def calculate_orbit_tangent_heading(
    angle_on_circle_deg: float, clockwise: bool
) -> float:
    """
    Calculate the tangent heading at a point on an orbit circle.

    The tangent is perpendicular to the radius at that point.
    For CCW orbit: tangent points in the direction of travel (angle + 90°)
    For CW orbit: tangent points in the direction of travel (angle - 90°)

    Args:
        angle_on_circle_deg: Angle on the circle in degrees (0=East, 90=North, etc.)
                             This is the standard math angle, not bearing.
        clockwise: True for clockwise orbit, False for counter-clockwise

    Returns:
        Tangent heading in NED degrees (0=North, 90=East)
    """
    if clockwise:
        tangent_math_angle = angle_on_circle_deg - 90
    else:
        tangent_math_angle = angle_on_circle_deg + 90

    ned_heading = (90 - tangent_math_angle + 360) % 360
    return ned_heading


def calculate_orbit_entry_point(
    approach_position: Dict[str, float],
    orbit_center: Dict[str, float],
    radius: float,
    clockwise: bool,
) -> Tuple[Dict[str, float], float]:
    """
    Calculate the optimal entry point on an orbit circle for smooth entry.

    The optimal entry occurs where the approach direction aligns with the orbit's
    tangent at the entry point, minimizing heading change during entry.

    For CCW orbit: entry is 90° right of the approach direction (East side when approaching from South)
    For CW orbit: entry is 90° left of the approach direction (West side when approaching from South)

    Args:
        approach_position: Current drone position with lat, lon, alt
        orbit_center: Center of orbit with lat, lon, alt
        radius: Orbit radius in meters
        clockwise: True for clockwise orbit, False for counter-clockwise

    Returns:
        Tuple of (entry_position, tangent_heading_ned)
        - entry_position: Dict with lat, lon, alt of entry point on orbit
        - tangent_heading_ned: Heading in NED degrees at entry point
    """
    bearing_to_center = calculate_bearing_degrees(
        approach_position["latitude"],
        approach_position["longitude"],
        orbit_center["latitude"],
        orbit_center["longitude"],
    )

    bearing_math_angle = (90 - bearing_to_center + 360) % 360

    if clockwise:
        entry_math_angle = bearing_math_angle + 90
    else:
        entry_math_angle = bearing_math_angle - 90

    entry_math_angle = (entry_math_angle + 360) % 360

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(orbit_center["latitude"]))

    entry_lat = orbit_center["latitude"] + (radius / meters_per_degree_lat) * math.sin(
        math.radians(entry_math_angle)
    )
    entry_lon = orbit_center["longitude"] + (radius / meters_per_degree_lon) * math.cos(
        math.radians(entry_math_angle)
    )

    entry_position = {
        "latitude": entry_lat,
        "longitude": entry_lon,
        "altitude": orbit_center.get(
            "altitude", approach_position.get("altitude", 0.0)
        ),
    }

    tangent_heading = calculate_orbit_tangent_heading(entry_math_angle, clockwise)

    logger.debug(
        f"Orbit entry: approach_bearing={bearing_to_center:.1f}°, "
        f"entry_angle={entry_math_angle:.1f}°, tangent_heading={tangent_heading:.1f}°"
    )

    return entry_position, tangent_heading


def calculate_orbit_exit_point(
    orbit_center: Dict[str, float],
    radius: float,
    clockwise: bool,
    target_position: Dict[str, float],
) -> Tuple[Dict[str, float], float]:
    """
    Calculate the optimal exit point on an orbit circle for smooth exit.

    The optimal exit occurs where the tangent direction points toward the
    next target, minimizing heading change during exit.

    For CCW orbit: exit from the left side of the target direction
    For CW orbit: exit from the right side of the target direction

    Args:
        orbit_center: Center of orbit with lat, lon, alt
        radius: Orbit radius in meters
        clockwise: True for clockwise orbit, False for counter-clockwise
        target_position: Next waypoint/target position with lat, lon

    Returns:
        Tuple of (exit_position, tangent_heading_ned)
        - exit_position: Dict with lat, lon, alt of exit point on orbit
        - tangent_heading_ned: Heading in NED degrees at exit point
    """
    bearing_to_target = calculate_bearing_degrees(
        orbit_center["latitude"],
        orbit_center["longitude"],
        target_position["latitude"],
        target_position["longitude"],
    )

    target_math_angle = (90 - bearing_to_target + 360) % 360

    if clockwise:
        exit_math_angle = target_math_angle + 90
    else:
        exit_math_angle = target_math_angle - 90

    exit_math_angle = (exit_math_angle + 360) % 360

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(orbit_center["latitude"]))

    exit_lat = orbit_center["latitude"] + (radius / meters_per_degree_lat) * math.sin(
        math.radians(exit_math_angle)
    )
    exit_lon = orbit_center["longitude"] + (radius / meters_per_degree_lon) * math.cos(
        math.radians(exit_math_angle)
    )

    exit_position = {
        "latitude": exit_lat,
        "longitude": exit_lon,
        "altitude": orbit_center.get("altitude", 0.0),
    }

    tangent_heading = calculate_orbit_tangent_heading(exit_math_angle, clockwise)

    logger.debug(
        f"Orbit exit: target_bearing={bearing_to_target:.1f}°, "
        f"exit_angle={exit_math_angle:.1f}°, tangent_heading={tangent_heading:.1f}°"
    )

    return exit_position, tangent_heading


def generate_orbit_waypoints(
    center_lat: float,
    center_lon: float,
    altitude: float,
    radius: float,
    start_angle_deg: float,
    end_angle_deg: float,
    clockwise: bool,
    speed_mps: float,
    update_rate: float = 10.0,
    num_orbits: float = 1.0,
) -> List[Dict[str, Any]]:
    """
    Generate waypoints around an orbit arc with proper yaw values.

    Waypoints are generated from start_angle to end_angle (or for num_orbits
    full orbits if end_angle equals start_angle), following the specified
    direction (CW or CCW).

    Args:
        center_lat: Latitude of orbit center
        center_lon: Longitude of orbit center
        altitude: Altitude of orbit
        radius: Orbit radius in meters
        start_angle_deg: Starting angle in math degrees (0=East, 90=North)
        end_angle_deg: Ending angle in math degrees
        clockwise: True for clockwise, False for counter-clockwise
        speed_mps: Speed in meters per second
        update_rate: Waypoint updates per second (default: 10.0)
        num_orbits: Number of complete orbits (default: 1.0)

    Returns:
        List of waypoints with global_position and imu_data (including yaw)
    """
    circumference = 2 * math.pi * radius
    total_distance = circumference * num_orbits

    distance_per_waypoint = speed_mps / update_rate if update_rate > 0 else speed_mps
    num_waypoints = max(8, int(total_distance / distance_per_waypoint) + 1)

    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(center_lat))

    waypoints = []

    total_angle = 360.0 * num_orbits
    if clockwise:
        total_angle = -total_angle

    for i in range(num_waypoints):
        progress = i / (num_waypoints - 1) if num_waypoints > 1 else 0.0
        current_angle = start_angle_deg + progress * total_angle
        current_angle_rad = math.radians(current_angle)

        lat = center_lat + (radius / meters_per_degree_lat) * math.sin(
            current_angle_rad
        )
        lon = center_lon + (radius / meters_per_degree_lon) * math.cos(
            current_angle_rad
        )

        yaw = calculate_orbit_tangent_heading(current_angle, clockwise)

        waypoints.append(
            {
                "global_position": {
                    "latitude": lat,
                    "longitude": lon,
                    "altitude": altitude,
                },
                "imu_data": {
                    "roll": 0.0,
                    "pitch": 0.0,
                    "yaw": yaw,
                },
            }
        )

    logger.info(
        f"Generated {len(waypoints)} orbit waypoints "
        f"(radius={radius:.1f}m, orbits={num_orbits}, "
        f"direction={'CW' if clockwise else 'CCW'})"
    )

    return waypoints


def angle_on_circle_from_position(
    center: Dict[str, float], position: Dict[str, float]
) -> float:
    """
    Calculate the angle (in math degrees) of a position relative to circle center.

    Args:
        center: Circle center with lat, lon
        position: Position on/near circle with lat, lon

    Returns:
        Angle in math degrees (0=East, 90=North, 180=West, 270=South)
    """
    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(center["latitude"]))

    delta_lat = position["latitude"] - center["latitude"]
    delta_lon = position["longitude"] - center["longitude"]

    y = delta_lat * meters_per_degree_lat
    x = delta_lon * meters_per_degree_lon

    angle_rad = math.atan2(y, x)
    angle_deg = math.degrees(angle_rad)

    return (angle_deg + 360) % 360
