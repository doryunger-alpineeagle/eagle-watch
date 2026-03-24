"""
Redis and orbit/detection helpers for the EagleWatch Sandbox Web GUI.
"""

import json
import logging
import math
import os
import random
import time
from pathlib import Path
from typing import List, Tuple

from sandbox_manager.injection_profile_client import get_redis_client

from sandbox_manager.simulation_command import SANDBOX_ORBIT_CHANGE_KEY

from .constants import (
    SANDBOX_AGENTS_OFFLINE_KEY,
    SANDBOX_RADAR_BEAMS_KEY,
)

logger = logging.getLogger(__name__)


def get_offline_agents() -> list[str]:
    try:
        r = get_redis_client()
        raw = r.get(SANDBOX_AGENTS_OFFLINE_KEY)
        if raw:
            decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            out = json.loads(decoded)
            return out if isinstance(out, list) else []
    except Exception:
        pass
    return []


def is_agent_airborne(agent_id: str, min_altitude: float = 90.0) -> bool:
    """
    Check if agent is airborne (altitude > min_altitude).
    """
    if not agent_id or agent_id == "(no agents)":
        return False
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_global_position")
        if not raw:
            raw = r.get(f"{agent_id}_agent_status")
        if not raw:
            return False
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        if not isinstance(data, dict):
            return False
        pos = data.get("global_position", data)
        altitude = pos.get("altitude", 0.0)
        return float(altitude) > min_altitude
    except Exception:
        pass
    return False


def write_radar_beams_config(
    show: bool,
    focused_range: int,
    distance_range: int,
) -> None:
    """
    Write Radar Beams GUI state to Redis for the sandbox pipeline.
    """
    try:
        r = get_redis_client()
        payload = {
            "show": bool(show),
            "focused_range": int(focused_range),
            "distance_range": int(distance_range),
        }
        raw = json.dumps(payload)
        r.set(SANDBOX_RADAR_BEAMS_KEY, raw)
    except Exception as e:
        logger.warning("[Radar Beams] Failed to write config to Redis: %s", e)


def has_orbit_data(agent_id: str | None) -> bool:
    if not agent_id or agent_id == "(no agents)":
        return False
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_agent_status")
        if not raw:
            return False
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        if not isinstance(data, dict):
            return False
        if data.get("raw_orbit_data") is not None:
            return True
        if data.get("orbit_status") not in (None, ""):
            return True
    except Exception:
        pass
    return False


def get_orbit_center(agent_id: str | None) -> tuple[float, float, float] | None:
    if not agent_id or agent_id == "(no agents)":
        return None
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_agent_status")
        if not raw:
            return None
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        rob = data.get("raw_orbit_data") if isinstance(data, dict) else None
        if not isinstance(rob, dict):
            return None
        x = rob.get("x")
        y = rob.get("y")
        z = rob.get("z")
        if x is None or y is None or z is None:
            return None
        return (float(x) / 1e7, float(y) / 1e7, float(z))
    except Exception:
        pass
    return None


def get_orbit_params_with_direction(
    agent_id: str | None,
) -> tuple[float, float, float, float, bool] | None:
    """
    Get orbit parameters including direction.

    Returns:
        Tuple of (center_lat, center_lon, center_alt, radius, clockwise) or None
    """
    if not agent_id or agent_id == "(no agents)":
        return None
    center = get_orbit_center(agent_id)
    if center is None:
        return None
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_agent_status")
        if not raw:
            return None
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        rob = data.get("raw_orbit_data") if isinstance(data, dict) else None
        if not isinstance(rob, dict):
            return None
        radius = rob.get("radius")
        if radius is None:
            return None
        clockwise = rob.get("clockwise", True)
        clat, clon, calt = center
        return (clat, clon, calt, float(radius), bool(clockwise))
    except Exception:
        pass
    return None


