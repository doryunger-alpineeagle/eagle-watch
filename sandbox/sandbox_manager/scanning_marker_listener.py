"""
Listener that intercepts markerActionEnabled/Disabled messages from the frontend
and sets the scanning_marker Redis key for the sandbox to use.
"""

import json
import logging
import threading
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)

SCANNING_MARKER_KEY = "scanning_marker"


class ScanningMarkerListener:
    """
    Listens to the node_manager message queue for marker scanning events.
    When the frontend enables/disables scanning on a marker, this sets/clears
    the scanning_marker Redis key so the sandbox can use it for target bubble mode.
    """

    def __init__(self, redis_client):
        self._redis = redis_client
        self._running = False
        self._thread: Optional[threading.Thread] = None
        self._pubsub = None
        self._last_processed_index = -1

    def start(self) -> None:
        if self._running:
            return

        self._running = True
        self._thread = threading.Thread(target=self._listen_loop, daemon=True)
        self._thread.start()
        logger.info("[ScanningMarkerListener] Started listening for marker actions")

    def stop(self) -> None:
        self._running = False
        if self._pubsub:
            try:
                self._pubsub.unsubscribe()
                self._pubsub.close()
            except Exception:
                pass
        if self._thread:
            self._thread.join(timeout=2.0)
        logger.info("[ScanningMarkerListener] Stopped")

    def _listen_loop(self) -> None:
        try:
            client = self._redis.client
            self._pubsub = client.pubsub()
            self._pubsub.subscribe("node_manager")

            for message in self._pubsub.listen():
                if not self._running:
                    break

                if message.get("type") == "message":
                    self._check_for_scanning_message()

        except Exception as e:
            logger.error(f"[ScanningMarkerListener] Error in listen loop: {e}")

    def _check_for_scanning_message(self) -> None:
        try:
            client = self._redis.client

            list_len = client.llen("node_manager")
            if list_len == 0:
                return

            for i in range(list_len):
                raw = client.lindex("node_manager", i)
                if not raw:
                    continue

                try:
                    if isinstance(raw, bytes):
                        raw = raw.decode("utf-8")
                    msg_data = json.loads(raw)

                    inner_message = msg_data.get("message", {})
                    msg_type = inner_message.get("type", "")
                    content = inner_message.get("content", {})

                    command_type = content.get("command_type", "")
                    if command_type != "scan":
                        continue

                    marker_data = content.get("data", {})

                    if msg_type == "marker_action_enabled":
                        self._set_scanning_marker(marker_data)
                    elif msg_type == "marker_action_disabled":
                        self._clear_scanning_marker()

                except json.JSONDecodeError:
                    continue

        except Exception as e:
            logger.error(f"[ScanningMarkerListener] Error checking messages: {e}")

    def _set_scanning_marker(self, marker_data: Dict[str, Any]) -> None:
        lat = marker_data.get("lat")
        lon = marker_data.get("lon")

        if isinstance(marker_data.get("position"), (list, tuple)):
            pos = marker_data.get("position")
            if len(pos) >= 2:
                lon, lat = pos[0], pos[1]

        alt = marker_data.get("altitude", marker_data.get("alt", 0))

        scanning_data = {
            "active": True,
            "lat": lat,
            "lon": lon,
            "alt": alt,
            "marker_id": marker_data.get("id", ""),
        }

        self._redis.set_key(SCANNING_MARKER_KEY, scanning_data)
        logger.info(
            "[ScanningMarkerListener] Set scanning_marker: lat=%.6f, lon=%.6f, alt=%.1f",
            lat or 0,
            lon or 0,
            alt or 0,
        )

    def _clear_scanning_marker(self) -> None:
        try:
            self._redis.client.delete(SCANNING_MARKER_KEY)
            logger.info("[ScanningMarkerListener] Cleared scanning_marker")
        except Exception as e:
            logger.error(
                f"[ScanningMarkerListener] Error clearing scanning_marker: {e}"
            )
