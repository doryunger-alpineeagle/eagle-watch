import math
from typing import Optional
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the great circle distance between two points on Earth.

    Args:
        lat1, lon1: First point coordinates
        lat2, lon2: Second point coordinates

    Returns:
        Distance in meters
    """
    R = 6371000

    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)

    dlat = lat2_rad - lat1_rad
    dlon = lon2_rad - lon1_rad

    a = math.sin(dlat / 2) * math.sin(dlat / 2) + math.cos(lat1_rad) * math.cos(
        lat2_rad
    ) * math.sin(dlon / 2) * math.sin(dlon / 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return R * c


def point_to_line_distance(
    point: tuple[float, float],
    line_start: tuple[float, float],
    line_end: tuple[float, float],
) -> float:
    """
    Calculate the distance from a point to a line segment.

    Args:
        point: (lat, lon) of the point
        line_start: (lat, lon) of line start
        line_end: (lat, lon) of line end

    Returns:
        Distance in meters
    """
    try:
        if not all(isinstance(p, (int, float)) for p in point + line_start + line_end):
            logger.error(
                f"Invalid coordinate types: point={point}, start={line_start}, end={line_end}"
            )
            return float("inf")

        px, py = point
        x1, y1 = line_start
        x2, y2 = line_end

        if any(math.isnan(p) or math.isinf(p) for p in [px, py, x1, y1, x2, y2]):
            logger.error(
                f"Invalid coordinate values: point={point}, start={line_start}, end={line_end}"
            )
            return float("inf")

        A = px - x1
        B = py - y1
        C = x2 - x1
        D = y2 - y1

        dot = A * C + B * D
        len_sq = C * C + D * D

        if len_sq == 0:
            return haversine_distance(px, py, x1, y1)

        param = dot / len_sq

        if param < 0:
            return haversine_distance(px, py, x1, y1)
        elif param > 1:
            return haversine_distance(px, py, x2, y2)
        else:
            x = x1 + param * C
            y = y1 + param * D
            return haversine_distance(px, py, x, y)

    except Exception as e:
        logger.error(f"Error in point_to_line_distance: {e}")
        return float("inf")


def simplify_path(
    path: list[dict[str, float]], simplification_factor: int
) -> list[dict[str, float]]:
    """
    Simplify a path by removing every nth vertex.

    Args:
        path: List of position points

    Returns:
        Simplified path with fewer vertices
    """
    if len(path) <= 2:
        return path

    simplified = []
    for i in range(0, len(path), simplification_factor):
        simplified.append(path[i])

    if simplified[-1] != path[-1]:
        simplified.append(path[-1])

    return simplified


def should_update_orbit(
    current_orbit: Optional[dict[str, any]], new_orbit: dict[str, any]
) -> bool:
    """
    Determine if orbit should be updated based on distance thresholds.

    Args:
        current_orbit: Current orbit data (can be None)
        new_orbit: New orbit data

    Returns:
        True if orbit should be updated, False otherwise
    """
    POSITION_THRESHOLD_METERS = 50
    RADIUS_THRESHOLD_METERS = 100

    if not current_orbit:
        return True

    if not all(key in new_orbit for key in ["lon", "lat", "radius"]):
        logger.warning("New orbit data missing required fields")
        return False

    if not all(key in current_orbit for key in ["lon", "lat", "radius"]):
        logger.warning("Current orbit data missing required fields")
        return True

    distance = haversine_distance(
        current_orbit["lat"], current_orbit["lon"], new_orbit["lat"], new_orbit["lon"]
    )

    if distance > POSITION_THRESHOLD_METERS:
        return True

    radius_diff = abs(new_orbit["radius"] - current_orbit["radius"])
    if radius_diff > RADIUS_THRESHOLD_METERS:
        return True

    logger.debug(
        f"Orbit changes within thresholds: position={distance:.2f}m, radius={radius_diff}m"
    )
    return False


def should_update_geofence(
    current_geofence: Optional[dict[str, any]], new_geofence: dict[str, any]
) -> bool:
    """
    Determine if geofence should be updated based on distance thresholds.

    Args:
        current_geofence: Current geofence data (can be None)
        new_geofence: New geofence data

    Returns:
        True if geofence should be updated, False otherwise
    """
    POSITION_THRESHOLD_METERS = 50
    RADIUS_THRESHOLD_METERS = 100

    if not current_geofence:
        return True

    if not all(key in new_geofence for key in ["lon", "lat", "radius"]):
        logger.warning("New geofence data missing required fields")
        return False

    if not all(key in current_geofence for key in ["lon", "lat", "radius"]):
        logger.warning("Current geofence data missing required fields")
        return True

    distance = haversine_distance(
        current_geofence["lat"],
        current_geofence["lon"],
        new_geofence["lat"],
        new_geofence["lon"],
    )

    if distance > POSITION_THRESHOLD_METERS:
        logger.info(
            f"Geofence position changed by {distance:.2f}m, exceeding threshold of {POSITION_THRESHOLD_METERS}m"
        )
        return True

    radius_diff = abs(new_geofence["radius"] - current_geofence["radius"])
    if radius_diff > RADIUS_THRESHOLD_METERS:
        logger.info(
            f"Geofence radius changed by {radius_diff}m, exceeding threshold of {RADIUS_THRESHOLD_METERS}m"
        )
        return True

    logger.debug(
        f"Geofence changes within thresholds: position={distance:.2f}m, radius={radius_diff}m"
    )
    return False