def calculate_detection_orbit_position(
    center_lat: float,
    center_lon: float,
    radius_m: float,
    angle_rad: float,
) -> tuple[float, float]:
    """
    Calculate lat/lon position on a circular orbit at given angle.
    """
    meters_per_degree_lat = 111000.0
    meters_per_degree_lon = 111000.0 * math.cos(math.radians(center_lat))
    radius_lat = radius_m / meters_per_degree_lat
    radius_lon = radius_m / meters_per_degree_lon
    lat = center_lat + radius_lat * math.cos(angle_rad)
    lon = center_lon + radius_lon * math.sin(angle_rad)
    return (lat, lon)


METERS_PER_DEGREE_LAT = 111000.0


def _catmull_rom_segment(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    p3: Tuple[float, float],
    num_samples: int,
) -> List[Tuple[float, float]]:
    """
    Generate smooth points along a Catmull-Rom spline segment between p1 and p2.
    """
    points: List[Tuple[float, float]] = []
    for s in range(num_samples):
        t = s / num_samples
        t2 = t * t
        t3 = t2 * t
        lat = 0.5 * (
            (2.0 * p1[0])
            + (-p0[0] + p2[0]) * t
            + (2.0 * p0[0] - 5.0 * p1[0] + 4.0 * p2[0] - p3[0]) * t2
            + (-p0[0] + 3.0 * p1[0] - 3.0 * p2[0] + p3[0]) * t3
        )
        lon = 0.5 * (
            (2.0 * p1[1])
            + (-p0[1] + p2[1]) * t
            + (2.0 * p0[1] - 5.0 * p1[1] + 4.0 * p2[1] - p3[1]) * t2
            + (-p0[1] + 3.0 * p1[1] - 3.0 * p2[1] + p3[1]) * t3
        )
        points.append((lat, lon))
    return points


def generate_random_shape(
    center_lat: float,
    center_lon: float,
    base_radius_m: float,
    num_points: int = 12,
    samples_per_segment: int = 6,
) -> Tuple[List[Tuple[float, float]], float]:
    """
    Generate a smooth irregular closed loop of waypoints around a center.

    Uses Catmull-Rom spline interpolation to produce rounded turns.

    Args:
        center_lat: Center latitude in degrees
        center_lon: Center longitude in degrees
        base_radius_m: Base radius in meters
        num_points: Number of control points around the shape
        samples_per_segment: Smooth samples generated per control segment

    Returns:
        Tuple of (waypoints, perimeter_m) where waypoints is a list of
        (lat, lon) tuples forming a smooth closed shape, and perimeter_m
        is the total path length in meters.
    """
    meters_per_degree_lon = METERS_PER_DEGREE_LAT * math.cos(math.radians(center_lat))

    control_points: List[Tuple[float, float]] = []
    for i in range(num_points):
        angle = (2.0 * math.pi * i) / num_points
        radius = base_radius_m * random.uniform(0.4, 1.2)
        lat = center_lat + (radius / METERS_PER_DEGREE_LAT) * math.cos(angle)
        lon = center_lon + (radius / meters_per_degree_lon) * math.sin(angle)
        control_points.append((lat, lon))

    waypoints: List[Tuple[float, float]] = []
    for i in range(num_points):
        p0 = control_points[(i - 1) % num_points]
        p1 = control_points[i]
        p2 = control_points[(i + 1) % num_points]
        p3 = control_points[(i + 2) % num_points]
        waypoints.extend(_catmull_rom_segment(p0, p1, p2, p3, samples_per_segment))

    perimeter_m = 0.0
    n = len(waypoints)
    for i in range(n):
        lat1, lon1 = waypoints[i]
        lat2, lon2 = waypoints[(i + 1) % n]
        dlat_m = (lat2 - lat1) * METERS_PER_DEGREE_LAT
        dlon_m = (lon2 - lon1) * meters_per_degree_lon
        perimeter_m += math.sqrt(dlat_m * dlat_m + dlon_m * dlon_m)

    return waypoints, perimeter_m


