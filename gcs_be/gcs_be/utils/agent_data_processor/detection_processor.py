import json
import math
import os
import time
from typing import Any, Dict, Optional

DETECTION_STALE_THRESHOLD_MS = float(os.getenv("DETECTION_STALE_THRESHOLD_MS", 300))
DETECTION_CLEANUP_THRESHOLD_MS = float(
    os.getenv("DETECTION_CLEANUP_THRESHOLD_MS", 10000)
)
DETECTION_EXTRAPOLATION_WINDOW_NS = 3_000_000_000
DETECTION_EXTRAPOLATION_DURATION_MS = 3000


def check_detection_staleness(
    detection: Dict[str, Any],
    current_time_ns: Optional[int] = None,
    stale_threshold_ms: float = DETECTION_STALE_THRESHOLD_MS,
) -> Dict[str, Any]:
    """
    Check if a detection is stale and set potentially_stale flag.

    Args:
        detection: Detection data dict with 'last_update' timestamp (in nanoseconds)
        current_time_ns: Current time in nanoseconds (defaults to now)
        stale_threshold_ms: Threshold in milliseconds after which detection is stale

    Returns:
        Detection dict with 'potentially_stale' flag set appropriately
    """
    if not detection or not isinstance(detection, dict):
        return detection

    if "last_update" not in detection:
        return detection

    if current_time_ns is None:
        current_time_ns = time.time_ns()

    time_since_update_ns = current_time_ns - detection["last_update"]
    time_since_update_ms = time_since_update_ns / 1_000_000

    result = detection.copy()
    result["potentially_stale"] = time_since_update_ms > stale_threshold_ms

    return result


def check_detections_staleness(
    detections: Dict[str, Dict[str, Any]],
    stale_threshold_ms: float = DETECTION_STALE_THRESHOLD_MS,
) -> Dict[str, Dict[str, Any]]:
    """
    Check staleness for all detections in a dict.

    Args:
        detections: Dict of track_id -> detection data
        stale_threshold_ms: Threshold in milliseconds

    Returns:
        Dict of track_id -> detection data with 'potentially_stale' flags set
    """
    if not detections:
        return detections

    current_time_ns = time.time_ns()
    result = {}

    for track_id, detection in detections.items():
        result[track_id] = check_detection_staleness(
            detection, current_time_ns, stale_threshold_ms
        )

    return result


def calculate_extrapolated_position(
    current_lat: float,
    current_lon: float,
    velocity: float,
    heading: float,
    time_delta_ns: int,
) -> tuple:
    """Calculate extrapolated position using spherical geometry."""
    if velocity <= 0 or time_delta_ns <= 0:
        return current_lat, current_lon

    EARTH_RADIUS_KM = 6371.0
    time_delta_seconds = time_delta_ns / 1_000_000_000.0
    distance_km = (velocity * time_delta_seconds) / 1000.0
    distance_radians = distance_km / EARTH_RADIUS_KM

    current_lat_rad = math.radians(current_lat)
    current_lon_rad = math.radians(current_lon)
    heading_rad = math.radians(heading)

    new_lat_rad = math.asin(
        math.sin(current_lat_rad) * math.cos(distance_radians)
        + math.cos(current_lat_rad) * math.sin(distance_radians) * math.cos(heading_rad)
    )

    new_lon_rad = current_lon_rad + math.atan2(
        math.sin(heading_rad) * math.sin(distance_radians) * math.cos(current_lat_rad),
        math.cos(distance_radians) - math.sin(current_lat_rad) * math.sin(new_lat_rad),
    )

    return math.degrees(new_lat_rad), math.degrees(new_lon_rad)


