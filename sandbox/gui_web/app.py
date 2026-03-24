"""
EagleWatch Sandbox Web GUI - Browser-based simulation control.

Run from sandbox dir: python -m gui_web.app
Opens in a small popup window for Start/Restart/Stop controls.

Serves on port 3002 by default.
"""

import json
import logging
import math
import os
import random
import sys
import threading
import time
from pathlib import Path

from flask import Flask, jsonify, render_template, request, send_from_directory

sandbox_root = Path(__file__).resolve().parent.parent
if str(sandbox_root) not in sys.path:
    sys.path.insert(0, str(sandbox_root))

from sandbox_manager.injection_profile_client import (
    get_profile,
    get_redis_client,
    set_profile,
)
from sandbox_manager.scenario_loader import ScenarioLoader
from sandbox_manager.simulation_command import (
    send_command,
    COMMAND_START,
    COMMAND_RESTART,
    COMMAND_STOP,
    COMMAND_RESET,
    SANDBOX_SELECTED_SCENARIO_KEY,
    SANDBOX_DEFAULT_HOME_POSITION_KEY,
)
from sandbox_manager.version_config import get_scenario_home_positions
from .redis_helpers import (
    calculate_detection_orbit_position,
    clear_all_detections,
    clear_visnav_data,
    generate_random_shape,
    get_agent_position,
    get_available_agents,
    get_orbit_center,
    get_orbit_params_with_direction,
    has_orbit_data,
    interpolate_shape_position,
    is_agent_airborne,
    is_detection_in_radar_coverage,
    detection_exists_in_real_key,
    remove_detection,
    remove_shadow_detection,
    set_agent_state,
    update_detection_position,
    update_shadow_detection_position,
    write_detection,
    write_orbit_change,
    write_radar_beams_config,
    write_shadow_detection,
    write_visnav_data,
)
from .constants import (
    AGENT_COMPONENTS,
    COMPONENT_ALIAS_TO_KEYWORD,
    COMPONENT_KEYWORD_TO_ALIAS,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s:%(name)s:%(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)

SCENARIOS_DIR = os.environ.get("SCENARIOS_DIR", "/app/scenarios")
scenario_loader = ScenarioLoader(SCENARIOS_DIR)


class DetectionAnimator:
    """Background thread that animates detection movement at 10Hz using randomized shapes."""

    def __init__(self):
        self._lock = threading.Lock()
        self._detections: dict[str, dict] = {}
        self._running = False
        self._thread: threading.Thread | None = None

    def add_detection(
        self,
        agent_id: str,
        track_id: str,
        center_lat: float,
        center_lon: float,
        radius_m: float,
        speed_mps: float = 12.0,
        agent_alt: float | None = None,
        source: str = "sentinel",
        altitude: float = 0.0,
    ) -> None:
        waypoints, perimeter_m = generate_random_shape(center_lat, center_lon, radius_m)
        key = f"{agent_id}:{track_id}"
        with self._lock:
            self._detections[key] = {
                "agent_id": agent_id,
                "track_id": track_id,
                "radius_m": radius_m,
                "speed_mps": speed_mps,
                "waypoints": waypoints,
                "perimeter_m": perimeter_m,
                "progress": 0.0,
                "agent_alt": agent_alt,
                "source": source,
                "altitude": altitude,
                "in_real_key": False,
            }
        if not self._running:
            self._start()

    def remove_detection(self, agent_id: str, track_id: str) -> None:
        key = f"{agent_id}:{track_id}"
        with self._lock:
            self._detections.pop(key, None)

    def get_active_track_ids(self) -> list[dict]:
        with self._lock:
            return [
                {"agent_id": d["agent_id"], "track_id": d["track_id"]}
                for d in self._detections.values()
            ]

    def clear_all(self) -> None:
        with self._lock:
            self._detections.clear()

    def _start(self) -> None:
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def _run_loop(self) -> None:
        dt = 0.1
        while self._running:
            with self._lock:
                detections = list(self._detections.items())
            for key, det in detections:
                try:
                    if not has_orbit_data(det["agent_id"]):
                        continue

                    perimeter_m = det["perimeter_m"]
                    if perimeter_m <= 0:
                        continue

                    progress_step = (det["speed_mps"] * dt) / perimeter_m
                    new_progress = det["progress"] + progress_step

                    if new_progress >= 1.0:
                        current_lat, current_lon = interpolate_shape_position(
                            det["waypoints"], 1.0
                        )
                        new_waypoints, new_perimeter = generate_random_shape(
                            current_lat, current_lon, det["radius_m"]
                        )
                        first_lat, first_lon = new_waypoints[0]
                        dlat = current_lat - first_lat
                        dlon = current_lon - first_lon
                        new_waypoints = [
                            (lat + dlat, lon + dlon) for lat, lon in new_waypoints
                        ]
                        overflow = new_progress - 1.0
                        with self._lock:
                            if key in self._detections:
                                self._detections[key]["waypoints"] = new_waypoints
                                self._detections[key]["perimeter_m"] = new_perimeter
                                self._detections[key]["progress"] = overflow
                        new_progress = overflow
                        det["waypoints"] = new_waypoints

                    with self._lock:
                        if key in self._detections:
                            self._detections[key]["progress"] = new_progress

                    lat, lon = interpolate_shape_position(
                        det["waypoints"], new_progress
                    )

                    update_shadow_detection_position(
                        det["agent_id"],
                        det["track_id"],
                        lat,
                        lon,
                        agent_alt=det.get("agent_alt"),
                    )

                    is_external = det.get("source") == "external"

                    if not is_external:
                        det_alt = det.get("agent_alt", 0.0)
                        if not is_detection_in_radar_coverage(
                            det["agent_id"], lat, lon, det_alt
                        ):
                            if det.get(
                                "in_real_key"
                            ) and not detection_exists_in_real_key(
                                det["agent_id"], det["track_id"]
                            ):
                                remove_shadow_detection(
                                    det["agent_id"], det["track_id"]
                                )
                                with self._lock:
                                    self._detections.pop(key, None)
                            continue

                    if det.get("in_real_key"):
                        update_detection_position(
                            det["agent_id"],
                            det["track_id"],
                            lat,
                            lon,
                            agent_alt=det.get("agent_alt"),
                        )
                    else:
                        write_detection(
                            det["agent_id"],
                            det["track_id"],
                            lat,
                            lon,
                            det.get("altitude", 0.0),
                            path=[{"latitude": lat, "longitude": lon}],
                            source=det.get("source", "sentinel"),
                        )
                        with self._lock:
                            if key in self._detections:
                                self._detections[key]["in_real_key"] = True
                except Exception as e:
                    logger.debug("Detection animation error: %s", e)
            time.sleep(dt)


detection_animator = DetectionAnimator()


VISNAV_STATUS_OFFSETS = {
    "tracking": 7.0,
    "unstable": 30.0,
    "relocalization": 60.0,
    "uninitialized": 80.0,
    "no image": 100.0,
    "too low": 120.0,
    "fail": 150.0,
}
VISNAV_DEFAULT_OFFSET = 3.0
VISNAV_DRIFT_RATE = 0.5
VISNAV_UPDATE_HZ = 6


class VisnavSimulator:
    """
    Background thread that simulates VisNav telemetry for sandbox agents.

    When activated for an agent, it reads the agent's current GPS position,
    applies a small wandering offset (simulating visual-navigation drift),
    and writes visnav_position + visnav_status to Redis at ~6 Hz.
    """

    def __init__(self):
        self._lock = threading.Lock()
        self._agents: dict[str, dict] = {}
        self._running = False
        self._thread: threading.Thread | None = None

    def activate(self, agent_id: str, status: str = "tracking") -> None:
        with self._lock:
            if agent_id in self._agents:
                self._agents[agent_id]["status"] = status
                if status != "fail":
                    self._agents[agent_id]["frozen_position"] = None
                return
            self._agents[agent_id] = {
                "status": status,
                "offset_lat": 0.0,
                "offset_lon": 0.0,
                "drift_angle": random.uniform(0, 2 * math.pi),
                "frozen_position": None,
            }
        if not self._running:
            self._start()

    def update_status(self, agent_id: str, status: str) -> None:
        with self._lock:
            if agent_id in self._agents:
                self._agents[agent_id]["status"] = status
                if status != "fail":
                    self._agents[agent_id]["frozen_position"] = None

    def deactivate(self, agent_id: str) -> None:
        with self._lock:
            self._agents.pop(agent_id, None)
        clear_visnav_data(agent_id)

    def deactivate_all(self) -> None:
        with self._lock:
            agent_ids = list(self._agents.keys())
            self._agents.clear()
        for agent_id in agent_ids:
            clear_visnav_data(agent_id)

    def is_active(self, agent_id: str) -> bool:
        with self._lock:
            return agent_id in self._agents

    def get_status(self, agent_id: str) -> str | None:
        with self._lock:
            entry = self._agents.get(agent_id)
            return entry["status"] if entry else None

    def _start(self) -> None:
        self._running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()

    def _run_loop(self) -> None:
        dt = 1.0 / VISNAV_UPDATE_HZ
        meters_per_deg_lat = 111000.0
        while self._running:
            with self._lock:
                snapshot = {k: dict(v) for k, v in self._agents.items()}

            for agent_id, state in snapshot.items():
                try:
                    pos = get_agent_position(agent_id)
                    if pos is None:
                        continue

                    gps_lat, gps_lon, gps_alt = pos

                    if state["status"] == "fail":
                        frozen = state.get("frozen_position")
                        if frozen is None:
                            frozen = (
                                gps_lat + state["offset_lat"],
                                gps_lon + state["offset_lon"],
                                gps_alt,
                            )
                            with self._lock:
                                if agent_id in self._agents:
                                    self._agents[agent_id]["frozen_position"] = frozen

                        frozen_offset = math.sqrt(
                            ((frozen[0] - gps_lat) * meters_per_deg_lat) ** 2
                            + (
                                (frozen[1] - gps_lon)
                                * meters_per_deg_lat
                                * math.cos(math.radians(gps_lat))
                            )
                            ** 2
                        )

                        write_visnav_data(
                            agent_id,
                            frozen[0],
                            frozen[1],
                            frozen[2],
                            state["status"],
                            offset_m=frozen_offset,
                        )
                        continue

                    meters_per_deg_lon = meters_per_deg_lat * math.cos(
                        math.radians(gps_lat)
                    )

                    max_offset = VISNAV_STATUS_OFFSETS.get(
                        state["status"], VISNAV_DEFAULT_OFFSET
                    )
                    drift_rate = VISNAV_DRIFT_RATE * (
                        max_offset / VISNAV_DEFAULT_OFFSET
                    )

                    state["drift_angle"] += random.uniform(-0.5, 0.5) * dt
                    state["offset_lat"] += (
                        drift_rate
                        * math.cos(state["drift_angle"])
                        * dt
                        / meters_per_deg_lat
                    )
                    state["offset_lon"] += (
                        drift_rate
                        * math.sin(state["drift_angle"])
                        * dt
                        / meters_per_deg_lon
                    )

                    offset_distance = math.sqrt(
                        (state["offset_lat"] * meters_per_deg_lat) ** 2
                        + (state["offset_lon"] * meters_per_deg_lon) ** 2
                    )
                    if offset_distance > max_offset:
                        scale = max_offset / offset_distance
                        state["offset_lat"] *= scale
                        state["offset_lon"] *= scale

                    with self._lock:
                        if agent_id in self._agents:
                            self._agents[agent_id]["offset_lat"] = state["offset_lat"]
                            self._agents[agent_id]["offset_lon"] = state["offset_lon"]
                            self._agents[agent_id]["drift_angle"] = state["drift_angle"]

                    visnav_lat = gps_lat + state["offset_lat"]
                    visnav_lon = gps_lon + state["offset_lon"]
                    visnav_alt = gps_alt

                    write_visnav_data(
                        agent_id,
                        visnav_lat,
                        visnav_lon,
                        visnav_alt,
                        state["status"],
                        offset_m=offset_distance,
                    )
                except Exception as e:
                    logger.debug("VisNav simulation error for %s: %s", agent_id, e)

            time.sleep(dt)


visnav_simulator = VisnavSimulator()

app = Flask(__name__, template_folder="templates")


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    return response


GUI_PORT = int(os.environ.get("GUI_WEB_PORT", 3002))

LOGO_PATHS = [
    sandbox_root / "gui" / "icons" / "eaglewatch-logo.png",
    sandbox_root / "frontend" / "public" / "icons" / "eaglewatch-logo.png",
    sandbox_root.parent / "gcs_fe" / "public" / "icons" / "eaglewatch-logo.png",
]

ALPINE_EAGLE_LOGO_PATHS = [
    sandbox_root / "gui" / "icons" / "alpine-eagle-logo.png",
    sandbox_root / "frontend" / "public" / "img" / "AE_Logo_White_Logo_Only.png",
    sandbox_root.parent / "gcs_fe" / "public" / "img" / "AE_Logo_White_Logo_Only.png",
]


ICON_DIRS = [
    sandbox_root / "gui" / "icons",
    sandbox_root / "frontend" / "public" / "icons",
    sandbox_root.parent / "gcs_fe" / "public" / "icons",
]


@app.route("/icons/<path:filename>")
def serve_icon(filename):
    """Serve icon files from known icon directories."""
    for icon_dir in ICON_DIRS:
        icon_path = icon_dir / filename
        if icon_path.exists():
            return send_from_directory(icon_dir, filename)
    return "", 404


@app.route("/static/eaglewatch-logo.png")
def serve_logo():
    """Serve the EagleWatch logo."""
    for path in LOGO_PATHS:
        if path.exists():
            return send_from_directory(path.parent, path.name)
    return "", 404


@app.route("/static/alpine-eagle-logo.png")
def serve_alpine_eagle_logo():
    """Serve the Alpine Eagle logo."""
    for path in ALPINE_EAGLE_LOGO_PATHS:
        if path.exists():
            return send_from_directory(path.parent, path.name)
    return "", 404


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/status")
def get_status():
    """Get current simulation and agent status."""
    try:
        r = get_redis_client()
        agents = get_available_agents()
        active_raw = r.get("active_agents")
        active = json.loads(
            active_raw.decode("utf-8")
            if isinstance(active_raw, bytes)
            else (active_raw or "[]")
        )

        agent_data = {}
        for agent_id in agents:
            airborne = is_agent_airborne(agent_id)
            has_orbit = has_orbit_data(agent_id)
            online = agent_id in (active or [])
            visnav_active = visnav_simulator.is_active(agent_id)
            visnav_status = visnav_simulator.get_status(agent_id)
            agent_pos = get_agent_position(agent_id)
            altitude = round(agent_pos[2], 1) if agent_pos else None
            agent_data[agent_id] = {
                "online": online,
                "airborne": airborne,
                "has_orbit": has_orbit,
                "visnav_active": visnav_active,
                "visnav_status": visnav_status,
                "altitude": altitude,
            }

        return jsonify(
            {
                "success": True,
                "agents": agents,
                "agent_data": agent_data,
                "active_detections": detection_animator.get_active_track_ids(),
            }
        )
    except Exception as e:
        logger.error("Error getting status: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/command", methods=["POST"])
def run_command():
    """Execute a simulation command (start/restart/stop)."""
    try:
        data = request.get_json() or {}
        cmd = data.get("command", "").lower()

        if cmd == "start":
            send_command(COMMAND_START)
            return jsonify({"success": True, "message": "Simulation started"})
        elif cmd == "restart":
            visnav_simulator.deactivate_all()
            detection_animator.clear_all()
            clear_all_detections()
            send_command(COMMAND_RESTART)
            return jsonify({"success": True, "message": "Simulation restarted"})
        elif cmd == "reset":
            visnav_simulator.deactivate_all()
            detection_animator.clear_all()
            clear_all_detections()
            send_command(COMMAND_RESET)
            return jsonify(
                {"success": True, "message": "Simulation reset (not started)"}
            )
        elif cmd == "stop":
            visnav_simulator.deactivate_all()
            send_command(COMMAND_STOP)
            return jsonify({"success": True, "message": "Simulation stopped"})
        else:
            return jsonify({"success": False, "error": f"Unknown command: {cmd}"})
    except Exception as e:
        logger.error("Error running command: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/agent/state", methods=["POST"])
def set_agent_state_api():
    """Set agent online/offline state."""
    try:
        data = request.get_json() or {}
        agent_id = data.get("agent_id")
        offline = data.get("offline", False)

        if not agent_id:
            return jsonify({"success": False, "error": "agent_id required"})

        set_agent_state(agent_id, offline=offline)
        return jsonify({"success": True})
    except Exception as e:
        logger.error("Error setting agent state: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/profile", methods=["GET", "POST"])
def handle_profile():
    """Get or set injection profile."""
    try:
        if request.method == "GET":
            agent_id = request.args.get("agent_id")
            profile_data = get_profile(agent_id=agent_id)
            return jsonify({"success": True, "profile": profile_data})
        else:
            data = request.get_json() or {}
            agent_id = data.get("agent_id")
            profile = data.get("profile", {})
            set_profile(profile, agent_id=agent_id)
            return jsonify({"success": True})
    except Exception as e:
        logger.error("Error handling profile: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/scenarios", methods=["GET"])
def list_scenarios():
    """List available scenarios with metadata."""
    try:
        available = scenario_loader.list_scenarios()
        scenarios = []
        for name in available:
            try:
                scenario_data = scenario_loader.load_scenario(name)
                metadata = scenario_data.get("metadata", {})
                scenarios.append(
                    {
                        "name": name,
                        "display_name": metadata.get("name", name),
                        "description": metadata.get("description", ""),
                    }
                )
            except Exception:
                scenarios.append(
                    {"name": name, "display_name": name, "description": ""}
                )

        r = get_redis_client()
        selected_raw = r.get(SANDBOX_SELECTED_SCENARIO_KEY)
        selected = (
            (
                selected_raw.decode("utf-8")
                if isinstance(selected_raw, bytes)
                else selected_raw
            )
            if selected_raw
            else None
        )

        return jsonify(
            {
                "success": True,
                "scenarios": scenarios,
                "selected": selected,
            }
        )
    except Exception as e:
        logger.error("Error listing scenarios: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/scenario", methods=["POST"])
def select_scenario():
    """Set the selected scenario in Redis."""
    try:
        data = request.get_json() or {}
        scenario_name = data.get("scenario", "").strip()

        if not scenario_name:
            return jsonify({"success": False, "error": "scenario is required"})

        available = scenario_loader.list_scenarios()
        if scenario_name not in available:
            return jsonify(
                {"success": False, "error": f"Unknown scenario: {scenario_name}"}
            )

        r = get_redis_client()
        r.set(SANDBOX_SELECTED_SCENARIO_KEY, scenario_name)

        positions = get_scenario_home_positions()
        position = positions.get(scenario_name)
        if position:
            r.set(
                SANDBOX_DEFAULT_HOME_POSITION_KEY,
                json.dumps(position) if isinstance(position, dict) else position,
            )

        return jsonify({"success": True, "message": f"Scenario set to {scenario_name}"})
    except Exception as e:
        logger.error("Error selecting scenario: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/visnav", methods=["POST"])
def handle_visnav():
    """Enable/disable VisNav simulation for an agent."""
    try:
        data = request.get_json() or {}
        agent_id = data.get("agent_id")
        enabled = data.get("enabled", False)
        status = data.get("status", "tracking")

        if not agent_id:
            return jsonify({"success": False, "error": "agent_id required"})

        if enabled:
            if visnav_simulator.is_active(agent_id):
                visnav_simulator.update_status(agent_id, status)
            else:
                visnav_simulator.activate(agent_id, status)
            return jsonify({"success": True, "message": "VisNav enabled"})
        else:
            visnav_simulator.deactivate(agent_id)
            return jsonify({"success": True, "message": "VisNav disabled"})
    except Exception as e:
        logger.error("Error handling visnav: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/radar-beams", methods=["POST"])
def set_radar_beams():
    """Update radar beams configuration."""
    try:
        data = request.get_json() or {}
        show = data.get("show", False)
        focused_range = data.get("focused_range", 30)
        distance_range = data.get("distance_range", 5000)

        write_radar_beams_config(show, focused_range, distance_range)
        return jsonify({"success": True})
    except Exception as e:
        logger.error("Error setting radar beams: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/orbit", methods=["GET", "POST"])
def handle_orbit():
    """Get current orbit params or request an orbit change."""
    try:
        agent_id = (
            request.args.get("agent_id")
            if request.method == "GET"
            else (request.get_json() or {}).get("agent_id")
        )

        if not agent_id:
            return jsonify({"success": False, "error": "agent_id required"})

        if request.method == "GET":
            params = get_orbit_params_with_direction(agent_id)
            if params is None:
                return jsonify({"success": False, "error": "No orbit data"})
            center_lat, center_lon, center_alt, radius, clockwise = params
            return jsonify(
                {
                    "success": True,
                    "orbit": {
                        "center_lat": center_lat,
                        "center_lon": center_lon,
                        "altitude": center_alt,
                        "radius": radius,
                        "clockwise": clockwise,
                    },
                }
            )

        data = request.get_json() or {}
        radius = data.get("radius")
        altitude = data.get("altitude")

        if radius is None and altitude is None:
            return jsonify({"success": False, "error": "radius or altitude required"})

        current = get_orbit_params_with_direction(agent_id)
        if current is None:
            return jsonify({"success": False, "error": "Agent is not in orbit"})

        _clat, _clon, cur_alt, cur_radius, _cw = current
        new_radius = float(radius) if radius is not None else cur_radius
        new_altitude = float(altitude) if altitude is not None else cur_alt

        write_orbit_change(agent_id, new_radius, new_altitude)
        return jsonify(
            {
                "success": True,
                "message": f"Orbit change requested: radius={new_radius}m, altitude={new_altitude}m",
            }
        )
    except Exception as e:
        logger.error("Error handling orbit: %s", e)
        return jsonify({"success": False, "error": str(e)})


@app.route("/api/detection", methods=["POST", "DELETE"])
def handle_detection():
    """Add or remove a detection."""
    try:
        data = request.get_json() or {}
        agent_id = data.get("agent_id")

        if not agent_id:
            return jsonify({"success": False, "error": "agent_id required"})

        if request.method == "DELETE":
            track_id = data.get("track_id")
            if not track_id:
                return jsonify({"success": False, "error": "track_id required"})
            detection_animator.remove_detection(agent_id, track_id)
            remove_detection(agent_id, track_id)
            remove_shadow_detection(agent_id, track_id)
            return jsonify({"success": True, "message": "Detection removed"})
        else:
            detection_type = data.get("detection_type", "unknown")
            track_id = str(random.randint(1000, 9999))

            agent_pos = get_agent_position(agent_id)
            agent_alt = agent_pos[2] if agent_pos else 100.0
            base_alt = (
                float(data["altitude"])
                if data.get("altitude") is not None
                else agent_alt
            )
            altitude = base_alt + random.uniform(-50, 50)

            source = "external" if detection_type == "external" else "sentinel"

            params = get_orbit_params_with_direction(agent_id)
            if params is None:
                return jsonify({"success": False, "error": "No orbit data for agent"})

            center_lat, center_lon, _center_alt, radius_m, _drone_clockwise = params
            detection_radius = radius_m * 0.5
            lat0, lon0 = calculate_detection_orbit_position(
                center_lat, center_lon, detection_radius, 0.0
            )
            write_shadow_detection(
                agent_id, track_id, lat0, lon0, float(altitude), source=source
            )

            initial_path = [{"latitude": lat0, "longitude": lon0}]
            if source == "external" or is_detection_in_radar_coverage(
                agent_id, lat0, lon0, altitude
            ):
                write_detection(
                    agent_id,
                    track_id,
                    lat0,
                    lon0,
                    float(altitude),
                    path=initial_path,
                    source=source,
                )

            detection_animator.add_detection(
                agent_id=agent_id,
                track_id=track_id,
                center_lat=center_lat,
                center_lon=center_lon,
                radius_m=detection_radius,
                speed_mps=12.0,
                agent_alt=base_alt,
                source=source,
                altitude=float(altitude),
            )
            return jsonify(
                {"success": True, "message": "Detection added", "track_id": track_id}
            )
    except Exception as e:
        logger.error("Error handling detection: %s", e)
        return jsonify({"success": False, "error": str(e)})


def main():
    logger.info("Starting EagleWatch Sandbox Web GUI on port %d", GUI_PORT)
    app.run(host="0.0.0.0", port=GUI_PORT, debug=False, threaded=True)


if __name__ == "__main__":
    main()