def interpolate_shape_position(
    waypoints: List[Tuple[float, float]],
    progress: float,
) -> Tuple[float, float]:
    """
    Interpolate position along a closed shape at a given progress.

    Args:
        waypoints: List of (lat, lon) tuples forming a closed shape
        progress: Value between 0.0 and 1.0 representing progress
                  along the perimeter

    Returns:
        Interpolated (lat, lon) position
    """
    n = len(waypoints)
    if n == 0:
        return (0.0, 0.0)
    if n == 1:
        return waypoints[0]

    progress = max(0.0, min(progress, 1.0))

    segment_lengths: List[float] = []
    center_lat = waypoints[0][0]
    meters_per_degree_lon = METERS_PER_DEGREE_LAT * math.cos(math.radians(center_lat))

    total = 0.0
    for i in range(n):
        lat1, lon1 = waypoints[i]
        lat2, lon2 = waypoints[(i + 1) % n]
        dlat_m = (lat2 - lat1) * METERS_PER_DEGREE_LAT
        dlon_m = (lon2 - lon1) * meters_per_degree_lon
        seg_len = math.sqrt(dlat_m * dlat_m + dlon_m * dlon_m)
        segment_lengths.append(seg_len)
        total += seg_len

    if total == 0.0:
        return waypoints[0]

    target_dist = progress * total
    accumulated = 0.0
    for i in range(n):
        seg_len = segment_lengths[i]
        if accumulated + seg_len >= target_dist:
            t = (target_dist - accumulated) / seg_len if seg_len > 0 else 0.0
            lat1, lon1 = waypoints[i]
            lat2, lon2 = waypoints[(i + 1) % n]
            lat = lat1 + t * (lat2 - lat1)
            lon = lon1 + t * (lon2 - lon1)
            return (lat, lon)
        accumulated += seg_len

    return waypoints[0]


def write_detection(
    agent_id: str,
    track_id: str,
    latitude: float,
    longitude: float,
    altitude: float,
    path: list[dict[str, float]] | None = None,
    source: str = "sentinel",
) -> None:
    try:
        r = get_redis_client()
        key = f"{agent_id}_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if not isinstance(payload, dict):
            payload = {}
        if agent_id not in payload:
            payload[agent_id] = {}
        detection_data = {
            "track_id": track_id,
            "latitude": latitude,
            "longitude": longitude,
            "altitude": altitude,
            "last_update": time.time_ns(),
            "source": source,
        }
        if path is not None:
            detection_data["path"] = path
        payload[agent_id][track_id] = detection_data
        r.set(key, json.dumps(payload))
    except Exception:
        pass


def detection_exists_in_real_key(agent_id: str, track_id: str) -> bool:
    """Check whether a detection still exists in the real detections Redis key."""
    if not agent_id or agent_id == "(no agents)" or not track_id:
        return False
    try:
        r = get_redis_client()
        key = f"{agent_id}_detections"
        raw = r.get(key)
        if not raw:
            return False
        payload = json.loads(raw.decode("utf-8") if raw else "{}")
        if (
            isinstance(payload, dict)
            and agent_id in payload
            and isinstance(payload[agent_id], dict)
        ):
            return track_id in payload[agent_id]
    except Exception:
        pass
    return False


def remove_detection(agent_id: str, track_id: str) -> None:
    if not agent_id or agent_id == "(no agents)" or not track_id:
        return
    try:
        r = get_redis_client()
        key = f"{agent_id}_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if (
            isinstance(payload, dict)
            and agent_id in payload
            and isinstance(payload[agent_id], dict)
        ):
            payload[agent_id].pop(track_id, None)
            r.set(key, json.dumps(payload))
    except Exception:
        pass


def remove_shadow_detection(agent_id: str, track_id: str) -> None:
    if not agent_id or agent_id == "(no agents)" or not track_id:
        return
    try:
        r = get_redis_client()
        key = f"{agent_id}_shadow_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if (
            isinstance(payload, dict)
            and agent_id in payload
            and isinstance(payload[agent_id], dict)
        ):
            payload[agent_id].pop(track_id, None)
            r.set(key, json.dumps(payload))
    except Exception:
        pass


