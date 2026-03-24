"""
Injector: loads scenarios and injects mocked data into Redis.

Used by the sandbox_manager to drive scenario playback and static state updates.
"""

import json
import logging
import os
import signal
import sys
import time
from pathlib import Path
from typing import Any

from redis_client import RedisClient
from scenario_loader import ScenarioLoader
from plan_player import PlanPlayer
from data_handlers import DataHandlerRegistry
from injection_profile import InjectionProfileManager
from simulation_command import (
    get_command,
    COMMAND_STOP,
    COMMAND_RESTART,
    SANDBOX_DEFAULT_HOME_POSITION_KEY,
)
from system_state_manager import SystemStateManager
from scanning_marker_listener import ScanningMarkerListener
from version_config import (
    get_config_default,
    get_scenario_home_positions,
    load_version_config,
)

logger = logging.getLogger("sandbox_manager.injector")


def inject_scenario_home_position(
    redis_client: RedisClient, scenario_name: str
) -> None:
    """Look up the home position for the given scenario and write it to Redis."""
    positions = get_scenario_home_positions()
    position = positions.get(scenario_name)
    if position:
        redis_client.set_key(SANDBOX_DEFAULT_HOME_POSITION_KEY, position)
        logger.info(
            "Injected home position for scenario '%s': %s",
            scenario_name,
            position,
        )
    else:
        logger.warning(
            "No home position configured for scenario '%s'",
            scenario_name,
        )


def inject_initial_state_only(
    redis_client: RedisClient, scenario_name: str | None = None
) -> None:
    """
    Load the configured scenario and inject only its initial state into Redis.
    Does not start SystemStateManager, plan playback, or static update loop.
    Used at sandbox load so the UI shows drones/components in initial state
    before the user clicks Start.
    """
    version_config = load_version_config()
    if not scenario_name:
        scenario_name = os.getenv(
            "SCENARIO",
            get_config_default(version_config, "SCENARIO", "basic_single_uav"),
        )
    scenarios_dir = os.getenv("SCENARIOS_DIR", "/app/scenarios")
    loader = ScenarioLoader(scenarios_dir)
    available = loader.list_scenarios()
    if scenario_name not in available:
        logger.warning(
            "inject_initial_state_only: scenario '%s' not in %s, skipping",
            scenario_name,
            available,
        )
        return
    scenario = loader.load_scenario(scenario_name)
    initial_state = scenario.get("initial_state")
    if not initial_state:
        logger.warning(
            "inject_initial_state_only: scenario '%s' has no initial_state, skipping",
            scenario_name,
        )
        return
    redis_client.inject_initial_state(initial_state)
    inject_scenario_home_position(redis_client, scenario_name)
    logger.info(
        "Injected initial state only (scenario=%s); waiting for Start to begin simulation.",
        scenario_name,
    )


