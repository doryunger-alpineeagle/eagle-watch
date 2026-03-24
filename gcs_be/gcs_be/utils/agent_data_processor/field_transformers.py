from typing import Any, Dict


def transform_global_position(raw_position: Dict[str, Any]) -> Dict[str, Any]:
    """Transform raw global position data to frontend format."""
    if not raw_position:
        return {}

    result = {
        "lat": raw_position.get("latitude"),
        "lon": raw_position.get("longitude"),
        "alt": raw_position.get("altitude"),
    }

    if "hgl" in raw_position:
        result["hgl"] = raw_position["hgl"]

    return result


def transform_local_position(raw_position: Dict[str, Any]) -> Dict[str, Any]:
    """Transform raw local position data to frontend format."""
    if not raw_position:
        return {}

    z_value = raw_position.get("z")
    return {
        "x": raw_position.get("x"),
        "y": raw_position.get("y"),
        "z": z_value,
        "alt": z_value,
    }


def transform_waypoint(raw_waypoint: Dict[str, Any]) -> Dict[str, Any]:
    """Transform a single raw waypoint to frontend format."""
    if not raw_waypoint:
        return {}

    return {
        "command_type": raw_waypoint.get("command"),
        "lat": raw_waypoint.get("x_lat"),
        "lon": raw_waypoint.get("y_long"),
        "alt": raw_waypoint.get("z_alt"),
    }


def transform_waypoints(raw_waypoints: list) -> list:
    """Transform a list of raw waypoints to frontend format."""
    if not raw_waypoints:
        return []

    return [transform_waypoint(wp) for wp in raw_waypoints]


def transform_geofence(raw_geofence: Dict[str, Any]) -> Dict[str, Any]:
    """Transform raw geofence data to frontend format."""
    if not raw_geofence:
        return {}

    return {
        "radius": raw_geofence.get("param1"),
        "lat": raw_geofence.get("x_lat"),
        "lon": raw_geofence.get("y_long"),
        "alt": raw_geofence.get("z_alt"),
    }


def transform_agent_status_fields(agent_status: Dict[str, Any]) -> Dict[str, Any]:
    """Transform all raw field names in agent_status to frontend format."""
    if not agent_status:
        return agent_status

    result = agent_status.copy()

    if "global_position" in result and result["global_position"]:
        result["global_position"] = transform_global_position(result["global_position"])

    if "local_position" in result and result["local_position"]:
        result["local_position"] = transform_local_position(result["local_position"])

    if "mission_waypoints" in result and result["mission_waypoints"]:
        result["mission_waypoints"] = transform_waypoints(result["mission_waypoints"])

    if "raw_geofence_data" in result and result["raw_geofence_data"]:
        result["geofence_data"] = transform_geofence(result["raw_geofence_data"])

    return result
