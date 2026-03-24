import asyncio
import logging
import json
import threading
from typing import Any, Dict, List, Optional

from gcs_be.messages_manager import MessagesManager
from gcs_types import MessageType

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)


def decode_bytes(obj):
    if isinstance(obj, bytes):
        return obj.decode("utf-8")
    elif isinstance(obj, dict):
        return {decode_bytes(k): decode_bytes(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [decode_bytes(i) for i in obj]
    return obj


async def add_message_to_queue(message_queue: asyncio.Queue, message: str) -> None:
    """
    Add a message to the queue to be sent to the WebSocket client.
    Only adds messages if there are connected clients to prevent accumulation.
    """
    from gcs_be.server import has_connected_clients

    if has_connected_clients():
        await message_queue.put(message)


class MessagesAPI:
    def __init__(self, manager: MessagesManager, message_queue: asyncio.Queue):
        """
        Initialize the MessagesAPI with a MessagesManager instance.
        """
        self.manager = manager
        self.manager.api_client = self
        self.message_queue = message_queue
        self._latest_high_rate_data: Optional[str] = None
        self._high_rate_lock = threading.Lock()

    def execute_command(
        self, message_type: str, agent_id: str, command_type: str, payload: Any
    ) -> str:
        """
        Execute a command on the specified agent.
        """

        if message_type == MessageType.AGENT_COMMAND:
            self.manager.execute_agent_command(
                agent_id=agent_id, command_type=command_type, payload=payload
            )
        elif message_type == MessageType.SWARM_COMMAND:
            self.manager.execute_swarm_command(
                swarm_id=agent_id, command_type=command_type, payload=payload
            )
        elif message_type == MessageType.EAGLE_PILOT_COMMAND:
            self.manager.execute_eagle_pilot_command(
                command_type=command_type, payload=payload
            )
        elif message_type == MessageType.EAGLE_PILOT_STATUS:
            self.manager.handle_eagle_pilot_status_request(payload)

        return "Command message has been sent"

    def update_pushed_mission_data(
        self, agent_id: str, missions_data: Dict[str, Any]
    ) -> None:
        """
        Update the mission data for specified swarm.
        """
        self.manager.update_pushed_mission(agent_id, missions_data)

    def get_active_agents(self) -> dict:
        """
        Get the list of active namespaces.
        """
        active_agents = self.manager.get_active_agents()
        decoded_namespaces = decode_bytes(active_agents)
        if isinstance(decoded_namespaces, dict):
            return decoded_namespaces

        return {"agents": []}

    def get_latest_swarm_status(self, agent_id: Optional[str] = None) -> dict:
        """
        Get the latest swarm status.
        """
        latest_swarm_status = self.manager.get_latest_swarm_status(agent_id)
        decoded_data = decode_bytes(latest_swarm_status)
        if isinstance(decoded_data, dict):
            return decoded_data
        return {}

    def send_message(self, message_type: MessageType, data: Dict[str, Any]) -> dict:
        """
        Send a message to Redis client
        """
        payload = data.get("payload")
        agent_id = payload.get("agent_id")
        if agent_id == "external":
            agent_id = "node_manager"
        self.manager.send_message_to_redis_client(message_type, payload, agent_id)
        return {"result": "message sent"}

    def send_latest_command_response(self, data: Dict[str, Any]) -> None:
        """
        Send the latest command response to the WebSocket client.
        """
        message_queue = self.message_queue
        if message_queue:
            command_response = decode_bytes(data)
            if isinstance(command_response, str):
                asyncio.run(add_message_to_queue(message_queue, command_response))

    def send_high_rate_data(self, data: Dict[str, Any]) -> None:
        """
        Prepare and send high-rate data to frontend.
        Pre-serializes and stores in a thread-safe slot (latest-value-wins).
        The send loop reads the latest value, avoiding queue buildup and TCP backpressure.
        """
        try:
            message = {
                "type": MessageType.AGENTS_HIGH_RATE_DATA,
                "data": json.dumps(data),
            }
            pre_serialized = json.dumps(message)
            with self._high_rate_lock:
                self._latest_high_rate_data = pre_serialized
        except Exception as e:
            logging.error(f"Error preparing high-rate data: {e}", exc_info=True)

    def get_and_clear_high_rate_data(self) -> Optional[str]:
        with self._high_rate_lock:
            data = self._latest_high_rate_data
            self._latest_high_rate_data = None
            return data

    def get_all_agent_paths(self) -> dict:
        """
        Retrieve stored agent paths from Redis for all active agents.
        """
        return self.manager.get_all_agent_paths()

    def get_all_detection_paths(self) -> dict:
        """
        Retrieve active detections (including path) for hydration.
        """
        return self.manager.get_all_detection_paths()

    def get_map_markers(self) -> dict:
        """
        Get map markers from Redis.
        """
        return self.manager.get_map_markers_from_redis()

    def get_eagle_pilot_status(self) -> Optional[Dict[str, Any]]:
        """
        Get current Eagle Pilot status from Redis.
        """
        try:
            eagle_pilot_status = self.manager.redis_client.get("eagle_pilot_status")
            if eagle_pilot_status:
                import json

                status_data = json.loads(eagle_pilot_status)
                return {
                    "type": "eaglePilotStatus",
                    "data": {
                        "active": status_data.get("active", False),
                        "result": "Current Eagle Pilot status",
                    },
                }
            else:
                return {
                    "type": "eaglePilotStatus",
                    "data": {"active": False, "result": "Current Eagle Pilot status"},
                }
        except Exception as e:
            logging.error(f"Error getting Eagle Pilot status: {e}")
            return None

    def send_websocket_message(self, data: Dict[str, Any]) -> None:
        """
        Send a message to the WebSocket client via the message queue.
        """
        try:
            if self.message_queue:
                asyncio.run(add_message_to_queue(self.message_queue, data))
            else:
                logging.warning("No message queue available for WebSocket message")
        except Exception as e:
            logging.error(f"Error sending WebSocket message: {e}", exc_info=True)

    def send_swarm_status(self, swarm_id: str) -> None:
        """
        Push the latest swarm status to the frontend via the message queue.
        """
        try:
            if self.message_queue:
                status = self.get_latest_swarm_status(swarm_id)
                if status:
                    asyncio.run(add_message_to_queue(self.message_queue, status))
        except Exception as e:
            logging.error(f"Error sending swarm status: {e}", exc_info=True)

    def send_active_agents(self) -> None:
        """
        Push the current active agents list to the frontend unconditionally.
        Used for the initial snapshot on app_ready.
        """
        try:
            if self.message_queue:
                agents = self.get_active_agents()
                if agents:
                    asyncio.run(add_message_to_queue(self.message_queue, agents))
        except Exception as e:
            logging.error(f"Error sending active agents: {e}", exc_info=True)

    def send_active_agents_if_changed(
        self, last_agents: Optional[List[str]]
    ) -> Optional[List[str]]:
        """
        Push active agents only if the list changed since the last push.

        Returns the new agents list if it was sent, or None if unchanged.
        """
        try:
            agents_data = self.get_active_agents()
            current_agents = agents_data.get("data", [])

            if current_agents != last_agents:
                if self.message_queue:
                    asyncio.run(add_message_to_queue(self.message_queue, agents_data))
                return current_agents

            return None
        except Exception as e:
            logging.error(f"Error in send_active_agents_if_changed: {e}", exc_info=True)
            return None

    def start_all_push(self, swarm_id: str) -> None:
        """Start all push timers via the manager."""
        self.manager.start_all_push_timers(swarm_id)

    def stop_all_push(self) -> None:
        """Stop all push timers via the manager."""
        self.manager.stop_all_push_timers()
