from typing import Any, Dict, Optional


def calculate_hgl(
    altitude: Optional[float], home_altitude: Optional[float]
) -> Optional[float]:
    """Calculate Height Above Ground Level (HGL) from AMSL altitude and home position."""
    if altitude is None or home_altitude is None:
        return None

    hgl = altitude - home_altitude
    if hgl < 0:
        hgl = 0

    return hgl


def get_local_altitude(local_position: Dict[str, Any]) -> float:
    """Get altitude from local position, supporting both raw and transformed formats."""
    if not local_position:
        return 0
    return local_position.get("alt") or local_position.get("z", 0)


def get_waypoint_altitude(waypoint: Dict[str, Any]) -> Optional[float]:
    """Get altitude from waypoint, supporting both raw and transformed formats."""
    if not waypoint:
        return None
    return waypoint.get("alt") or waypoint.get("z_alt")


def get_waypoint_command(waypoint: Dict[str, Any]) -> Optional[int]:
    """Get command from waypoint, supporting both raw and transformed formats."""
    if not waypoint:
        return None
    return waypoint.get("command_type") or waypoint.get("command")
