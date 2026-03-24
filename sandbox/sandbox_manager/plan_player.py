"""Plan player for sequential command execution."""

import json
import logging
import math
import sys
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

sandbox_manager_dir = Path(__file__).parent
if str(sandbox_manager_dir) not in sys.path:
    sys.path.insert(0, str(sandbox_manager_dir))

commands_path = Path(__file__).parent.parent / "commands"
if str(commands_path) not in sys.path:
    sys.path.insert(0, str(commands_path.parent))

from redis_client import RedisClient
from data_handlers import DataHandlerRegistry
from plan_processor import insert_transition_commands, populate_transition_params
from simulation_command import SANDBOX_ORBIT_CHANGE_KEY
from commands import (
    BaseCommandExecutor,
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    LandingCommandExecutor,
    TransitionCommandExecutor,
    OrbitCommandExecutor,
)
from commands.path_generator import calculate_distance_meters

logger = logging.getLogger(__name__)


class PlanPlayer:
    """Executes a plan (array of commands) sequentially."""

    def __init__(
        self,
        redis_client: RedisClient,
        update_interval: float = 0.1,
        profile_manager: Any = None,
    ):
        """
        Initialize the plan player.

        Args:
            redis_client: RedisClient instance for applying updates
            update_interval: Time between updates in seconds (default: 0.1s)
            profile_manager: Optional; used by data handlers to read injection profile from Redis
        """
        self.redis = redis_client
        self.update_interval = update_interval
        self._profile_manager = profile_manager
        self._running = False
        self._update_timer: Optional[threading.Timer] = None

        self._current_state: Dict[str, Dict[str, Any]] = {}
        self._agents: List[str] = []
        self._hashes: Dict[str, Dict[str, Any]] = {}
        self._silvus_nodes: Dict[str, Any] = {}
        self._last_silvus_update: float = 0.0
        self._silvus_update_interval: float = 5.0

        self._plan_commands: List[Dict[str, Any]] = []
        self._current_command_index: int = 0
        self._current_command_executor: Optional[BaseCommandExecutor] = None
        self._previous_command_executor: Optional[BaseCommandExecutor] = None
        self._current_position: Dict[str, Dict[str, float]] = {}
        self._last_waypoint_injection_time: Optional[float] = None
        self._data_handler_registry: Optional[DataHandlerRegistry] = None
        self._prebuilt_executors: Dict[int, BaseCommandExecutor] = {}

    def _initialize_state_from_initial(self, initial_state: Dict[str, Any]) -> None:
        """Initialize current state from initial state."""
        self._agents = list(initial_state.get("agents", {}).keys())
        self._current_state = {}
        self._hashes = initial_state.get("hashes", {})
        self._silvus_nodes = initial_state.get("silvus", {})
        self._last_silvus_update = 0.0

        for agent_id, agent_data in initial_state.get("agents", {}).items():
            self._current_state[agent_id] = {}
            self._current_position[agent_id] = {}

            if "global_position" in agent_data:
                pos = agent_data["global_position"]
                self._current_position[agent_id] = {
                    "latitude": pos.get("latitude", 0.0),
                    "longitude": pos.get("longitude", 0.0),
                    "altitude": pos.get("altitude", 0.0),
                }
            elif (
                "agent_status" in agent_data
                and "global_position" in agent_data["agent_status"]
            ):
                pos = agent_data["agent_status"]["global_position"]
                self._current_position[agent_id] = {
                    "latitude": pos.get("latitude", 0.0),
                    "longitude": pos.get("longitude", 0.0),
                    "altitude": pos.get("altitude", 0.0),
                }

            for data_type, data in agent_data.items():
                self._current_state[agent_id][data_type] = data

        try:
            self._data_handler_registry = DataHandlerRegistry(
                initial_state,
                profile_manager=getattr(self, "_profile_manager", None),
                redis_client=self.redis,
            )
            self._data_handler_registry.start(time.time())

            handler_info = self._data_handler_registry.get_handler_info()
            logger.info(f"Data handlers initialized: {handler_info}")
        except Exception as e:
            logger.error(
                f"Error initializing data handler registry: {e}", exc_info=True
            )
            self._data_handler_registry = None

        logger.info(f"Initialized state with agents: {self._agents}")
        if not self._agents:
            logger.warning(
                "No agents found in initial_state! active_nodes/active_agents will be empty."
            )
        if self._silvus_nodes:
            self.redis.set_silvus_data(self._silvus_nodes)
            logger.info(f"Initialized silvus data with {len(self._silvus_nodes)} nodes")

    def load_plan(self, plan: Dict[str, Any]) -> None:
        """
        Load a plan for execution and insert transition commands.

        Args:
            plan: Plan dictionary with 'commands' array
        """
        if "commands" not in plan:
            raise ValueError("Plan must contain 'commands' array")

        if not isinstance(plan["commands"], list):
            raise ValueError("Plan 'commands' must be an array")

        original_commands = plan["commands"]
        self._plan_commands = self._insert_transition_commands(original_commands)
        self._current_command_index = 0
        self._current_command_executor = None
        self._command_start_time = None
        self._prebuilt_executors = {}

        logger.info(
            f"Loaded plan: {len(original_commands)} original commands, "
            f"{len(self._plan_commands)} total commands (with transitions)"
        )

    def _insert_transition_commands(
        self, commands: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Insert transition commands (100, 200) between commands.

        Delegates to shared plan_processor module.

        Args:
            commands: Original command list

        Returns:
            Command list with transition commands inserted
        """
        result = insert_transition_commands(commands)

        for i, cmd in enumerate(result):
            if cmd.get("type") == "transition":
                cmd_id = cmd.get("id")
                logger.debug(f"Inserted transition command id={cmd_id} at position {i}")

        return result

    def _precompute_all_waypoints(self) -> None:
        """
        Build executors and initialize waypoints for every command in the plan
        using simulated position/heading chained from the initial state.
        Stored in _prebuilt_executors keyed by command id for use when each command starts.

        """
        if not self._plan_commands or not self._agents:
            self._prebuilt_executors = {}
            return

        sim_position = {
            aid: dict(
                self._current_position.get(
                    aid,
                    {"latitude": 0.0, "longitude": 0.0, "altitude": 0.0},
                )
            )
            for aid in self._agents
        }
        sim_heading: Dict[str, Optional[float]] = {}
        for aid in self._agents:
            imu = self._current_state.get(aid, {}).get("imu_data", {})
            sim_heading[aid] = imu.get("yaw")

        self._prebuilt_executors = {}
        saved_index = self._current_command_index
        prev_executor: Optional[BaseCommandExecutor] = None

        for i in range(len(self._plan_commands)):
            self._current_command_index = i
            cmd = self._plan_commands[i]
            command_type = cmd.get("type")
            agent_id = cmd.get("agent_id")
            params = cmd.get("params", {})
            cmd_id = cmd.get("id", i + 1)

            if not command_type or not agent_id:
                continue

            start_position = sim_position.get(
                agent_id,
                {"latitude": 0.0, "longitude": 0.0, "altitude": 0.0},
            )
            start_heading = None
            if prev_executor:
                start_heading = prev_executor.get_final_direction()
            if start_heading is None:
                start_heading = sim_heading.get(agent_id)

            try:
                if command_type == "transition":
                    params = self._populate_transition_params(
                        cmd, start_position, start_heading
                    )
                    if params is None:
                        prev_executor = None
                        continue
                    executor = TransitionCommandExecutor(agent_id, params)
                elif command_type == "takeoff":
                    executor = TakeoffCommandExecutor(agent_id, params)
                elif command_type == "navigate":
                    previous_was_transition = prev_executor is not None and isinstance(
                        prev_executor, TransitionCommandExecutor
                    )
                    if previous_was_transition:
                        params = params.copy()
                        params["smooth_transition"] = False
                    executor = NavigationCommandExecutor(agent_id, params)
                elif command_type == "landing":
                    executor = LandingCommandExecutor(agent_id, params)
                elif command_type == "orbit":
                    executor = OrbitCommandExecutor(agent_id, params)
                else:
                    prev_executor = None
                    continue

                if isinstance(executor, OrbitCommandExecutor):
                    executor.initialize_waypoints(
                        start_position, start_heading=start_heading
                    )
                elif isinstance(executor, NavigationCommandExecutor):
                    executor.initialize_waypoints(
                        start_position,
                        start_heading=start_heading,
                    )
                elif isinstance(executor, LandingCommandExecutor):
                    executor.initialize_waypoints(
                        start_position, start_heading=start_heading
                    )
                elif isinstance(executor, TakeoffCommandExecutor):
                    executor.initialize_waypoints(
                        start_position, start_heading=start_heading
                    )
                else:
                    executor.initialize_waypoints(start_position)

                self._prebuilt_executors[cmd_id] = executor
                if executor.waypoints:
                    last = executor.waypoints[-1]
                    gp = last.get("global_position", {})
                    if gp:
                        sim_position[agent_id] = {
                            "latitude": gp.get("latitude", start_position["latitude"]),
                            "longitude": gp.get(
                                "longitude", start_position["longitude"]
                            ),
                            "altitude": gp.get("altitude", start_position["altitude"]),
                        }
                fd = executor.get_final_direction()
                if fd is not None:
                    sim_heading[agent_id] = fd
                prev_executor = executor
            except Exception as e:
                logger.warning(
                    f"Precompute failed for command {i} (type={command_type}): {e}",
                    exc_info=True,
                )
                prev_executor = None

        self._current_command_index = saved_index
        logger.info(
            f"Precomputed waypoints: {len(self._prebuilt_executors)} executors "
            f"(keyed by command id, excluding commands following orbit)"
        )

    def start(self, initial_state: Dict[str, Any], delay_seconds: float = 15.0) -> None:
        """
        Start plan execution.

        Args:
            initial_state: Initial state dictionary
            delay_seconds: Delay in seconds before starting command execution (default: 30.0)
        """
        if self._running:
            logger.warning("Plan player already running")
            return

        self._initialize_state_from_initial(initial_state)
        self._precompute_all_waypoints()
        self._running = True
        self._current_command_index = 0

        self._start_redis_updates()

        if delay_seconds > 0:
            logger.info(
                f"Waiting {delay_seconds:.1f} seconds before starting command execution..."
            )

            def delayed_start():
                time.sleep(delay_seconds)
                if self._running:
                    logger.info("Starting command execution...")
                    self._start_next_command()

            threading.Thread(target=delayed_start, daemon=True).start()
        else:
            self._start_next_command()

    def stop(self) -> None:
        """Stop plan execution."""
        self._running = False
        if self._update_timer:
            self._update_timer.cancel()
            self._update_timer = None
        self._current_command_executor = None
        logger.info("Plan player stopped")

    def _start_redis_updates(self) -> None:
        """Start periodic Redis key updates."""
        if self._update_timer:
            self._update_timer.cancel()

        self._update_redis_keys()

    def _update_redis_keys(self) -> None:
        """Update Redis keys with current state."""
        if not self._running:
            return

        try:
            current_time = time.time()

            if self._current_command_executor:
                self._process_current_command()

            if self._current_command_executor and isinstance(
                self._current_command_executor, OrbitCommandExecutor
            ):
                self._check_orbit_change()

            if self._data_handler_registry:
                try:
                    handler_updates = self._data_handler_registry.generate_updates(
                        current_time=current_time,
                        current_state=self._current_state,
                    )

                    for agent_id, agent_updates in handler_updates.get(
                        "agents", {}
                    ).items():
                        if agent_id not in self._current_state:
                            self._current_state[agent_id] = {}

                        for data_type, update_data in agent_updates.items():
                            if update_data is None:
                                if (
                                    data_type == "soc"
                                    and "agent_status" in self._current_state[agent_id]
                                ):
                                    self._current_state[agent_id]["agent_status"].pop(
                                        "soc", None
                                    )
                                    self._current_state[agent_id].pop("soc", None)
                                    self.redis.delete_key(f"{agent_id}_soc")
                                elif (
                                    data_type == "gps_health"
                                    and "agent_status" in self._current_state[agent_id]
                                ):
                                    self._current_state[agent_id]["agent_status"].pop(
                                        "gps_health", None
                                    )
                                    self._current_state[agent_id].pop(
                                        "gps_health", None
                                    )
                                    self.redis.delete_key(f"{agent_id}_gps_health")
                                continue
                            if (
                                data_type == "soc"
                                and "agent_status" in self._current_state[agent_id]
                            ):
                                if (
                                    "soc"
                                    not in self._current_state[agent_id]["agent_status"]
                                ):
                                    self._current_state[agent_id]["agent_status"][
                                        "soc"
                                    ] = {}
                                self._current_state[agent_id]["agent_status"][
                                    "soc"
                                ].update(update_data)
                                self._current_state[agent_id][data_type] = update_data
                            elif (
                                data_type == "gps_health"
                                and "agent_status" in self._current_state[agent_id]
                            ):
                                if (
                                    "gps_health"
                                    not in self._current_state[agent_id]["agent_status"]
                                ):
                                    self._current_state[agent_id]["agent_status"][
                                        "gps_health"
                                    ] = {}
                                self._current_state[agent_id]["agent_status"][
                                    "gps_health"
                                ].update(update_data)
                                self._current_state[agent_id][data_type] = update_data
                            elif data_type == "agent_status":
                                if "agent_status" not in self._current_state[agent_id]:
                                    self._current_state[agent_id]["agent_status"] = {}
                                self._merge_agent_status(
                                    self._current_state[agent_id]["agent_status"],
                                    update_data,
                                )
                            else:
                                self._current_state[agent_id][data_type] = update_data

                    silvus_update = handler_updates.get("silvus")
                    if silvus_update:
                        self._silvus_nodes = silvus_update
                        self.redis.set_silvus_data(self._silvus_nodes)
                except Exception as e:
                    logger.error(f"Error in data handler updates: {e}", exc_info=True)

            for agent_id in self._agents:
                if agent_id in self._current_state:
                    self._sync_status_into_agent_status(agent_id)
                    for data_type, data in self._current_state[agent_id].items():
                        key = f"{agent_id}_{data_type}"
                        if data_type == "imu_data" and "yaw" in data:
                            current_cmd = (
                                self._plan_commands[self._current_command_index]
                                if self._current_command_index
                                < len(self._plan_commands)
                                else None
                            )
                            cmd_id = (
                                current_cmd.get("id", "N/A") if current_cmd else "N/A"
                            )
                            cmd_type = (
                                current_cmd.get("type", "N/A") if current_cmd else "N/A"
                            )
                            wp_idx = (
                                (
                                    self._current_command_executor._current_waypoint_index
                                    - 1
                                )
                                if self._current_command_executor
                                else "N/A"
                            )
                            yaw_value = data.get("yaw")
                            logger.info(
                                f"[REDIS_WRITE] Writing to Redis key={key}: yaw={yaw_value}° (NED)\n"
                                f"  SOURCE_TRACE: command_id={cmd_id}, command_type={cmd_type}, waypoint_index={wp_idx}\n"
                                f"  NOTE: This NED yaw will be converted to ENU by backend/frontend if IS_SIM=false"
                            )
                        self.redis.set_key(key, data)

        except Exception as e:
            logger.error(f"Error updating Redis keys: {e}", exc_info=True)

        if self._running:
            if self._current_command_executor:
                injection_interval = 1.0 / self._current_command_executor.update_rate
            else:
                injection_interval = self.update_interval

            self._update_timer = threading.Timer(
                injection_interval, self._update_redis_keys
            )
            self._update_timer.start()

    def _start_next_command(self) -> None:
        """Start the next command in the plan."""
        if self._current_command_index >= len(self._plan_commands):
            logger.info("Plan execution complete - all commands finished")
            self._running = False
            return

        command_def = self._plan_commands[self._current_command_index]
        command_type = command_def.get("type")
        agent_id = command_def.get("agent_id")
        params = command_def.get("params", {})
        command_id = command_def.get("id", self._current_command_index + 1)

        if not command_type or not agent_id:
            logger.error(
                f"Invalid command at index {self._current_command_index}: missing type or agent_id"
            )
            self._current_command_index += 1
            self._start_next_command()
            return

        logger.info(
            f"[COMMAND_START] Starting command {self._current_command_index + 1}/{len(self._plan_commands)} "
            f"(id={command_id}): type={command_type}, agent={agent_id}"
        )

        start_position = self._current_position.get(
            agent_id,
            {
                "latitude": 0.0,
                "longitude": 0.0,
                "altitude": 0.0,
            },
        )

        start_heading = None
        from_previous_command = False
        if self._previous_command_executor:
            start_heading = self._previous_command_executor.get_final_direction()
            if start_heading is not None:
                from_previous_command = True
                logger.info(
                    f"[COMMAND_INIT] Command id={command_id}: Using previous command's final direction: "
                    f"start_heading={start_heading}°"
                )

        if start_heading is None and agent_id in self._current_state:
            imu_data = self._current_state[agent_id].get("imu_data", {})
            start_heading = imu_data.get("yaw")
            if start_heading is not None:
                logger.info(
                    f"[COMMAND_INIT] Command id={command_id}: Retrieving start_heading from state for {command_type}:\n"
                    f"  agent_id={agent_id}\n"
                    f"  current_state['{agent_id}']['imu_data']={imu_data}\n"
                    f"  retrieved start_heading={start_heading}°\n"
                    f"  start_position=({start_position['latitude']:.6f}, {start_position['longitude']:.6f}, {start_position['altitude']:.1f}m)"
                )

        if start_heading is None:
            logger.info(
                f"[COMMAND_INIT] Command id={command_id}: No previous direction found for {agent_id}, start_heading=None\n"
                f"  start_position=({start_position['latitude']:.6f}, {start_position['longitude']:.6f}, {start_position['altitude']:.1f}m)"
            )

        if from_previous_command and start_heading is not None:
            if agent_id not in self._current_state:
                self._current_state[agent_id] = {}
            if "imu_data" not in self._current_state[agent_id]:
                self._current_state[agent_id]["imu_data"] = {}
            old_yaw = self._current_state[agent_id]["imu_data"].get("yaw")
            self._current_state[agent_id]["imu_data"]["yaw"] = start_heading
            if old_yaw is not None and abs(old_yaw - start_heading) > 0.1:
                logger.info(
                    f"[COMMAND_INIT] Command id={command_id}: Updated state yaw to match previous command's final direction: "
                    f"{old_yaw}° -> {start_heading}° (diff={start_heading - old_yaw:+.2f}°)"
                )

        prebuilt = self._prebuilt_executors.get(command_id)
        if prebuilt is not None:
            executor = prebuilt
            executor._current_waypoint_index = 0
            self._current_command_executor = executor
            if hasattr(executor, "set_command_start_time"):
                executor.set_command_start_time(time.time())
            if agent_id in self._current_state:
                agent_status = self._current_state[agent_id].get("agent_status", {})
                state_updates = executor.on_command_start(agent_status)
                if state_updates:
                    if "agent_status" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["agent_status"] = {}
                    self._current_state[agent_id]["agent_status"].update(state_updates)
                    logger.info(
                        f"[COMMAND_START] Command id={command_id}: Applied state updates from on_command_start"
                    )
            logger.info(
                f"[COMMAND_START] Command id={command_id} started (prebuilt): "
                f"type={command_type}, agent={agent_id}, waypoints={len(executor.waypoints)}"
            )
            return

        try:
            if command_type == "transition":
                params = self._populate_transition_params(
                    command_def, start_position, start_heading
                )
                if params is None:
                    logger.warning(
                        f"[COMMAND_INIT] Command id={command_id}: Cannot populate transition params, skipping"
                    )
                    self._current_command_index += 1
                    self._start_next_command()
                    return
                executor = TransitionCommandExecutor(agent_id, params)
            elif command_type == "takeoff":
                executor = TakeoffCommandExecutor(agent_id, params)
                executor.initialize_waypoints(
                    start_position, start_heading=start_heading
                )
            elif command_type == "navigate":
                previous_was_transition = (
                    self._previous_command_executor is not None
                    and isinstance(
                        self._previous_command_executor, TransitionCommandExecutor
                    )
                )
                if previous_was_transition:
                    params = params.copy()
                    params["smooth_transition"] = False
                    logger.debug(
                        f"[COMMAND_INIT] Command id={command_id}: Previous command was transition, "
                        f"disabling smooth_transition for navigation command"
                    )
                executor = NavigationCommandExecutor(agent_id, params)
            elif command_type == "landing":
                executor = LandingCommandExecutor(agent_id, params)
            elif command_type == "orbit":
                executor = OrbitCommandExecutor(agent_id, params)
            else:
                logger.error(f"Unknown command type: {command_type}")
                self._current_command_index += 1
                self._start_next_command()
                return

            self._current_command_executor = executor
            executor._current_waypoint_index = 0

            if hasattr(executor, "set_command_start_time"):
                executor.set_command_start_time(time.time())

            logger.info(
                f"[COMMAND_INIT] Command id={command_id}: Calling initialize_waypoints with:\n"
                f"  start_position=({start_position['latitude']:.6f}, {start_position['longitude']:.6f}, {start_position['altitude']:.1f}m)\n"
                f"  start_heading={start_heading}°"
            )
            if isinstance(executor, NavigationCommandExecutor):
                executor.initialize_waypoints(
                    start_position,
                    start_heading=start_heading,
                )
            elif isinstance(executor, LandingCommandExecutor):
                executor.initialize_waypoints(
                    start_position, start_heading=start_heading
                )
            elif isinstance(executor, TakeoffCommandExecutor):
                executor.initialize_waypoints(
                    start_position, start_heading=start_heading
                )
            else:
                executor.initialize_waypoints(start_position)

            if (
                self._previous_command_executor
                and hasattr(executor, "waypoints")
                and executor.waypoints
                and isinstance(executor, NavigationCommandExecutor)
            ):
                prev_final_heading = (
                    self._previous_command_executor.get_final_direction()
                )
                if prev_final_heading is not None:
                    first_wp = executor.waypoints[0].get("global_position", {})
                    if first_wp and len(executor.waypoints) > 1:
                        second_wp = executor.waypoints[1].get("global_position", {})
                        if second_wp:
                            lat1_rad = math.radians(start_position["latitude"])
                            lat2_rad = math.radians(second_wp["latitude"])
                            dlon_rad = math.radians(
                                second_wp["longitude"] - start_position["longitude"]
                            )

                            east_comp = math.sin(dlon_rad) * math.cos(lat2_rad)
                            north_comp = math.cos(lat1_rad) * math.sin(
                                lat2_rad
                            ) - math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(
                                dlon_rad
                            )

                            target_bearing_rad = math.atan2(east_comp, north_comp)
                            target_heading_deg = math.degrees(target_bearing_rad)
                            target_heading_deg = (target_heading_deg + 360) % 360

                            heading_diff = target_heading_deg - prev_final_heading
                            heading_diff = ((heading_diff + 180) % 360) - 180

            if agent_id in self._current_state:
                agent_status = self._current_state[agent_id].get("agent_status", {})
                state_updates = executor.on_command_start(agent_status)
                if state_updates:
                    if "agent_status" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["agent_status"] = {}
                    self._current_state[agent_id]["agent_status"].update(state_updates)
                    logger.info(
                        f"[COMMAND_START] Command id={command_id}: Applied state updates from on_command_start"
                    )

            logger.info(
                f"[COMMAND_START] Command id={command_id} started: type={command_type}, "
                f"agent={agent_id}, start_position=({start_position['latitude']:.6f}, "
                f"{start_position['longitude']:.6f}, {start_position['altitude']:.1f}m), "
                f"waypoints={len(executor.waypoints)}"
            )

        except Exception as e:
            logger.error(f"Error creating command executor: {e}", exc_info=True)
            self._current_command_index += 1
            self._start_next_command()

    def _check_orbit_change(self) -> None:
        """
        Poll Redis for an orbit change request and, when found during an
        active orbit, transition the agent to a new orbit with updated
        radius / altitude while keeping the same center.
        """
        try:
            raw = self.redis.client.get(SANDBOX_ORBIT_CHANGE_KEY)
            if not raw:
                return
            self.redis.client.delete(SANDBOX_ORBIT_CHANGE_KEY)
            decoded = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            change_req = json.loads(decoded) if decoded else None
        except Exception:
            return

        if not isinstance(change_req, dict) or "agent_id" not in change_req:
            return

        if not self._current_command_executor:
            return

        if not isinstance(self._current_command_executor, OrbitCommandExecutor):
            logger.warning(
                "[ORBIT_CHANGE] Orbit change requested but current command is not orbit "
                f"(type={type(self._current_command_executor).__name__}), ignoring"
            )
            return

        orbit_exec = self._current_command_executor
        agent_id = orbit_exec.agent_id
        req_agent = change_req["agent_id"]
        if req_agent != agent_id:
            logger.warning(
                f"[ORBIT_CHANGE] Request agent_id={req_agent} does not match "
                f"current orbit agent_id={agent_id}, ignoring"
            )
            return

        new_radius = float(change_req.get("radius", orbit_exec.radius))
        new_altitude = float(change_req.get("altitude", orbit_exec.center_alt))

        logger.info(
            f"[ORBIT_CHANGE] Processing orbit change for {agent_id}: "
            f"radius {orbit_exec.radius}m -> {new_radius}m, "
            f"altitude {orbit_exec.center_alt}m -> {new_altitude}m"
        )

        current_cmd = self._plan_commands[self._current_command_index]
        command_id = current_cmd.get("id", self._current_command_index + 1)

        if agent_id in self._current_state:
            agent_status = self._current_state[agent_id].get("agent_status", {})
            state_updates = orbit_exec.on_command_end(agent_status)
            if state_updates:
                if "agent_status" not in self._current_state[agent_id]:
                    self._current_state[agent_id]["agent_status"] = {}
                for key, value in state_updates.items():
                    if value is None:
                        self._current_state[agent_id]["agent_status"].pop(key, None)
                    else:
                        self._current_state[agent_id]["agent_status"][key] = value

        current_pos = self._current_position.get(
            agent_id,
            {"latitude": 0.0, "longitude": 0.0, "altitude": 0.0},
        )

        new_orbit_params = {
            "center_lat": orbit_exec.center_lat,
            "center_lon": orbit_exec.center_lon,
            "center_alt": new_altitude,
            "radius": new_radius,
            "clockwise": orbit_exec.clockwise,
            "speed_mps": orbit_exec.speed_mps,
            "duration": orbit_exec.duration,
            "update_rate": orbit_exec.update_rate,
        }

        transition_cmd = {
            "id": f"orbit_change_transition_{command_id}",
            "type": "transition",
            "agent_id": agent_id,
            "params": {},
        }

        new_orbit_cmd = {
            "id": f"orbit_change_{command_id}",
            "type": "orbit",
            "agent_id": agent_id,
            "params": new_orbit_params,
        }

        insert_idx = self._current_command_index + 1
        self._plan_commands.insert(insert_idx, transition_cmd)
        self._plan_commands.insert(insert_idx + 1, new_orbit_cmd)

        remaining_count = len(self._plan_commands) - (insert_idx + 2)

        self._previous_command_executor = self._current_command_executor
        self._current_command_executor = None
        self._current_command_index += 1
        self._last_waypoint_injection_time = None

        logger.info(
            f"[ORBIT_CHANGE] Inserted transition + new orbit at index {insert_idx}. "
            f"Starting transition from current position "
            f"({current_pos['latitude']:.6f}, {current_pos['longitude']:.6f}). "
            f"Commands after new orbit: {remaining_count}"
        )

        self._start_next_command()

    def _process_current_command(self) -> None:
        """Process the current command - inject next waypoint from pre-generated array."""
        if not self._current_command_executor:
            return

        agent_id = self._current_command_executor.agent_id
        current_pos = self._current_position.get(
            agent_id,
            {
                "latitude": 0.0,
                "longitude": 0.0,
                "altitude": 0.0,
            },
        )

        if self._current_command_executor.is_complete(current_pos):
            current_command = self._plan_commands[self._current_command_index]
            command_id = current_command.get("id", self._current_command_index + 1)
            agent_id = self._current_command_executor.agent_id

            if agent_id in self._current_state:
                agent_status = self._current_state[agent_id].get("agent_status", {})
                state_updates = self._current_command_executor.on_command_end(
                    agent_status
                )
                if state_updates:
                    if "agent_status" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["agent_status"] = {}

                    for key, value in state_updates.items():
                        if value is None:
                            if key in self._current_state[agent_id]["agent_status"]:
                                old_value = self._current_state[agent_id][
                                    "agent_status"
                                ].pop(key)
                                logger.info(
                                    f"[COMMAND_END] Command id={command_id}: Removed key '{key}' from agent_status "
                                    f"(was: {old_value})"
                                )
                        else:
                            self._current_state[agent_id]["agent_status"][key] = value

                    logger.info(
                        f"[COMMAND_END] Command id={command_id}: Applied state updates from on_command_end. "
                        f"Updated keys: {list(state_updates.keys())}"
                    )

            logger.info(
                f"[COMMAND_END] Command {self._current_command_index + 1} (id={command_id}) completed: "
                f"type={current_command.get('type')}, "
                f"final_position=({current_pos['latitude']:.6f}, "
                f"{current_pos['longitude']:.6f}, {current_pos['altitude']:.1f}m)"
            )

            self._previous_command_executor = self._current_command_executor
            self._current_command_index += 1
            self._current_command_executor = None
            self._last_waypoint_injection_time = None
            self._start_next_command()
            return

        current_time = time.time()
        injection_interval = 1.0 / self._current_command_executor.update_rate

        if self._last_waypoint_injection_time is not None:
            time_since_last = current_time - self._last_waypoint_injection_time
            if time_since_last < injection_interval:
                return

        try:
            current_command = self._plan_commands[self._current_command_index]
            command_type = current_command.get("type")
            command_id = current_command.get("id", self._current_command_index + 1)
            waypoint_index = self._current_command_executor._current_waypoint_index

            waypoint_update = self._current_command_executor.get_next_waypoint()

            if waypoint_update is None:
                logger.debug(
                    f"[COMMAND_PROCESS] No more waypoints for command id={command_id} (type={command_type})"
                )
                return

            waypoint_index = self._current_command_executor._current_waypoint_index - 1
            executor_class = self._current_command_executor.__class__.__name__

            waypoint_yaw = waypoint_update.get("imu_data", {}).get("yaw")
            waypoint_pos = waypoint_update.get("global_position", {})
            old_state_yaw = (
                self._current_state.get(agent_id, {}).get("imu_data", {}).get("yaw")
            )

            total_waypoints = (
                len(self._current_command_executor.waypoints)
                if self._current_command_executor.waypoints
                else 0
            )

            logger.info(
                f"[WAYPOINT_INJECT] ========================================\n"
                f"  Command: id={command_id}, type={command_type}\n"
                f"  Waypoint: index={waypoint_index}/{total_waypoints-1}, executor={executor_class}\n"
                f"  YAW_SOURCE: waypoint_update['imu_data']['yaw']={waypoint_yaw}°\n"
                f"  YAW_OLD_STATE: _current_state['{agent_id}']['imu_data']['yaw']={old_state_yaw}°\n"
                f"  POSITION: ({waypoint_pos.get('latitude', 0):.6f}, {waypoint_pos.get('longitude', 0):.6f}, {waypoint_pos.get('altitude', 0):.1f}m)\n"
                f"========================================"
            )

            self._last_waypoint_injection_time = current_time

            if "global_position" in waypoint_update:
                pos = waypoint_update["global_position"]
                self._current_position[agent_id] = {
                    "latitude": pos.get("latitude", current_pos["latitude"]),
                    "longitude": pos.get("longitude", current_pos["longitude"]),
                    "altitude": pos.get("altitude", current_pos["altitude"]),
                }

            if agent_id not in self._current_state:
                self._current_state[agent_id] = {}

            if "imu_data" not in waypoint_update:
                updated_pos = self._current_position.get(agent_id, current_pos)
                old_yaw = (
                    self._current_state.get(agent_id, {}).get("imu_data", {}).get("yaw")
                )
                calculated_imu = self._calculate_yaw_from_path(
                    agent_id, updated_pos, old_yaw
                )
                if calculated_imu:
                    calculated_yaw = calculated_imu.get("yaw")
                    logger.info(
                        f"[YAW_SOURCE] Command id={command_id}, waypoint_index={waypoint_index}: "
                        f"SOURCE=CALCULATED_FROM_PATH, yaw={calculated_yaw}° "
                        f"(waypoint_update had no imu_data, calculated from path heading)"
                    )
                    waypoint_update["imu_data"] = calculated_imu
                elif old_yaw is not None:
                    logger.info(
                        f"[YAW_SOURCE] Command id={command_id}, waypoint_index={waypoint_index}: "
                        f"SOURCE=PRESERVED_FROM_STATE, yaw={old_yaw}° "
                        f"(waypoint_update had no imu_data, preserving previous state yaw)"
                    )
                    waypoint_update["imu_data"] = {
                        "roll": 0.0,
                        "pitch": 0.0,
                        "yaw": old_yaw,
                    }
                else:
                    logger.warning(
                        f"[YAW_SOURCE] Command id={command_id}, waypoint_index={waypoint_index}: "
                        f"SOURCE=NONE, yaw=None "
                        f"(waypoint_update had no imu_data, no previous yaw available)"
                    )
            else:
                provided_yaw = waypoint_update.get("imu_data", {}).get("yaw")
                if provided_yaw is not None:
                    logger.info(
                        f"[YAW_SOURCE] Command id={command_id}, waypoint_index={waypoint_index}: "
                        f"SOURCE=EXECUTOR_WAYPOINT, yaw={provided_yaw}° "
                        f"(from {executor_class}.get_next_waypoint())"
                    )
                else:
                    logger.warning(
                        f"[YAW_SOURCE] Command id={command_id}, waypoint_index={waypoint_index}: "
                        f"SOURCE=EXECUTOR_WAYPOINT_BUT_NULL, yaw=None "
                        f"(waypoint_update['imu_data'] exists but yaw is None)"
                    )

            for key, value in waypoint_update.items():
                if key == "global_position":
                    if "global_position" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["global_position"] = {}
                    self._current_state[agent_id]["global_position"].update(value)

                    home_position = (
                        self._current_state.get(agent_id, {})
                        .get("agent_status", {})
                        .get("home_position", {})
                    )
                    home_altitude = home_position.get("altitude", 0.0)
                    current_altitude = value.get(
                        "altitude",
                        self._current_state[agent_id]["global_position"].get(
                            "altitude", 0.0
                        ),
                    )
                    hgl = current_altitude - home_altitude
                    self._current_state[agent_id]["global_position"]["hgl"] = hgl

                    if "agent_status" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["agent_status"] = {}
                    if (
                        "global_position"
                        not in self._current_state[agent_id]["agent_status"]
                    ):
                        self._current_state[agent_id]["agent_status"][
                            "global_position"
                        ] = {}
                    self._current_state[agent_id]["agent_status"][
                        "global_position"
                    ].update(value)
                    self._current_state[agent_id]["agent_status"]["global_position"][
                        "hgl"
                    ] = hgl
                elif key == "imu_data":
                    if "imu_data" not in self._current_state[agent_id]:
                        self._current_state[agent_id]["imu_data"] = {}
                    if "yaw" in value:
                        old_yaw = self._current_state[agent_id]["imu_data"].get("yaw")
                        new_yaw = value.get("yaw")
                        yaw_diff = None
                        if old_yaw is not None and new_yaw is not None:
                            yaw_diff = ((new_yaw - old_yaw + 180) % 360) - 180
                        if old_yaw != new_yaw:
                            logger.info(
                                f"[YAW_STATE_UPDATE] Command id={command_id}, waypoint_index={waypoint_index}: "
                                f"STATE yaw changed: {old_yaw}° -> {new_yaw}° "
                                f"(diff={yaw_diff:+.2f}°, command_type={command_type})"
                            )
                        else:
                            logger.debug(
                                f"[YAW_STATE_STABLE] Command id={command_id}, waypoint_index={waypoint_index}: "
                                f"STATE yaw remains: {new_yaw}°"
                            )
                    self._current_state[agent_id]["imu_data"].update(value)
                else:
                    self._current_state[agent_id][key] = value

        except Exception as e:
            logger.error(f"Error processing command: {e}", exc_info=True)

    def _populate_transition_params(
        self,
        command_def: Dict[str, Any],
        start_position: Dict[str, float],
        start_heading: Optional[float],
    ) -> Optional[Dict[str, Any]]:
        """
        Populate transition command parameters dynamically.

        Delegates to shared plan_processor module.
        """
        if start_heading is None:
            agent_id = command_def.get("agent_id")
            if agent_id and agent_id in self._current_state:
                imu_data = self._current_state[agent_id].get("imu_data", {})
                start_heading = imu_data.get("yaw")
            if start_heading is None:
                logger.debug(
                    f"Populating transition params: No start_heading available, using 0°"
                )
                start_heading = 0.0

        params = populate_transition_params(
            command_def,
            start_position,
            start_heading,
            self._current_command_index,
            self._plan_commands,
        )

        if params:
            command_id = command_def.get("id", 0)
            logger.debug(
                f"Populating transition params: command_id={command_id}, "
                f"start_heading={start_heading}°, end_heading={params.get('end_heading', 0)}°"
            )

        return params

    def _calculate_yaw_from_path(
        self,
        agent_id: str,
        current_pos: Dict[str, float],
        previous_yaw: Optional[float] = None,
    ) -> Optional[Dict[str, float]]:
        """
        Calculate yaw from path heading automatically, with gradual transition from previous heading.

        Args:
            agent_id: Agent ID
            current_pos: Current position
            previous_yaw: Previous yaw angle in degrees (for gradual transition)

        Returns:
            IMU data with calculated yaw, or None if cannot calculate
        """
        if (
            not self._current_command_executor
            or not self._current_command_executor.waypoints
        ):
            return None

        waypoint_index = self._current_command_executor._current_waypoint_index
        if waypoint_index >= len(self._current_command_executor.waypoints):
            return None

        next_wp = (
            self._current_command_executor.waypoints[waypoint_index]
            if waypoint_index < len(self._current_command_executor.waypoints)
            else None
        )

        if not next_wp:
            return None

        next_pos = next_wp.get("global_position", {})
        if not next_pos:
            return None

        lat1_rad = math.radians(current_pos["latitude"])
        lat2_rad = math.radians(next_pos["latitude"])
        dlon_rad = math.radians(next_pos["longitude"] - current_pos["longitude"])

        east_component = math.sin(dlon_rad) * math.cos(lat2_rad)
        north_component = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(
            lat1_rad
        ) * math.cos(lat2_rad) * math.cos(dlon_rad)

        bearing_rad = math.atan2(east_component, north_component)
        bearing = math.degrees(bearing_rad)
        target_yaw = (bearing + 360) % 360

        yaw = target_yaw
        return {"roll": 0.0, "pitch": 0.0, "yaw": yaw}

    def _sync_status_into_agent_status(self, agent_id: str) -> None:
        """
        Ensure agent_status blob has the latest soc and gps_health from
        current_state before we write to Redis, so the app always sees
        the injected battery/GPS/network state when it reads agent_id_agent_status.
        """
        state = self._current_state.get(agent_id)
        if not state:
            return
        agent_status = state.get("agent_status")
        if not agent_status:
            return
        if "soc" in state and state["soc"] is not None:
            agent_status["soc"] = (
                dict(state["soc"]) if isinstance(state["soc"], dict) else state["soc"]
            )
        if "gps_health" in state and state["gps_health"] is not None:
            agent_status["gps_health"] = (
                dict(state["gps_health"])
                if isinstance(state["gps_health"], dict)
                else state["gps_health"]
            )

    def _merge_agent_status(
        self, target: Dict[str, Any], source: Dict[str, Any]
    ) -> None:
        """
        Deep merge source into target, preserving position data from commands.
        Skips soc and gps_health so values set by BatteryHandler and GPSHealthHandler
        (from the injection profile) are not overwritten by stale agent_status data.

        Args:
            target: Target dictionary (will be modified)
            source: Source dictionary to merge from
        """
        skip_keys = {"global_position", "local_position", "soc", "gps_health"}
        for key, value in source.items():
            if key in skip_keys:
                continue
            elif (
                isinstance(value, dict)
                and key in target
                and isinstance(target[key], dict)
            ):
                self._merge_agent_status(target[key], value)
            else:
                target[key] = value
