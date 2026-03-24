"""System state manager for maintaining infrastructure Redis keys."""

import json
import logging
import threading
from typing import Any, Dict, List, Optional

from redis_client import RedisClient

logger = logging.getLogger(__name__)

SANDBOX_AGENTS_OFFLINE_KEY = "sandbox:agents_offline"


class SystemStateManager:
    """
    Manages system-level Redis keys that need to be maintained continuously.

    This includes:
    - active_nodes: List of active agent IDs
    - active_agents: List of active agent IDs (alias)
    - discoverable_agents: List of discoverable agent IDs
    - swarm_data hash: Swarm metadata

    This is separate from data handlers because these are infrastructure keys
    that need to be maintained regardless of plan execution or data updates.
    """

    def __init__(
        self,
        redis_client: RedisClient,
        initial_state: Dict[str, Any],
        update_interval: float = 1.0,
    ):
        """
        Initialize the system state manager.

        Args:
            redis_client: RedisClient instance
            initial_state: Initial state from initial_state.json
            update_interval: How often to refresh keys (seconds)
        """
        self.redis = redis_client
        self.update_interval = update_interval
        self._running = False
        self._update_timer: Optional[threading.Timer] = None

        self._agents: List[str] = list(initial_state.get("agents", {}).keys())
        self._hashes: Dict[str, Dict[str, Any]] = initial_state.get("hashes", {})

        if not self._agents:
            logger.warning(
                "No agents found in initial_state! active_nodes/active_agents will be empty."
            )
        else:
            logger.info(
                f"SystemStateManager initialized with {len(self._agents)} agents: {self._agents}"
            )

    def start(self) -> None:
        """Start the system state manager."""
        if self._running:
            logger.warning("SystemStateManager already running")
            return

        self._running = True
        logger.info("Starting SystemStateManager")
        self._update_system_state()

    def stop(self) -> None:
        """Stop the system state manager."""
        self._running = False
        if self._update_timer:
            self._update_timer.cancel()
            self._update_timer = None
        logger.info("SystemStateManager stopped")

    def _get_agents_offline(self) -> List[str]:
        try:
            raw = self.redis.client.get(SANDBOX_AGENTS_OFFLINE_KEY)
            if raw:
                s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
                out = json.loads(s)
                return out if isinstance(out, list) else []
        except Exception:
            pass
        return []

    def _update_system_state(self) -> None:
        """Update system-level Redis keys."""
        if not self._running:
            return

        try:
            if self._agents:
                offline = set(self._get_agents_offline())
                effective = [a for a in self._agents if a not in offline]
                self.redis.set_key("active_nodes", effective)
                self.redis.set_key("active_agents", effective)
            else:
                logger.warning(
                    "No agents in list, skipping active_nodes/active_agents update"
                )

            self.redis.set_key("discoverable_agents", [])

            for hash_name, hash_data in self._hashes.items():
                for field, value in hash_data.items():
                    self.redis.set_hash_field(hash_name, field, value)

        except Exception as e:
            logger.error(f"Error updating system state: {e}", exc_info=True)

        if self._running:
            self._update_timer = threading.Timer(
                self.update_interval, self._update_system_state
            )
            self._update_timer.start()

    def update_agents(self, agents: List[str]) -> None:
        """
        Update the list of active agents.

        Args:
            agents: New list of agent IDs
        """
        self._agents = agents
        logger.debug(f"Updated agents list: {self._agents}")