def update_detection_position(
    agent_id: str,
    track_id: str,
    lat: float,
    lon: float,
    append_to_path: bool = True,
    agent_alt: float | None = None,
) -> None:
    try:
        r = get_redis_client()
        key = f"{agent_id}_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if (
            not isinstance(payload, dict)
            or agent_id not in payload
            or not isinstance(payload[agent_id], dict)
        ):
            return
        det = payload[agent_id].get(track_id)
        if not isinstance(det, dict):
            return
        det["latitude"] = lat
        det["longitude"] = lon
        det["last_update"] = time.time_ns()
        if agent_alt is not None:
            det["altitude"] = agent_alt + random.uniform(-50, 50)
        if append_to_path:
            if "path" not in det or not isinstance(det["path"], list):
                det["path"] = []
            det["path"].append({"latitude": lat, "longitude": lon})
        r.set(key, json.dumps(payload))
    except Exception:
        pass


def set_agent_state(agent_id: str, offline: bool) -> None:
    if not agent_id or agent_id == "(no agents)":
        return
    try:
        r = get_redis_client()
        off = set(get_offline_agents())
        raw = r.get("active_agents")
        active = json.loads(
            raw.decode("utf-8") if isinstance(raw, bytes) else (raw or "[]")
        )
        if not isinstance(active, list):
            active = []
        if offline:
            off.add(agent_id)
            active = [a for a in active if a != agent_id]
        else:
            off.discard(agent_id)
            if agent_id not in active:
                active = active + [agent_id]
        r.set(SANDBOX_AGENTS_OFFLINE_KEY, json.dumps(list(off)))
        r.set("active_agents", json.dumps(active))
        r.set("active_nodes", json.dumps(active))
    except Exception:
        pass


def write_visnav_data(
    agent_id: str,
    lat: float,
    lon: float,
    alt: float,
    status: str,
    offset_m: float = 0.0,
) -> None:
    """
    Write VisNav position, status, and offset into both the agent_status blob
    and the dedicated high-rate visnav_position key.
    """
    try:
        r = get_redis_client()
        now = time.time()

        visnav_position = {
            "lat": lat,
            "lon": lon,
            "alt": alt,
            "timestamp": now,
        }
        visnav_status = {
            "status": status,
            "timestamp": now,
        }
        visnav_offset = {
            "offset_m": round(offset_m, 3),
            "timestamp": now,
        }

        r.set(f"{agent_id}_visnav_position", json.dumps(visnav_position))

        status_key = f"{agent_id}_agent_status"
        raw = r.get(status_key)
        agent_status = {}
        if raw:
            decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            agent_status = json.loads(decoded) if decoded else {}
        if not isinstance(agent_status, dict):
            agent_status = {}

        agent_status["visnav_position"] = visnav_position
        agent_status["visnav_status"] = visnav_status
        agent_status["visnav_offset"] = visnav_offset
        r.set(status_key, json.dumps(agent_status))
    except Exception as e:
        logger.warning("[VisNav] Failed to write data to Redis: %s", e)


def clear_visnav_data(agent_id: str) -> None:
    """
    Remove VisNav data from agent_status and the high-rate key.

    Writes JSON null to the high-rate key with a 3-second TTL so the
    backend has enough cycles to forward the null to the frontend
    (clearing the stale layer data), then Redis auto-deletes the key.
    Also sets visnav fields to None in agent_status.
    """
    try:
        r = get_redis_client()
        r.set(f"{agent_id}_visnav_position", json.dumps(None), ex=3)

        status_key = f"{agent_id}_agent_status"
        raw = r.get(status_key)
        if raw:
            decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            agent_status = json.loads(decoded) if decoded else {}
            if isinstance(agent_status, dict):
                agent_status["visnav_position"] = None
                agent_status["visnav_status"] = None
                agent_status["visnav_offset"] = None
                r.set(status_key, json.dumps(agent_status))
    except Exception as e:
        logger.warning("[VisNav] Failed to clear data from Redis: %s", e)


