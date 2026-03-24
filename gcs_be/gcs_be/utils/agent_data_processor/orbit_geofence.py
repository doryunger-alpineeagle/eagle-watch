import logging
from typing import Any, Dict, Optional

logger = logging.getLogger("AgentDataProcessor")


def process_orbit_data(
    raw_orbit_data: Dict[str, Any], home_position: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Process raw orbit data into frontend-ready format.

    Returns orbit altitude in AMSL format to match agent's altitude display.
    The raw orbit data z coordinate is already in AMSL format from the vehicle.
    """
    if not raw_orbit_data or not home_position:
        return None

    try:
        raw_z = int(raw_orbit_data.get("z", 0))

        orbit_data = {
            "lon": float(raw_orbit_data.get("y", 0)) / 1e7,
            "lat": float(raw_orbit_data.get("x", 0)) / 1e7,
            "alt": raw_z,
            "radius": int(raw_orbit_data.get("radius", 0)),
        }
        return orbit_data
    except (KeyError, TypeError, ValueError) as e:
        logger.warning(f"Error processing orbit data: {e}")
        return None


def process_geofence_data(
    raw_geofence_data: Dict[str, Any], home_position: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Process raw geofence data into frontend-ready format."""
    if not raw_geofence_data or not home_position:
        return None

    try:
        home_altitude = home_position.get("altitude", 0)
        geofence_alt = int(
            raw_geofence_data.get("z_alt") or raw_geofence_data.get("alt", 0)
        )

        relative_alt = abs(geofence_alt - int(home_altitude))

        geofence_data = {
            "lat": raw_geofence_data.get("x_lat") or raw_geofence_data.get("lat"),
            "lon": raw_geofence_data.get("y_long") or raw_geofence_data.get("lon"),
            "alt": relative_alt,
            "radius": int(
                raw_geofence_data.get("param1") or raw_geofence_data.get("radius", 0)
            ),
        }
        return geofence_data
    except (KeyError, TypeError, ValueError) as e:
        logger.warning(f"Error processing geofence data: {e}")
        return None


def determine_if_orbit(agent_status: Dict[str, Any]) -> bool:
    """Determine if the UAV is in orbit mode."""
    orbit_status = agent_status.get("orbit_status")
    return orbit_status is not None
