import os
from typing import Any, Dict, Optional
from .field_transformers import transform_agent_status_fields
from .sensor_health import determine_gps_health, check_visnav_staleness
from .altitude_utils import (
    get_local_altitude,
    get_waypoint_altitude,
    get_waypoint_command,
)
from .orbit_geofence import (
    process_orbit_data,
    process_geofence_data,
    determine_if_orbit,
)

STATUS_IDLE = "idle"
STATUS_TAKEOFF = "takeoff"
STATUS_LOITER = "loiter"
STATUS_ORBIT = "orbit"
STATUS_LANDING = "landing"
STATUS_LANDED = "landed"
STATUS_ABORTED = "aborted"


def determine_agent_status(agent_status: Dict[str, Any]) -> Optional[str]:
    """Determine the display status of the UAV based on its state."""
    if agent_status.get("status") is None:
        return STATUS_IDLE

    mission_mode = os.getenv("IS_MISSION_MODE", "false")
    local_position = agent_status.get("local_position", {})
    agent_state = agent_status.get("state", {})
    current_status = agent_status.get("status")
    waypoints_from_mission = agent_status.get("mission_waypoints")
    waypoint_reached = agent_status.get("waypoint_reached")
    mission_retries = agent_status.get("mission_retries", 0)
    mission_started = agent_status.get("mission_started")
    first_waypoint_altitude = None

    if mission_mode == "true":
        if waypoints_from_mission:
            first_wp = waypoints_from_mission[0] if waypoints_from_mission else None
            if first_wp:
                cmd = get_waypoint_command(first_wp)
                if cmd == 22 or cmd == 84:
                    first_waypoint_altitude = get_waypoint_altitude(first_wp)

        if current_status is None or agent_status.get("mission_ended") == True:
            return STATUS_IDLE

        if agent_state and local_position:
            current_alt = get_local_altitude(local_position)

            if (
                current_alt < 5.0
                and agent_state.get("armed") == False
                and agent_state.get("mode") != "AUTO.MISSION"
            ):
                return STATUS_IDLE

            if (
                (first_waypoint_altitude and current_alt < first_waypoint_altitude)
                and agent_state.get("armed") == True
                and agent_state.get("mode") == "AUTO.MISSION"
                and waypoint_reached is None
            ):
                return STATUS_TAKEOFF
            elif (
                agent_state.get("mode") == "AUTO.MISSION"
                and (first_waypoint_altitude and current_alt > first_waypoint_altitude)
                and not determine_if_orbit(agent_status)
            ):
                return STATUS_LOITER
            elif (
                agent_state.get("mode") == "AUTO.MISSION"
                or agent_state.get("mode") == "AUTO.LOITER"
            ) and determine_if_orbit(agent_status):
                return STATUS_ORBIT
            elif waypoint_reached and waypoint_reached > 0 and current_alt < 5.0:
                return STATUS_LANDED
            elif (
                mission_started == True
                and current_status == STATUS_IDLE
                and mission_retries > 10
            ):
                return STATUS_ABORTED
            else:
                return current_status
    else:
        if agent_state and local_position:
            current_alt = get_local_altitude(local_position)

            if current_alt < 5.0:
                return STATUS_IDLE
            elif current_status == STATUS_IDLE and current_alt > 5.0:
                return STATUS_IDLE
            elif (
                agent_state.get("mode") == "AUTO.LOITER"
                or agent_state.get("mode") == "AUTO.MISSION"
                or agent_state.get("mode") == "POSCTL"
                or agent_state.get("mode") == "OFFBOARD"
            ) and current_alt > 10.0:
                return STATUS_LOITER
            else:
                return current_status

    return current_status


def process_agent_status(
    agent_status: Dict[str, Any], home_position: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """Process raw agent status data for frontend consumption."""
    if not agent_status:
        return agent_status

    processed = transform_agent_status_fields(agent_status)
    if home_position is None:
        home_position = processed.get("home_position")

    if "gps_health" in processed:
        gps_data = processed["gps_health"]
        if (
            isinstance(gps_data, dict)
            and "fix_type" in gps_data
            and "status" not in gps_data
        ):
            processed["gps_health"] = determine_gps_health(gps_data)

    if "visnav_status" in processed:
        processed["visnav_status"] = check_visnav_staleness(processed["visnav_status"])

    if "state" in processed and "local_position" in processed:
        processed["status"] = determine_agent_status(processed)

    raw_orbit_data = processed.get("raw_orbit_data")
    has_raw_orbit_data = raw_orbit_data is not None and raw_orbit_data != {}

    if home_position and has_raw_orbit_data and not processed.get("orbit_processed"):
        orbit_data = process_orbit_data(processed["raw_orbit_data"], home_position)
        if orbit_data:
            if "additional_features" not in processed:
                processed["additional_features"] = {}
            processed["additional_features"]["orbit"] = orbit_data
            processed["orbit_processed"] = True
    elif not has_raw_orbit_data:
        if "additional_features" not in processed:
            processed["additional_features"] = {}
        processed["additional_features"].pop("orbit", None)
        processed["orbit_processed"] = False

    if (
        home_position
        and processed.get("raw_geofence_data")
        and not processed.get("geofence_processed")
    ):
        geofence_data = process_geofence_data(
            processed["raw_geofence_data"], home_position
        )
        if geofence_data:
            if "additional_features" not in processed:
                processed["additional_features"] = {}
            processed["additional_features"]["geofence"] = geofence_data
            processed["geofence_processed"] = True

    return processed
