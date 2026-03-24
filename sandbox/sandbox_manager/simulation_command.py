"""
Simulation command channel: start, restart, stop.

The sandbox manager waits for a start/restart command before running the injector.
Stop is observed by the injector and makes it exit. The GUI (or any client in the
same container) calls send_command("start"|"restart"|"stop").
"""

import os
from typing import Any

SANDBOX_SIMULATION_COMMAND_KEY = "sandbox:simulation_command"
SANDBOX_SELECTED_SCENARIO_KEY = "sandbox:selected_scenario"
SANDBOX_DEFAULT_HOME_POSITION_KEY = "default_home_position"
COMMAND_START = "start"
COMMAND_RESTART = "restart"
COMMAND_STOP = "stop"
COMMAND_RESET = "reset"
VALID_COMMANDS = (COMMAND_START, COMMAND_RESTART, COMMAND_STOP, COMMAND_RESET)

SANDBOX_ORBIT_CHANGE_KEY = "sandbox:orbit_change"


def _redis_client(host: str | None = None, port: int | None = None):
    import redis

    h = host or os.getenv("REDIS_HOST", "localhost")
    p = int(port or os.getenv("REDIS_PORT", "6379"))
    return redis.StrictRedis(host=h, port=p, db=0)


def get_command(redis_client: Any) -> str | None:
    """
    Read current simulation command from Redis.
    redis_client: RedisClient (with .client) or strict Redis client.
    """
    try:
        c = redis_client.client if hasattr(redis_client, "client") else redis_client
        raw = c.get(SANDBOX_SIMULATION_COMMAND_KEY)
        if raw is None:
            return None
        s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        return s if s in VALID_COMMANDS else None
    except Exception:
        return None


def send_command(
    cmd: str,
    redis_client: Any = None,
    host: str | None = None,
    port: int | None = None,
) -> None:
    """
    Write a simulation command to Redis. For use by the GUI or any client.
    cmd: "start" | "restart" | "stop"
    """
    if cmd not in VALID_COMMANDS:
        return
    try:
        if redis_client is not None:
            c = redis_client.client if hasattr(redis_client, "client") else redis_client
        else:
            c = _redis_client(host=host, port=port)
        c.set(SANDBOX_SIMULATION_COMMAND_KEY, cmd)
    except Exception:
        pass
