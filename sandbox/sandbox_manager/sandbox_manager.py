#!/usr/bin/env python3
"""
Eagle GCS Sandbox Manager

Entry point for the sandbox. Simulation is started only on a start/restart
command (written to Redis by the GUI or client). Restart flushes Redis then
starts from scratch; stop stops injection until the next start.
"""

import logging
import os
import sys
import time
from pathlib import Path

sandbox_manager_dir = Path(__file__).parent
if str(sandbox_manager_dir) not in sys.path:
    sys.path.insert(0, str(sandbox_manager_dir))

from redis_client import RedisClient
from injector import Injector, inject_initial_state_only
from injection_profile import SANDBOX_INJECTION_PROFILE_KEY
from simulation_command import (
    get_command,
    send_command,
    COMMAND_START,
    COMMAND_RESTART,
    COMMAND_RESET,
    SANDBOX_SELECTED_SCENARIO_KEY,
)

log_level = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, log_level, logging.INFO),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("sandbox_manager")

GCS_BE_INIT_DELAY = 7.0
COMMAND_POLL_INTERVAL = 0.5
SANDBOX_FRONTEND_CONNECTED_KEY = "sandbox:frontend_connected"
FRONTEND_CONNECT_POLL_INTERVAL = 1.0
TUTORIAL_MODE_DEFAULT_SCENARIO = "basic_single_uav"


def _wait_for_frontend_connected(redis_client: RedisClient) -> None:
    while True:
        raw = redis_client.client.get(SANDBOX_FRONTEND_CONNECTED_KEY)
        val = (raw.decode("utf-8") if isinstance(raw, bytes) else raw) if raw else None
        if val == "1":
            return
        time.sleep(FRONTEND_CONNECT_POLL_INTERVAL)


def main() -> None:
    """Run the sandbox: wait for start/restart command, then run injector; loop."""
    logger.info("=" * 60)
    logger.info("Eagle GCS Sandbox Manager Starting")
    logger.info("=" * 60)

    logger.info(
        "Waiting %.1f seconds for gcs_be to initialize...",
        GCS_BE_INIT_DELAY,
    )
    time.sleep(GCS_BE_INIT_DELAY)

    redis_host = os.getenv("REDIS_HOST", "localhost")
    redis_port = int(os.getenv("REDIS_PORT", "6379"))
    redis_client = RedisClient(host=redis_host, port=redis_port)
    redis_client.connect()

    if redis_client.client.exists(SANDBOX_INJECTION_PROFILE_KEY):
        redis_client.client.delete(SANDBOX_INJECTION_PROFILE_KEY)
        logger.info("Cleared stale injection profile from previous session")

    logger.info("Waiting for frontend connection...")
    _wait_for_frontend_connected(redis_client)
    logger.info("Frontend connected")

    tutorial_mode = os.getenv("TUTORIAL_MODE", "false").lower() == "true"

    selected_scenario = redis_client.client.get(SANDBOX_SELECTED_SCENARIO_KEY)
    if selected_scenario:
        scenario_name = (
            selected_scenario.decode("utf-8")
            if isinstance(selected_scenario, bytes)
            else selected_scenario
        )
        logger.info(
            "Found previously selected scenario '%s', injecting initial state",
            scenario_name,
        )
        inject_initial_state_only(redis_client, scenario_name=scenario_name)
    elif tutorial_mode:
        logger.info(
            "Tutorial mode: no scenario selected, defaulting to '%s'",
            TUTORIAL_MODE_DEFAULT_SCENARIO,
        )
        redis_client.client.set(
            SANDBOX_SELECTED_SCENARIO_KEY, TUTORIAL_MODE_DEFAULT_SCENARIO
        )
        inject_initial_state_only(
            redis_client, scenario_name=TUTORIAL_MODE_DEFAULT_SCENARIO
        )
    else:
        logger.info(
            "No scenario selected yet. Waiting for user to select a scenario and click Start."
        )

    if tutorial_mode:
        logger.info("Tutorial mode enabled: auto-starting simulation")
        send_command(COMMAND_START, redis_client=redis_client)

    logger.info("Waiting for simulation start or restart command...")

    while True:
        try:
            cmd = get_command(redis_client)
            skip_initial_inject = True
            if cmd == COMMAND_RESET:
                logger.info(
                    "Reset command: flushing Redis and re-injecting initial state (no start)"
                )
                selected_raw = redis_client.client.get(SANDBOX_SELECTED_SCENARIO_KEY)
                scenario_override = None
                if selected_raw:
                    scenario_override = (
                        selected_raw.decode("utf-8")
                        if isinstance(selected_raw, bytes)
                        else selected_raw
                    )
                redis_client.flush()
                logger.info("Cleared all Redis data including injection profile")
                try:
                    redis_client.client.publish("sandbox:restart", "1")
                except Exception as e:
                    logger.warning(f"Could not publish sandbox:restart: {e}")
                if scenario_override:
                    redis_client.client.set(
                        SANDBOX_SELECTED_SCENARIO_KEY, scenario_override
                    )
                inject_initial_state_only(redis_client, scenario_name=scenario_override)
                logger.info("Reset complete, waiting for user to click Start")
                time.sleep(COMMAND_POLL_INTERVAL)
                continue
            if cmd == COMMAND_RESTART:
                logger.info("Restart command: flushing Redis, then starting simulation")
                redis_client.flush()
                logger.info("Cleared all Redis data including injection profile")
                try:
                    redis_client.client.publish("sandbox:restart", "1")
                except Exception as e:
                    logger.warning(f"Could not publish sandbox:restart: {e}")
                cmd = COMMAND_START
                skip_initial_inject = False
            if cmd == COMMAND_START:
                selected_raw = redis_client.client.get(SANDBOX_SELECTED_SCENARIO_KEY)
                scenario_override = None
                if selected_raw:
                    scenario_override = (
                        selected_raw.decode("utf-8")
                        if isinstance(selected_raw, bytes)
                        else selected_raw
                    )
                    logger.info(
                        "Start command: starting injector with scenario '%s'",
                        scenario_override,
                    )
                else:
                    logger.info("Start command: starting injector (default scenario)")
                injector = Injector(scenario_override=scenario_override)
                try:
                    injector.run(
                        initial_delay_seconds=0,
                        redis_client=redis_client,
                        skip_initial_inject=skip_initial_inject,
                    )
                except Exception as e:
                    logger.error(f"Injector error: {e}", exc_info=True)
                logger.info("Injector stopped, waiting for next start/restart command")
            time.sleep(COMMAND_POLL_INTERVAL)
        except KeyboardInterrupt:
            logger.info("Interrupted by user")
            break
        except Exception as e:
            logger.error(f"Sandbox manager error: {e}", exc_info=True)
            time.sleep(COMMAND_POLL_INTERVAL)

    logger.info("Sandbox manager shutdown complete")


if __name__ == "__main__":
    main()
