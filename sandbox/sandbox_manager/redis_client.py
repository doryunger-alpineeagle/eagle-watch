"""Redis client wrapper for the sandbox manager."""

import json
import logging
import time
from typing import Any, Dict, List, Optional

import redis

logger = logging.getLogger(__name__)


class RedisClient:
    """Wrapper for Redis operations in the sandbox manager."""

    def __init__(
        self,
        host: str = "localhost",
        port: int = 6379,
        max_retries: int = 30,
        retry_delay: float = 1.0,
    ):
        self.host = host
        self.port = port
        self.max_retries = max_retries
        self.retry_delay = retry_delay
        self._client: Optional[redis.StrictRedis] = None

    def connect(self) -> None:
        """Connect to Redis with retry logic."""
        for attempt in range(self.max_retries):
            try:
                self._client = redis.StrictRedis(
                    host=self.host,
                    port=self.port,
                    db=0,
                    decode_responses=False,
                )
                self._client.ping()
                logger.info(f"Connected to Redis at {self.host}:{self.port}")
                return
            except redis.ConnectionError as e:
                logger.warning(
                    f"Redis connection attempt {attempt + 1}/{self.max_retries} failed: {e}"
                )
                if attempt < self.max_retries - 1:
                    time.sleep(self.retry_delay)
                else:
                    raise RuntimeError(
                        f"Failed to connect to Redis after {self.max_retries} attempts"
                    )

    @property
    def client(self) -> redis.StrictRedis:
        """Get the Redis client, connecting if necessary."""
        if self._client is None:
            self.connect()
        return self._client

    def flush(self) -> None:
        """Flush the Redis database."""
        self.client.flushdb()
        logger.info("Flushed Redis database")

    def set_key(self, key: str, value: Any) -> None:
        """Set a simple key with JSON-serialized value."""
        self.client.set(key, json.dumps(value))
        logger.debug(f"Set key: {key}")

    def set_hash_field(self, hash_name: str, field: str, value: Any) -> None:
        """Set a field in a Redis hash with JSON-serialized value."""
        self.client.hset(hash_name, field, json.dumps(value))
        logger.debug(f"Set hash field: {hash_name}.{field}")

    def get_key(self, key: str) -> Optional[Any]:
        """Get a key and deserialize from JSON."""
        data = self.client.get(key)
        if data:
            if isinstance(data, bytes):
                data = data.decode("utf-8")
            return json.loads(data)
        return None

    def delete_key(self, key: str) -> None:
        """Delete a key from Redis."""
        self.client.delete(key)
        logger.debug(f"Deleted key: {key}")

    def update_nested_key(self, key: str, path: str, value: Any) -> None:
        """
        Update a nested field within an existing JSON key.

        Args:
            key: The Redis key
            path: Dot-separated path to the field (e.g., "state.armed")
            value: The new value to set
        """
        current = self.get_key(key)
        if current is None:
            current = {}

        parts = path.split(".")
        target = current
        for part in parts[:-1]:
            if part not in target:
                target[part] = {}
            target = target[part]
        target[parts[-1]] = value

        self.set_key(key, current)
        logger.debug(f"Updated nested key: {key}.{path}")

    def inject_initial_state(self, state: Dict[str, Any]) -> None:
        """
        Inject the initial state into Redis.

        Sets Redis keys in the format expected by gcs_be:
        - active_nodes: list of agent IDs
        - swarm_data hash: swarm metadata
        - {agent_id}_agent_status: full agent status
        - {agent_id}_global_position: position data
        - {agent_id}_imu_data: IMU data
        - silvus_nodes_data: Silvus network data

        Args:
            state: Dictionary with keys, hashes, agents, and silvus data
        """
        for key, value in state.get("keys", {}).items():
            self.set_key(key, value)
            logger.info(f"Injected key: {key}")

        for hash_name, hash_data in state.get("hashes", {}).items():
            for field, value in hash_data.items():
                self.set_hash_field(hash_name, field, value)
            logger.info(f"Injected hash: {hash_name} ({len(hash_data)} fields)")

        for agent_id, agent_data in state.get("agents", {}).items():
            for data_type, data in agent_data.items():
                key = f"{agent_id}_{data_type}"
                self.set_key(key, data)
            logger.info(f"Injected agent data: {agent_id} ({len(agent_data)} keys)")

        silvus_nodes = state.get("silvus", {})
        if silvus_nodes:
            self.set_silvus_data(silvus_nodes)
            logger.info(f"Injected silvus data: {len(silvus_nodes)} nodes")

    def apply_updates(self, updates: Dict[str, Any]) -> None:
        """
        Apply a set of updates to Redis.

        Supports both full key updates and nested path updates.
        Keys containing a dot (e.g., "uav1_agent_status.status") are treated
        as nested updates.

        Args:
            updates: Dictionary of key -> value updates
        """
        for key, value in updates.items():
            if "." in key and "_" in key.split(".")[0]:
                base_key, path = key.split(".", 1)
                self.update_nested_key(base_key, path, value)
            else:
                self.set_key(key, value)

    def update_agent_state(
        self, agents: List[str], agents_data: Dict[str, Dict[str, Any]]
    ) -> None:
        """
        Update Redis keys with current agent state.

        This sets the keys that gcs_be polls for high-rate data:
        - active_nodes: used by swarm_handler for swarm_status
        - active_agents: used by command_handler for active_agents request
        - {agent_id}_global_position
        - {agent_id}_imu_data
        - {agent_id}_agent_status

        Args:
            agents: List of active agent IDs
            agents_data: Dictionary of agent data keyed by agent ID
        """
        self.set_key("active_nodes", agents)
        self.set_key("active_agents", agents)

        for agent_id, data in agents_data.items():
            for data_type, content in data.items():
                key = f"{agent_id}_{data_type}"
                self.set_key(key, content)

    def set_silvus_data(self, nodes: Dict[str, Any], ttl: int = 10) -> None:
        """
        Set Silvus network data in Redis.

        Stores data in the format expected by gcs_be:
        {
            "status": "active",
            "timestamp": current_time,
            "nodes": {
                "node_id": {
                    "node_label": "...",
                    "tof": ...,
                    "age": ...,
                    "distance": ...,
                    "signal_strength": {
                        "channel_1": ...,
                        "channel_2": ...
                    },
                    "total_air_time": ...,
                    "timestamp": ...
                }
            }
        }

        Args:
            nodes: Dictionary of node data keyed by node_id
            ttl: Time to live in seconds (default: 10, matching silvus_manager)
        """
        current_time = time.time()

        if nodes:
            data_payload = {
                "status": "active",
                "timestamp": current_time,
                "nodes": nodes,
            }
        else:
            data_payload = {
                "status": "no_silvus_data",
                "timestamp": current_time,
                "nodes": {},
            }

        data_str = json.dumps(data_payload)
        redis_key = "silvus_nodes_data"

        self.client.setex(redis_key, ttl, data_str)
        node_count = len(nodes) if nodes else 0
        logger.debug(f"Set silvus_nodes_data with {node_count} nodes (TTL: {ttl}s)")
