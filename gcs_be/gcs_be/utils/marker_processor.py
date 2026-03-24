"""
Marker Processor - Transforms frontend marker data to internal format.

This module provides the adapter layer for marker data flowing from
the frontend to agents_manager. It ensures a consistent contract
between gcs_be and agents_manager, decoupling them from frontend changes.

Frontend format (input):
    - id: string
    - position: [longitude, latitude]  # Array format
    - altitude: number (base altitude)
    - altitudeDisplay: number (display altitude - USE THIS)
    - radius: number
    - isFollowing: boolean (optional)
    - orbiting: boolean (optional)

Internal format (output - stored in Redis):
    - id: string
    - lat: float
    - lon: float
    - altitude: float (from altitudeDisplay, fallback to altitude)
    - radius: float
    - is_following: boolean
    - orbiting: boolean
"""

import logging
from typing import Any, Dict, List, Optional

logger = logging.getLogger("MarkerProcessor")


def transform_marker_to_internal(
    frontend_marker: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """
    Transform a single frontend marker to internal format.

    Args:
        frontend_marker: Marker data from frontend

    Returns:
        Marker in internal format, or None if invalid
    """
    if not frontend_marker:
        return None

    try:
        marker_id = frontend_marker.get("id")
        if not marker_id:
            logger.warning("Marker missing required 'id' field")
            return None

        position = frontend_marker.get("position", [])
        if not position or len(position) < 2:
            logger.warning(f"Marker {marker_id} has invalid position: {position}")
            return None

        lon = float(position[0]) if position[0] is not None else None
        lat = float(position[1]) if position[1] is not None else None

        if lon is None or lat is None:
            logger.warning(f"Marker {marker_id} has null coordinates")
            return None

        if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
            logger.warning(
                f"Marker {marker_id} has invalid coordinates: lat={lat}, lon={lon}"
            )
            return None

        altitude_display = frontend_marker.get("altitudeDisplay")
        altitude_base = frontend_marker.get("altitude")
        altitude = None

        if altitude_display is not None:
            altitude = float(altitude_display)
        elif altitude_base is not None:
            altitude = float(altitude_base)
        else:
            altitude = 0.0

        radius = frontend_marker.get("radius")
        if radius is not None:
            radius = float(radius)
        else:
            radius = 0.0

        internal_marker = {
            "id": marker_id,
            "lat": lat,
            "lon": lon,
            "altitude": altitude,
            "radius": radius,
            "is_following": bool(frontend_marker.get("isFollowing", False)),
            "orbiting": bool(frontend_marker.get("orbiting", False)),
        }

        return internal_marker

    except (TypeError, ValueError) as e:
        logger.warning(f"Error transforming marker: {e}")
        return None


def transform_markers_to_internal(
    frontend_markers: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Transform a list of frontend markers to internal format.

    Args:
        frontend_markers: List of markers from frontend

    Returns:
        List of markers in internal format (invalid markers are filtered out)
    """
    if not frontend_markers:
        return []

    internal_markers = []
    for marker in frontend_markers:
        internal = transform_marker_to_internal(marker)
        if internal:
            internal_markers.append(internal)

    return internal_markers


def transform_internal_to_frontend(internal_marker: Dict[str, Any]) -> Dict[str, Any]:
    """
    Transform an internal marker back to frontend format.

    Used when reading markers from Redis to send to frontend.

    Args:
        internal_marker: Marker in internal format

    Returns:
        Marker in frontend format
    """
    if not internal_marker:
        return {}

    return {
        "id": internal_marker.get("id"),
        "position": [internal_marker.get("lon"), internal_marker.get("lat")],
        "altitude": internal_marker.get("altitude"),
        "altitudeDisplay": internal_marker.get("altitude"),
        "radius": internal_marker.get("radius"),
        "isFollowing": internal_marker.get("is_following", False),
        "orbiting": internal_marker.get("orbiting", False),
    }


def transform_internals_to_frontend(
    internal_markers: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Transform a list of internal markers to frontend format.

    Args:
        internal_markers: List of markers in internal format

    Returns:
        List of markers in frontend format
    """
    if not internal_markers:
        return []

    return [transform_internal_to_frontend(m) for m in internal_markers]


def update_marker_in_list(
    markers: List[Dict[str, Any]], marker_id: str, updates: Dict[str, Any]
) -> List[Dict[str, Any]]:
    """
    Update a specific marker in a list by ID.

    Args:
        markers: List of markers in internal format
        marker_id: ID of marker to update
        updates: Dictionary of fields to update

    Returns:
        Updated list of markers
    """
    result = []
    for marker in markers:
        if marker.get("id") == marker_id:
            updated = marker.copy()
            updated.update(updates)
            result.append(updated)
        else:
            result.append(marker)
    return result
