"""
Agent Data Processor - Transforms raw agent data for frontend consumption.

This package centralizes all business logic transformations that convert
raw data from Redis (stored by agents_manager) into frontend-ready format.
"""

from .field_transformers import (
    transform_global_position,
    transform_local_position,
    transform_waypoint,
    transform_waypoints,
    transform_geofence,
    transform_agent_status_fields,
)

from .sensor_health import (
    determine_gps_health,
    check_visnav_staleness,
    VISNAV_STALE_TIMEOUT_SECONDS,
)

from .altitude_utils import (
    calculate_hgl,
    get_local_altitude,
    get_waypoint_altitude,
    get_waypoint_command,
)

from .orbit_geofence import (
    process_orbit_data,
    process_geofence_data,
    determine_if_orbit,
)

from .status_processor import (
    determine_agent_status,
    process_agent_status,
    STATUS_IDLE,
    STATUS_TAKEOFF,
    STATUS_LOITER,
    STATUS_ORBIT,
    STATUS_LANDING,
    STATUS_LANDED,
    STATUS_ABORTED,
)

from .detection_processor import (
    calculate_extrapolated_position,
    process_detection_extrapolation,
    process_detections_for_agent,
    check_detection_staleness,
    check_detections_staleness,
    DETECTION_EXTRAPOLATION_WINDOW_NS,
    DETECTION_EXTRAPOLATION_DURATION_MS,
    DETECTION_STALE_THRESHOLD_MS,
    DETECTION_CLEANUP_THRESHOLD_MS,
)

__all__ = [
    "transform_global_position",
    "transform_local_position",
    "transform_waypoint",
    "transform_waypoints",
    "transform_geofence",
    "transform_agent_status_fields",
    "determine_gps_health",
    "check_visnav_staleness",
    "check_detection_staleness",
    "check_detections_staleness",
    "VISNAV_STALE_TIMEOUT_SECONDS",
    "calculate_hgl",
    "get_local_altitude",
    "get_waypoint_altitude",
    "get_waypoint_command",
    "process_orbit_data",
    "process_geofence_data",
    "determine_if_orbit",
    "determine_agent_status",
    "process_agent_status",
    "calculate_extrapolated_position",
    "process_detection_extrapolation",
    "process_detections_for_agent",
    "STATUS_IDLE",
    "STATUS_TAKEOFF",
    "STATUS_LOITER",
    "STATUS_ORBIT",
    "STATUS_LANDING",
    "STATUS_LANDED",
    "STATUS_ABORTED",
    "DETECTION_EXTRAPOLATION_WINDOW_NS",
    "DETECTION_EXTRAPOLATION_DURATION_MS",
    "DETECTION_STALE_THRESHOLD_MS",
    "DETECTION_CLEANUP_THRESHOLD_MS",
]
