import hashlib
import json
import logging
import threading
from typing import Any, Dict, List, Optional

STATIC_SWARM_KEYS = [
    "active_nodes",
    "discoverable_agents",
    "silvus_nodes_data",
    "current_swarm_orbit",
]


class StatusPushHandlerMixin:
    """Mixin class for periodic status data push (active_agents + swarm_status)."""

    def start_status_push_timer(self, swarm_id: str) -> None:
        """
        Start the status push timer loop.

        Immediately sends the current active_agents and swarm_status snapshots,
        populates the per-key hash map, then starts a 1s recurring timer that
        pushes data only when changes are detected.
        """
        self.push_swarm_id = swarm_id
        self._last_active_agents = None
        self._swarm_key_hashes = {}
        self._cached_swarm_agents = []

        self._populate_swarm_key_hashes()

        if self.api_client:
            self.api_client.send_active_agents()
            self.api_client.send_swarm_status(swarm_id)

        self._schedule_status_push()

    def stop_status_push_timer(self) -> None:
        """Cancel the status push timer and reset cached state."""
        if self.status_push_timer is not None:
            self.status_push_timer.cancel()
            self.status_push_timer = None
        self._last_active_agents = None
        self._swarm_key_hashes = {}
        self._cached_swarm_agents = []

    def _schedule_status_push(self) -> None:
        """Schedule the next status push tick."""
        self.status_push_timer = threading.Timer(1.0, self._push_status_data)
        self.status_push_timer.daemon = True
        self.status_push_timer.start()

    def _build_swarm_key_list(self) -> List[str]:
        """Build the list of Redis keys to track for change detection."""
        agent_keys = [f"{agent}_agent_status" for agent in self._cached_swarm_agents]
        return STATIC_SWARM_KEYS + agent_keys

    def _populate_swarm_key_hashes(self) -> None:
        """
        Read all swarm-related Redis keys and store their hashes.
        Also updates the cached agents list from swarm_data.
        """
        try:
            swarm_data_raw = self.redis_client.hget("swarm_data", self.push_swarm_id)
            self._swarm_key_hashes["swarm_data"] = self._hash_value(swarm_data_raw)

            if swarm_data_raw:
                try:
                    parsed = json.loads(swarm_data_raw)
                    self._cached_swarm_agents = parsed.get("agents", [])
                except (json.JSONDecodeError, TypeError):
                    self._cached_swarm_agents = []

            mget_keys = self._build_swarm_key_list()
            if mget_keys:
                values = self.redis_client.mget(mget_keys)
                for key, value in zip(mget_keys, values):
                    self._swarm_key_hashes[key] = self._hash_value(value)
        except Exception as e:
            logging.error(f"Error populating swarm key hashes: {e}")

    def _check_swarm_data_changed(self) -> bool:
        """
        Check if any swarm-related Redis key has changed since the last check.

        Uses a Redis pipeline for a single round-trip. Returns True if any key
        changed, and updates the stored hashes and cached agents list.
        """
        try:
            pipe = self.redis_client.pipeline()
            pipe.hget("swarm_data", self.push_swarm_id)

            mget_keys = self._build_swarm_key_list()
            if mget_keys:
                pipe.mget(mget_keys)

            results = pipe.execute()

            swarm_data_raw = results[0]
            mget_values = results[1] if mget_keys else []

            new_hashes = {}
            new_hashes["swarm_data"] = self._hash_value(swarm_data_raw)

            for key, value in zip(mget_keys, mget_values):
                new_hashes[key] = self._hash_value(value)

            changed = new_hashes != self._swarm_key_hashes

            if changed:
                self._swarm_key_hashes = new_hashes

                if swarm_data_raw:
                    try:
                        parsed = json.loads(swarm_data_raw)
                        self._cached_swarm_agents = parsed.get("agents", [])
                    except (json.JSONDecodeError, TypeError):
                        pass

            return changed
        except Exception as e:
            logging.error(f"Error checking swarm data changes: {e}")
            return True

    @staticmethod
    def _hash_value(raw_value: Optional[bytes]) -> str:
        """Compute an MD5 hex digest of raw Redis bytes."""
        return hashlib.md5(raw_value or b"").hexdigest()

    def _push_status_data(self) -> None:
        """
        Push swarm_status (only when changed) and active_agents (only when
        changed) to the frontend via the API client.
        """
        try:
            if self.api_client:
                if self._check_swarm_data_changed():
                    self.api_client.send_swarm_status(self.push_swarm_id)

                new_agents = self.api_client.send_active_agents_if_changed(
                    self._last_active_agents
                )
                if new_agents is not None:
                    self._last_active_agents = new_agents
        except Exception as e:
            logging.error(f"Error pushing status data: {e}")
        finally:
            if self._data_push_active:
                self._schedule_status_push()
            else:
                self.status_push_timer = None
