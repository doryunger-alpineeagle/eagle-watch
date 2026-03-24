import logging
from typing import Any, Dict

from message_queue import tasks
from gcs_types import MessageType


class EaglePilotHandlerMixin:
    """Mixin class for Eagle Pilot operations."""

    def handle_eagle_pilot_status(self, message: Dict[str, Any]) -> None:
        """Handle eagle pilot status messages."""
        if self.api_client:
            message_type = message.get("type")
            content = message.get("content")
            if content:
                status_data = {
                    "type": message_type,
                    "data": {
                        "active": content.get("active"),
                        "result": "Eagle Pilot status update",
                    },
                }
                self.api_client.send_websocket_message(status_data)

    def execute_eagle_pilot_command(
        self, command_type: str, payload: Any = None
    ) -> None:
        """Execute an Eagle Pilot command (start/stop)."""
        if command_type:
            command_message = {
                "id": self.messages_id,
                "type": MessageType.EAGLE_PILOT_COMMAND.value,
                "content": {"command_type": command_type, "payload": payload or {}},
            }
            tasks.dispatch("BE", "node_manager", command_message)
            self.messages_id += 1

    def handle_eagle_pilot_status_request(self, payload: Any = None) -> None:
        """Handle Eagle Pilot status request by sending current status to frontend."""
        try:
            if payload and payload.get("request"):
                status_data = self.api_client.get_eagle_pilot_status()
                if status_data:
                    self.api_client.send_websocket_message(status_data)
        except Exception as e:
            logging.error(f"Error handling Eagle Pilot status request: {e}")
