import time
from typing import Any, Dict, Optional

VISNAV_STALE_TIMEOUT_SECONDS = 2.0


def determine_gps_health(gps_raw_data: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Determine GPS health status from raw GPS data."""
    if gps_raw_data is None:
        return {
            "status": "red",
            "status_text": "No GPS Data",
            "fix_type": 0,
            "satellites_visible": 0,
            "eph_cm": 0,
            "h_acc_mm": 0,
        }

    fix_type = gps_raw_data.get("fix_type", 0)
    satellites = gps_raw_data.get("satellites_visible", 0)
    eph_cm = gps_raw_data.get("eph_cm", 0)
    h_acc_mm = gps_raw_data.get("h_acc_mm", 0)

    if fix_type < 2:
        return {
            "status": "red",
            "status_text": "No 3D Fix",
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph_cm,
            "h_acc_mm": h_acc_mm,
        }

    if satellites < 4:
        return {
            "status": "red",
            "status_text": "Insufficient Satellites",
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph_cm,
            "h_acc_mm": h_acc_mm,
        }

    if satellites < 6 or eph_cm > 300 or h_acc_mm > 2000:
        return {
            "status": "red",
            "status_text": "GPS Degraded/Jammed",
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph_cm,
            "h_acc_mm": h_acc_mm,
        }

    if satellites < 8 or eph_cm > 150 or h_acc_mm > 1000:
        return {
            "status": "yellow",
            "status_text": "GPS Marginal",
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph_cm,
            "h_acc_mm": h_acc_mm,
        }

    if satellites >= 10 and eph_cm < 150 and h_acc_mm < 1000:
        return {
            "status": "green",
            "status_text": "GPS Operational",
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph_cm,
            "h_acc_mm": h_acc_mm,
        }

    return {
        "status": "yellow",
        "status_text": "GPS Marginal",
        "fix_type": fix_type,
        "satellites_visible": satellites,
        "eph_cm": eph_cm,
        "h_acc_mm": h_acc_mm,
    }


def check_visnav_staleness(
    visnav_data: Dict[str, Any], stale_timeout: float = 2.0
) -> Dict[str, Any]:
    """Check if visnav status is stale and return updated status."""
    if not visnav_data or not isinstance(visnav_data, dict):
        return visnav_data

    if "timestamp" not in visnav_data:
        return visnav_data

    current_time = time.time()
    age = current_time - visnav_data["timestamp"]

    if age > stale_timeout:
        result = visnav_data.copy()
        result["status"] = "stale"
        return result

    return visnav_data