def process_detection_extrapolation(
    detection: Dict[str, Any], current_time_ns: int
) -> Dict[str, Any]:
    """Process a single detection and apply extrapolation if needed."""
    if not detection:
        return detection

    time_since_update = current_time_ns - detection.get("last_update", current_time_ns)
    time_since_update_ms = time_since_update / 1_000_000

    if time_since_update_ms <= DETECTION_STALE_THRESHOLD_MS:
        return detection

    extrapolation_data = detection.get("extrapolation_data", {})
    velocity = extrapolation_data.get("velocity", 0)

    if velocity <= 0:
        result = detection.copy()
        result["potentially_stale"] = True
        return result

    result = detection.copy()

    if "extrapolation_start" not in result:
        start_lat = result.get("latitude", 0)
        start_lon = result.get("longitude", 0)
        heading = extrapolation_data.get("heading", 0)

        end_lat, end_lon = calculate_extrapolated_position(
            start_lat,
            start_lon,
            velocity,
            heading,
            DETECTION_EXTRAPOLATION_WINDOW_NS,
        )

        result["extrapolation_start"] = {
            "latitude": start_lat,
            "longitude": start_lon,
            "timestamp": result.get("last_update", current_time_ns),
        }
        result["extrapolation_end"] = {
            "latitude": end_lat,
            "longitude": end_lon,
        }

    interpolation_percentage = min(
        time_since_update_ms / DETECTION_EXTRAPOLATION_DURATION_MS, 1.0
    )

    if interpolation_percentage >= 1.0:
        result["extrapolation_expired"] = True
        return result

    start_pos = result.get("extrapolation_start", {})
    end_pos = result.get("extrapolation_end", {})

    if start_pos and end_pos:
        interpolated_lat = (
            start_pos.get("latitude", 0)
            + (end_pos.get("latitude", 0) - start_pos.get("latitude", 0))
            * interpolation_percentage
        )
        interpolated_lon = (
            start_pos.get("longitude", 0)
            + (end_pos.get("longitude", 0) - start_pos.get("longitude", 0))
            * interpolation_percentage
        )

        result["latitude"] = interpolated_lat
        result["longitude"] = interpolated_lon
        result["potentially_stale"] = True

        if "path" not in result:
            result["path"] = []

        if result["path"]:
            last_path_point = result["path"][-1]
            distance = math.sqrt(
                (interpolated_lat - last_path_point.get("latitude", 0)) ** 2
                + (interpolated_lon - last_path_point.get("longitude", 0)) ** 2
            )
            if distance > 0.00001:
                result["path"].append(
                    {
                        "latitude": interpolated_lat,
                        "longitude": interpolated_lon,
                        "altitude": result.get("altitude", 0),
                    }
                )
        else:
            result["path"].append(
                {
                    "latitude": interpolated_lat,
                    "longitude": interpolated_lon,
                    "altitude": result.get("altitude", 0),
                }
            )

    return result


def process_detections_for_agent(
    redis_client, agent_name: str, cleanup: bool = True
) -> Optional[Dict[str, Any]]:
    """
    Process all detections for an agent, applying extrapolation and cleanup.

    Args:
        redis_client: Redis client instance
        agent_name: Agent name to process detections for
        cleanup: If True, removes old detections from Redis (default: True)

    Returns:
        Processed detections dict or None
    """
    redis_key = f"{agent_name}_detections"
    existing_detections = redis_client.get(redis_key)

    if not existing_detections:
        return None

    try:
        detections = json.loads(existing_detections)
    except json.JSONDecodeError:
        return None

    if agent_name not in detections:
        return None

    agent_detections = detections[agent_name]
    current_time_ns = time.time_ns()
    cleanup_threshold_ns = DETECTION_CLEANUP_THRESHOLD_MS * 1_000_000
    processed_detections = {}
    detections_to_remove = []

    for track_id, detection in agent_detections.items():
        last_update = detection.get("last_update", current_time_ns)
        time_since_update = current_time_ns - last_update

        if time_since_update > cleanup_threshold_ns:
            detections_to_remove.append(track_id)
            continue

        processed = process_detection_extrapolation(detection, current_time_ns)

        if processed.get("extrapolation_expired"):
            detections_to_remove.append(track_id)
            continue

        processed_detections[track_id] = processed

    if cleanup and detections_to_remove:
        for track_id in detections_to_remove:
            del agent_detections[track_id]
        redis_client.set(redis_key, json.dumps(detections))

    return processed_detections if processed_detections else None