def get_agent_position(agent_id: str) -> tuple[float, float, float] | None:
    """
    Read the agent's current global_position from Redis.
    """
    if not agent_id or agent_id == "(no agents)":
        return None
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_global_position")
        if not raw:
            raw = r.get(f"{agent_id}_agent_status")
        if not raw:
            return None
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        if not isinstance(data, dict):
            return None
        pos = data.get("global_position", data)
        lat = pos.get("latitude")
        lon = pos.get("longitude")
        alt = pos.get("altitude", 0.0)
        if lat is None or lon is None:
            return None
        return (float(lat), float(lon), float(alt))
    except Exception:
        pass
    return None


DETECTION_ALTITUDE_TOLERANCE_M = 50.0
LAT_M_PER_DEG = 111320.0


def is_radar_active() -> bool:
    """Check whether radar beams are toggled on in the sandbox GUI."""
    try:
        r = get_redis_client()
        raw = r.get(SANDBOX_RADAR_BEAMS_KEY)
        if not raw:
            return False
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        cfg = json.loads(decoded) if decoded else {}
        return bool(cfg.get("show")) if isinstance(cfg, dict) else False
    except Exception:
        return False


def get_agent_heading(agent_id: str) -> float | None:
    """Read the agent's current yaw (heading) from Redis."""
    if not agent_id or agent_id == "(no agents)":
        return None
    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_imu_data")
        if not raw:
            return None
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else {}
        if isinstance(data, dict) and "yaw" in data:
            return float(data["yaw"])
    except Exception:
        pass
    return None


def is_detection_in_radar_coverage(
    agent_id: str,
    det_lat: float,
    det_lon: float,
    det_alt: float,
) -> bool:
    """
    Determine whether a detection falls within the active radar FOV.

    Returns False when the radar is off, agent data is unavailable,
    or the detection lies outside the azimuth range / altitude band.
    """
    if not is_radar_active():
        return False

    agent_pos = get_agent_position(agent_id)
    if agent_pos is None:
        return False
    agent_lat, agent_lon, agent_alt = agent_pos

    heading = get_agent_heading(agent_id)
    if heading is None:
        return False

    try:
        r = get_redis_client()
        raw = r.get(f"{agent_id}_fov_configuration")
        if not raw:
            return False
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        fov_cfg = json.loads(decoded) if decoded else {}
        if not isinstance(fov_cfg, dict):
            return False
    except Exception:
        return False

    beams = fov_cfg.get("beams")
    if not beams or not isinstance(beams, list):
        return False

    beam_azimuths = [b["azimuth_deg"] for b in beams if "azimuth_deg" in b]
    if not beam_azimuths:
        return False
    min_az = min(beam_azimuths)
    max_az = max(beam_azimuths)

    radar_offset = float(os.getenv("DEFAULT_RADAR_YAW_OFFSET", "-90"))

    d_lat = det_lat - agent_lat
    d_lon = det_lon - agent_lon
    lon_m_per_deg = LAT_M_PER_DEG * math.cos(math.radians(agent_lat))
    dx = d_lon * lon_m_per_deg
    dy = d_lat * LAT_M_PER_DEG

    horizontal_distance = math.sqrt(dx * dx + dy * dy)
    if horizontal_distance < 1.0:
        return True

    absolute_bearing = math.degrees(math.atan2(dx, dy))
    if absolute_bearing < 0:
        absolute_bearing += 360.0

    radar_forward = heading + radar_offset
    relative_azimuth = absolute_bearing - radar_forward
    if relative_azimuth > 180:
        relative_azimuth -= 360
    elif relative_azimuth < -180:
        relative_azimuth += 360

    if not (min_az <= relative_azimuth <= max_az):
        return False

    if abs(det_alt - agent_alt) > DETECTION_ALTITUDE_TOLERANCE_M:
        return False

    return True