class Injector:
    """
    Loads scenarios and injects mocked data into Redis for frontend testing.
    Supports plan-based execution (plan.json) or static mode.
    """

    def __init__(self, scenario_override: str | None = None):
        version_config = load_version_config()

        self.redis_host = os.getenv(
            "REDIS_HOST", get_config_default(version_config, "REDIS_HOST", "localhost")
        )
        self.redis_port = int(
            os.getenv(
                "REDIS_PORT", get_config_default(version_config, "REDIS_PORT", "6379")
            )
        )
        if scenario_override:
            self.scenario_name = scenario_override
        else:
            self.scenario_name = os.getenv(
                "SCENARIO",
                get_config_default(version_config, "SCENARIO", "basic_single_uav"),
            )
        self.scenarios_dir = os.getenv("SCENARIOS_DIR", "/app/scenarios")

        self.redis_client: RedisClient | None = None
        self.scenario_loader: ScenarioLoader | None = None
        self.plan_player: PlanPlayer | None = None
        self.data_handler_registry: DataHandlerRegistry | None = None
        self.system_state_manager: SystemStateManager | None = None
        self.scanning_marker_listener: ScanningMarkerListener | None = None

        self._shutdown_requested = False

    def setup_signal_handlers(self) -> None:
        """Set up signal handlers for graceful shutdown."""
        signal.signal(signal.SIGTERM, self._handle_shutdown)
        signal.signal(signal.SIGINT, self._handle_shutdown)

    def _handle_shutdown(self, signum: int, frame) -> None:
        """Handle shutdown signals."""
        logger.info(f"Received signal {signum}, initiating shutdown...")
        self._shutdown_requested = True
        if self.plan_player:
            self.plan_player.stop()
        if self.system_state_manager:
            self.system_state_manager.stop()
        if self.scanning_marker_listener:
            self.scanning_marker_listener.stop()

    def _is_stop_requested(self) -> bool:
        """True if Redis has stop or restart (exit run() so manager can flush and start fresh)."""
        if self.redis_client is None:
            return False
        cmd = get_command(self.redis_client)
        return cmd in (COMMAND_STOP, COMMAND_RESTART)

    def run(
        self,
        initial_delay_seconds: float = 7.0,
        redis_client: RedisClient | None = None,
        skip_initial_inject: bool = False,
    ) -> None:
        """
        Main execution flow: load scenario, inject state (unless skipped), run plan or static updates.

        When run by sandbox_manager after load, caller passes skip_initial_inject=True so
        initial state is not re-injected (manager already did it at startup).
        """
        self.setup_signal_handlers()

        logger.info(f"Redis: {self.redis_host}:{self.redis_port}")
        logger.info(f"Scenario: {self.scenario_name}")

        if redis_client is not None:
            self.redis_client = redis_client
        else:
            if initial_delay_seconds > 0:
                logger.info(
                    "Waiting %.1f seconds for gcs_be to initialize and flush Redis...",
                    initial_delay_seconds,
                )
                time.sleep(initial_delay_seconds)
            self.redis_client = RedisClient(
                host=self.redis_host,
                port=self.redis_port,
            )
            self.redis_client.connect()

        self.scanning_marker_listener = ScanningMarkerListener(self.redis_client)
        self.scanning_marker_listener.start()

        self.scenario_loader = ScenarioLoader(self.scenarios_dir)

        available = self.scenario_loader.list_scenarios()
        logger.info(f"Available scenarios: {available}")

        if self.scenario_name not in available:
            logger.error(f"Scenario '{self.scenario_name}' not found!")
            logger.error(f"Available scenarios: {available}")
            sys.exit(1)

        scenario = self.scenario_loader.load_scenario(self.scenario_name)

        metadata = scenario.get("metadata", {})
        if metadata:
            logger.info(f"Scenario: {metadata.get('name', self.scenario_name)}")
            if "description" in metadata:
                logger.info(f"Description: {metadata['description']}")

        initial_state = scenario["initial_state"]
        if not skip_initial_inject:
            self.redis_client.inject_initial_state(initial_state)
            logger.info("Initial state injected successfully")
        else:
            logger.info("Skipping initial state inject (already applied at load)")

        self.system_state_manager = SystemStateManager(
            redis_client=self.redis_client,
            initial_state=initial_state,
            update_interval=1.0,
        )
        self.system_state_manager.start()
        logger.info("SystemStateManager started")

        plan = scenario.get("plan")
        if plan and not self._shutdown_requested:
            logger.info("Using plan-based execution (plan.json)")

            silvus_nodes = initial_state.get("silvus", {})
            if silvus_nodes:
                self.redis_client.set_silvus_data(silvus_nodes)
                logger.info(
                    f"Pre-initialized silvus data with {len(silvus_nodes)} nodes"
                )

            profile_manager = InjectionProfileManager()
            self.plan_player = PlanPlayer(
                redis_client=self.redis_client,
                update_interval=0.1,
                profile_manager=profile_manager,
            )
            self.plan_player.load_plan(plan)
            self.plan_player.start(initial_state, delay_seconds=2.0)

            while not self._shutdown_requested:
                if self._is_stop_requested():
                    self._shutdown_requested = True
                    if self.plan_player:
                        self.plan_player.stop()
                    if self.system_state_manager:
                        self.system_state_manager.stop()
                    if self.scanning_marker_listener:
                        self.scanning_marker_listener.stop()
                    break
                time.sleep(1)
        else:
            logger.info("No plan found, running in static mode")
            logger.info("Keeping Redis keys updated (gcs_be polls these)...")

            profile_manager = InjectionProfileManager()
            try:
                self.data_handler_registry = DataHandlerRegistry(
                    initial_state,
                    profile_manager=profile_manager,
                    redis_client=self.redis_client,
                )
                self.data_handler_registry.start(time.time())
            except Exception as e:
                logger.error(
                    f"Error initializing data handler registry: {e}", exc_info=True
                )
                self.data_handler_registry = None

            current_state = {}

            for agent_id, agent_data in initial_state.get("agents", {}).items():
                current_state[agent_id] = agent_data.copy()

            silvus_nodes = initial_state.get("silvus", {})
            if silvus_nodes:
                self.redis_client.set_silvus_data(silvus_nodes)

            while not self._shutdown_requested:
                if self._is_stop_requested():
                    self._shutdown_requested = True
                    if self.system_state_manager:
                        self.system_state_manager.stop()
                    if self.scanning_marker_listener:
                        self.scanning_marker_listener.stop()
                    break
                try:
                    current_time = time.time()

                    if self.data_handler_registry:
                        handler_updates = self.data_handler_registry.generate_updates(
                            current_time=current_time,
                            current_state=current_state,
                        )

                        for agent_id, agent_updates in handler_updates.get(
                            "agents", {}
                        ).items():
                            if agent_id not in current_state:
                                current_state[agent_id] = {}

                            for data_type, update_data in agent_updates.items():
                                if update_data is None:
                                    if (
                                        data_type == "soc"
                                        and "agent_status" in current_state[agent_id]
                                    ):
                                        current_state[agent_id]["agent_status"].pop(
                                            "soc", None
                                        )
                                        current_state[agent_id].pop("soc", None)
                                        self.redis_client.delete_key(f"{agent_id}_soc")
                                    elif (
                                        data_type == "gps_health"
                                        and "agent_status" in current_state[agent_id]
                                    ):
                                        current_state[agent_id]["agent_status"].pop(
                                            "gps_health", None
                                        )
                                        current_state[agent_id].pop("gps_health", None)
                                        self.redis_client.delete_key(
                                            f"{agent_id}_gps_health"
                                        )
                                    continue
                                if (
                                    data_type == "soc"
                                    and "agent_status" in current_state[agent_id]
                                ):
                                    if (
                                        "soc"
                                        not in current_state[agent_id]["agent_status"]
                                    ):
                                        current_state[agent_id]["agent_status"][
                                            "soc"
                                        ] = {}
                                    current_state[agent_id]["agent_status"][
                                        "soc"
                                    ].update(update_data)
                                    current_state[agent_id][data_type] = update_data
                                elif (
                                    data_type == "gps_health"
                                    and "agent_status" in current_state[agent_id]
                                ):
                                    if (
                                        "gps_health"
                                        not in current_state[agent_id]["agent_status"]
                                    ):
                                        current_state[agent_id]["agent_status"][
                                            "gps_health"
                                        ] = {}
                                    current_state[agent_id]["agent_status"][
                                        "gps_health"
                                    ].update(update_data)
                                    current_state[agent_id][data_type] = update_data
                                elif data_type == "agent_status":
                                    if "agent_status" not in current_state[agent_id]:
                                        current_state[agent_id]["agent_status"] = {}
                                    agent_status = current_state[agent_id][
                                        "agent_status"
                                    ]
                                    for k, v in update_data.items():
                                        if k not in ("soc", "gps_health"):
                                            agent_status[k] = v
                                else:
                                    current_state[agent_id][data_type] = update_data

                        silvus_update = handler_updates.get("silvus")
                        if silvus_update:
                            self.redis_client.set_silvus_data(silvus_update)

                    for agent_id, agent_data in current_state.items():
                        agent_status = agent_data.get("agent_status")
                        if agent_status:
                            if "soc" in agent_data and agent_data["soc"] is not None:
                                agent_status["soc"] = (
                                    dict(agent_data["soc"])
                                    if isinstance(agent_data["soc"], dict)
                                    else agent_data["soc"]
                                )
                            if (
                                "gps_health" in agent_data
                                and agent_data["gps_health"] is not None
                            ):
                                agent_status["gps_health"] = (
                                    dict(agent_data["gps_health"])
                                    if isinstance(agent_data["gps_health"], dict)
                                    else agent_data["gps_health"]
                                )
                        for data_type, data in agent_data.items():
                            key = f"{agent_id}_{data_type}"
                            self.redis_client.set_key(key, data)

                    time.sleep(0.1)
                except Exception as e:
                    logger.error(f"Error in static mode: {e}")
                    time.sleep(1)

        logger.info("Injector shutdown complete")
