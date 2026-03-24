import json
import logging
import os
import threading
from typing import Any, Callable, Dict

import redis
from tenacity import retry, stop_after_attempt, wait_fixed, retry_if_exception_type
from time import sleep

from message_queue import tasks
from gcs_types import MessageType
from gcs_be.utils.position_history_manager import PositionHistoryManager
from gcs_be.utils.fov_processor import create_fov_processor
from gcs_be.utils.marker_processor import transform_internals_to_frontend
from gcs_be.utils.agent_data_processor import process_detections_for_agent
from gcs_be.handlers import (
    HighRateHandlerMixin,
    SwarmHandlerMixin,
    EaglePilotHandlerMixin,
    CommandHandlerMixin,
    StatusPushHandlerMixin,
)

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)


class MessagesManager(
    HighRateHandlerMixin,
    SwarmHandlerMixin,
    EaglePilotHandlerMixin,
    CommandHandlerMixin,
    StatusPushHandlerMixin,
):
    def __init__(self):
        """Initialize the MessagesManager."""
        sleep(5)
        self.redis_client = self.connect_to_redis()

        self.position_history_manager = PositionHistoryManager(self.redis_client)
        self.fov_processor_configs = {}

        self.flush_redis_database()
        self.api_client: Any = None
        self.clean_all_channels()
        self.pubsub = self.redis_client.pubsub()
        self.pubsub.subscribe("BE", "sandbox:restart")
        self.messages_id = 1
        self.message_handlers: Dict[str, Callable[[Dict[str, Any]], None]] = {
            MessageType.COMMAND_RESPONSE: self.handle_command_response_message,
            MessageType.AGENTS_HIGH_RATE_DATA: self.handle_high_rate_data,
            MessageType.EAGLE_PILOT_STATUS: self.handle_eagle_pilot_status,
            MessageType.MANAGE_DATA: self.handle_manage_data_message,
        }

        self.websocket_manager = None
        self.high_rate_timer = None
        self.check_active_agents_timer = None
        self.status_push_timer = None
        self.push_swarm_id = None
        self._data_push_active = False
        self._last_active_agents = None
        self._swarm_key_hashes = {}
        self._cached_swarm_agents = []
        self.high_rate_fields = [
            "global_position",
            "imu_data",
            "gps_speed",
            "detections",
            "confirmed_targets",
            "following_targets",
            "beams_endpoints",
        ]
        self.external_high_rate_fields = [
            "detections",
            "approaching_targets",
            "following_targets",
        ]
        self.use_visnav = os.getenv("USE_VISNAV", "false").lower() == "true"
        if self.use_visnav:
            self.high_rate_fields.append("visnav_position")
        if os.getenv("IS_TEST_MODE", "false") == "true":
            self.high_rate_fields.extend(["global_position_ref"])

    @retry(
        stop=stop_after_attempt(10),
        wait=wait_fixed(5),
        retry=retry_if_exception_type(redis.BusyLoadingError),
    )
    def connect_to_redis(self) -> redis.StrictRedis:
        """Connect to the Redis server."""
        redis_host = os.getenv("REDIS_HOST", "localhost")
        redis_port = int(os.getenv("REDIS_PORT", 6379))
        return redis.StrictRedis(host=redis_host, port=redis_port, db=0)

    def clean_all_channels(self):
        """Clean all Redis channels."""
        active_channels = self.redis_client.pubsub_channels()
        if isinstance(active_channels, list):
            for channel in active_channels:
                self.redis_client.delete(channel.decode("utf-8"))

    def flush_redis_database(self) -> None:
        """Flush the Redis database."""
        self.redis_client.flushdb()
        self.position_history_manager.clear_all_paths()

    def listen_for_queue_messages(self) -> None:
        """Listen for messages from the queue."""
        while True:
            for message in self.pubsub.listen():
                if message:
                    channel = message.get("channel")
                    msg_type = message.get("type")
                    if msg_type in (b"message", "message") and channel in (
                        b"sandbox:restart",
                        "sandbox:restart",
                    ):
                        self.position_history_manager.clear_all_paths()
                        continue
                    message_data = message["data"]
                    if isinstance(message_data, (bytes, bytearray, str)):
                        pulled_message = tasks.pull("BE")
                        if pulled_message:
                            self.handle_message(pulled_message)

    def handle_message(self, message: Dict[str, Any]) -> None:
        """Handle the pulled message based on its type."""
        message_type = message.get("type", None)
        handler = self.message_handlers.get(message_type)
        if handler:
            handler(message)
        else:
            logging.warning(f"Unhandled message type: {message_type}")

    def get_fov_processor_config(self, agent_id: str) -> Dict[str, Any]:
        """Get or create FOV processor configuration for a specific agent."""
        if agent_id not in self.fov_processor_configs:
            self.fov_processor_configs[agent_id] = create_fov_processor(
                agent_id, self.redis_client
            )
        return self.fov_processor_configs[agent_id]

    def get_map_markers_from_redis(self) -> dict:
        """Retrieve map markers from Redis and return them in frontend format."""
        try:
            markers_data = self.redis_client.get("map_markers")
            if markers_data:
                internal_markers = json.loads(markers_data)
                frontend_markers = transform_internals_to_frontend(internal_markers)
                return {"type": "map_markers_data", "data": frontend_markers}
            else:
                return {"type": "map_markers_data", "data": []}
        except (json.JSONDecodeError, Exception) as e:
            logging.error(f"Error retrieving map markers from Redis: {e}")
            return {"type": "map_markers_data", "data": []}

    def get_all_agent_paths(self) -> dict:
        """
        Retrieve stored agent paths from Redis for all active agents.
        Used for hydration when a frontend connects.
        """
        active_nodes = self.redis_client.get("active_nodes")
        if active_nodes:
            active_nodes = json.loads(active_nodes)
        else:
            active_nodes = []
        paths = {}
        for agent_id in active_nodes:
            path_data = self.redis_client.get(f"{agent_id}_agent_path")
            if path_data:
                paths[agent_id] = json.loads(path_data)
        return paths

    def get_all_detection_paths(self) -> dict:
        active_nodes = self.redis_client.get("active_nodes")
        if active_nodes:
            active_nodes = json.loads(active_nodes)
        else:
            active_nodes = []

        detections_by_agent = {}
        for agent_id in active_nodes:
            processed_detections = process_detections_for_agent(
                self.redis_client, agent_id
            )
            if processed_detections:
                detections_by_agent[agent_id] = processed_detections

        external_detections = process_detections_for_agent(
            self.redis_client, "external"
        )
        if external_detections:
            detections_by_agent["external"] = external_detections

        return detections_by_agent

    def start_all_push_timers(self, swarm_id: str) -> None:
        """
        Activate all push timers (status + high-rate).
        Called when frontend sends app_ready.
        """
        self._data_push_active = True
        self.start_status_push_timer(swarm_id)
        self.check_and_start_high_rate_timer()

    def stop_all_push_timers(self) -> None:
        """
        Deactivate all push timers.
        Called when the last client disconnects.
        """
        self._data_push_active = False
        self.stop_status_push_timer()
        self.stop_high_rate_timer()