def write_shadow_detection(
    agent_id: str,
    track_id: str,
    latitude: float,
    longitude: float,
    altitude: float,
    source: str = "sentinel",
) -> None:
    """Write a detection to the shadow key (not read by gcs_be / gcs_fe)."""
    try:
        r = get_redis_client()
        key = f"{agent_id}_shadow_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if not isinstance(payload, dict):
            payload = {}
        if agent_id not in payload:
            payload[agent_id] = {}
        payload[agent_id][track_id] = {
            "track_id": track_id,
            "latitude": latitude,
            "longitude": longitude,
            "altitude": altitude,
            "last_update": time.time_ns(),
            "source": source,
        }
        r.set(key, json.dumps(payload))
    except Exception:
        pass


def update_shadow_detection_position(
    agent_id: str,
    track_id: str,
    lat: float,
    lon: float,
    agent_alt: float | None = None,
) -> None:
    """Update position in the shadow key. No path tracking."""
    try:
        r = get_redis_client()
        key = f"{agent_id}_shadow_detections"
        raw = r.get(key)
        payload = json.loads(raw.decode("utf-8") if raw else "{}") if raw else {}
        if (
            not isinstance(payload, dict)
            or agent_id not in payload
            or not isinstance(payload[agent_id], dict)
        ):
            return
        det = payload[agent_id].get(track_id)
        if not isinstance(det, dict):
            return
        det["latitude"] = lat
        det["longitude"] = lon
        det["last_update"] = time.time_ns()
        if agent_alt is not None:
            det["altitude"] = agent_alt + random.uniform(-50, 50)
        r.set(key, json.dumps(payload))
    except Exception:
        pass


def clear_all_detections() -> None:
    """Remove all detection and shadow detection data from Redis."""
    try:
        agents = get_available_agents()
        if not agents:
            return
        r = get_redis_client()
        for agent_id in agents:
            r.delete(f"{agent_id}_detections")
            r.delete(f"{agent_id}_shadow_detections")
    except Exception:
        pass


def write_orbit_change(agent_id: str, radius: float, altitude: float) -> None:
    """
    Write an orbit change request to Redis for the plan player to pick up.

    The plan player polls this key and, when found, transitions the agent
    to a new orbit with the updated radius and altitude while keeping
    the same center point.
    """
    try:
        r = get_redis_client()
        payload = {
            "agent_id": agent_id,
            "radius": radius,
            "altitude": altitude,
        }
        r.set(SANDBOX_ORBIT_CHANGE_KEY, json.dumps(payload))
    except Exception as e:
        logger.warning("[OrbitChange] Failed to write request to Redis: %s", e)


def read_orbit_change() -> dict | None:
    """
    Read and delete the orbit change request from Redis.

    Returns the parsed dict or None if no request is pending.
    """
    try:
        r = get_redis_client()
        raw = r.get(SANDBOX_ORBIT_CHANGE_KEY)
        if not raw:
            return None
        r.delete(SANDBOX_ORBIT_CHANGE_KEY)
        decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(decoded) if decoded else None
        if isinstance(data, dict) and "agent_id" in data:
            return data
    except Exception as e:
        logger.warning("[OrbitChange] Failed to read request from Redis: %s", e)
    return None


def get_available_agents() -> list[str]:
    sandbox_root = Path(__file__).resolve().parent.parent
    scenario_name = os.getenv("SCENARIO", "basic_single_uav")
    scenarios_dir = os.getenv("SCENARIOS_DIR", str(sandbox_root / "scenarios"))
    path = Path(scenarios_dir) / scenario_name / "initial_state.json"
    if path.exists():
        try:
            with open(path) as f:
                data = json.load(f)
            names = list(data.get("agents", {}).keys())
            if names:
                return names
        except Exception:
            pass
    try:
        r = get_redis_client()
        raw = r.get("active_agents")
        if raw:
            decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            agents = json.loads(decoded)
            if isinstance(agents, list) and agents:
                return agents
    except Exception:
        pass
    return []
