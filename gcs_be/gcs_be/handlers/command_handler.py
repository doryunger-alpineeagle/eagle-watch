import json
import logging
from typing import Any, Dict, List

from message_queue import tasks
from gcs_types import MessageType, CommandType
from gcs_be.utils.marker_processor import transform_markers_to_internal

SCANNING_MARKER_KEY = "scanning_marker"


class CommandHandlerMixin:
    """Mixin class for command handling operations."""

    def handle_command_response_message(self, message: Dict[str, Any]) -> None:
        """Handle command response messages."""
        if self.api_client:
            data = message.get("content")
            message_type = message.get("type")
            if data:
                json_data = json.loads(data)
                json_data["type"] = message_type
                self.api_client.send_latest_command_response(json_data)

    def get_active_agents(self) -> Dict[str, Any]:
        """Get the list of active agents."""
        active_agents = self.redis_client.get(MessageType.ACTIVE_AGENTS)
        if active_agents and isinstance(active_agents, bytes):
            active_agents = json.loads(active_agents)
            active_agents_output = {"data": active_agents}
            active_agents_output["type"] = MessageType.ACTIVE_AGENTS
            return active_agents_output
        return {"data": []}

    def execute_agent_command(self, agent_id, command_type: str, payload: Any) -> None:
        """Execute an agent command."""
        if agent_id and command_type:
            command_message = {
                "id": self.messages_id,
                "type": MessageType.AGENT_COMMAND,
                "content": {"command_type": command_type, "payload": payload},
            }
            tasks.dispatch("BE", agent_id, command_message)
            self.messages_id += 1

    def execute_swarm_command(self, swarm_id, command_type: str, payload: Any) -> None:
        """Execute a swarm command."""
        if swarm_id and command_type:
            if command_type == CommandType.CREATE_SWARM:
                payload["swarm_name"] = swarm_id
                swarm_id = "node_manager"
            command_message = {
                "id": self.messages_id,
                "type": MessageType.SWARM_COMMAND,
                "content": {"command_type": command_type, "payload": payload},
            }
            tasks.dispatch("BE", swarm_id, command_message)
            self.messages_id += 1

    def send_message_to_redis_client(
        self, message_type: MessageType, data: Dict[str, Any], receiver_id: str
    ) -> None:
        """Send a message to a Redis client."""
        message = {"type": message_type, "content": data, "receiver_id": receiver_id}
        if message_type == MessageType.UPDATE_DATA:
            key = data.get("key")
            if key and "data" in data:
                data_to_store = data.get("data")
                if key == "map_markers" and isinstance(data_to_store, list):
                    data_to_store = transform_markers_to_internal(data_to_store)
                    self._refresh_scanning_marker_position(data_to_store)
                self.redis_client.set(key, json.dumps(data_to_store))
                return
        if message_type in (
            MessageType.TARGET_ACTION_ENABLED,
            MessageType.TARGET_ACTION_DISABLED,
        ):
            self._handle_target_action_directly(data, message_type)
            return
        if receiver_id is not None:
            tasks.dispatch("BE", receiver_id, message)

    def _handle_target_action_directly(
        self, data: Dict[str, Any], message_type: MessageType
    ) -> None:
        """
        Write target action state directly to Redis, bypassing the agent queue.
        This eliminates the delay caused by ROS2 executor scheduling on the agent side.
        """
        import time

        agent_id = data.get("agent_id", "external")
        target_id = data.get("target_id")
        source = data.get("source", "external")
        action_type = data.get("action_type", "default")
        is_enabled = message_type == MessageType.TARGET_ACTION_ENABLED

        if not target_id:
            return

        t0 = time.time()

        if source == "sentinel":
            if action_type == "follow":
                redis_key = f"{agent_id}_following_targets"
                raw = self.redis_client.get(redis_key)
                targets = json.loads(raw) if raw else []
                if is_enabled:
                    targets = [target_id]
                else:
                    if target_id in targets:
                        targets.remove(target_id)
                self.redis_client.set(redis_key, json.dumps(targets))
            else:
                redis_key = f"{agent_id}_confirmed_targets"
                raw = self.redis_client.get(redis_key)
                targets = json.loads(raw) if raw else []
                if is_enabled:
                    if target_id not in targets:
                        targets.append(target_id)
                else:
                    if target_id in targets:
                        targets.remove(target_id)
                self.redis_client.set(redis_key, json.dumps(targets))
        else:
            redis_key = f"{agent_id}_approaching_targets"
            raw = self.redis_client.get(redis_key)
            targets = json.loads(raw) if raw else []
            if is_enabled:
                if target_id not in targets:
                    targets.append(target_id)
            else:
                if target_id in targets:
                    targets.remove(target_id)
            self.redis_client.set(redis_key, json.dumps(targets))

        elapsed = time.time() - t0
        logging.info(
            f"[TARGET_ACTION_TIMING] action={action_type}, agent={agent_id}, "
            f"target={target_id}, enabled={is_enabled}, source={source}, "
            f"redis_write_ms={elapsed*1000:.1f}"
        )

    def _refresh_scanning_marker_position(
        self, internal_markers: List[Dict[str, Any]]
    ) -> None:
        """
        When map_markers is updated, refresh scanning_marker with the latest
        position so the sandbox dynamic FOV follows the marker placement.
        """
        if not internal_markers:
            return
        try:
            raw = self.redis_client.get(SCANNING_MARKER_KEY)
            if not raw:
                return
            if isinstance(raw, bytes):
                raw = raw.decode("utf-8")
            scanning = json.loads(raw)
            if not isinstance(scanning, dict) or not scanning.get("active"):
                return
            marker_id = scanning.get("marker_id")
            if not marker_id:
                return
            for m in internal_markers:
                if m.get("id") == marker_id:
                    lat = m.get("lat")
                    lon = m.get("lon")
                    alt = m.get("altitude", m.get("alt", 0))
                    if lat is not None and lon is not None:
                        scanning["lat"] = lat
                        scanning["lon"] = lon
                        scanning["alt"] = alt
                        self.redis_client.set(SCANNING_MARKER_KEY, json.dumps(scanning))
                    break
        except (json.JSONDecodeError, TypeError):
            pass

    def handle_manage_data_message(self, message: Dict[str, Any]) -> None:
        """Handle MANAGE_DATA messages for CRUD operations on database entries."""
        try:
            payload = message.get("content", {})
            action = payload.get("action")
            criteria = payload.get("criteria", [])
            value = payload.get("value")

            if not action or not criteria:
                logging.error(
                    "MANAGE_DATA: Missing required fields 'action' or 'criteria'"
                )
                return

            if action not in ["REMOVE", "UPDATE"]:
                logging.error(
                    f"MANAGE_DATA: Invalid action '{action}'. Must be 'REMOVE' or 'UPDATE'"
                )
                return

            if action == "UPDATE" and value is None:
                logging.error("MANAGE_DATA: UPDATE action requires 'value' field")
                return

            all_keys = self.redis_client.keys("*")
            matching_keys = []

            for key in all_keys:
                key_str = key.decode("utf-8") if isinstance(key, bytes) else str(key)
                key_lower = key_str.lower()

                all_keywords_present = all(
                    keyword.lower() in key_lower for keyword in criteria
                )

                if all_keywords_present:
                    matching_keys.append(key_str)

            if not matching_keys:
                return

            if action == "REMOVE":
                for key in matching_keys:
                    try:
                        value_before_removal = self.redis_client.get(key)
                        if value_before_removal:
                            value_str = (
                                value_before_removal.decode("utf-8")
                                if isinstance(value_before_removal, bytes)
                                else str(value_before_removal)
                            )

                    except Exception as e:
                        logging.warning(
                            f"MANAGE_DATA: Could not read value for key '{key}': {e}"
                        )

                    deleted_count = self.redis_client.delete(key)

            elif action == "UPDATE":
                for key in matching_keys:
                    if isinstance(value, (dict, list)):
                        self.redis_client.set(key, json.dumps(value))
                    else:
                        self.redis_client.set(key, str(value))

        except Exception as e:
            logging.error(f"MANAGE_DATA: Error processing message: {e}")
            logging.error(f"MANAGE_DATA: Message payload: {message.get('payload', {})}")
