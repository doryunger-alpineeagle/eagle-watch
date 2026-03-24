"""Agent status data handler."""

import logging
from typing import Any, Dict, Optional

from .base_handler import BaseDataHandler

logger = logging.getLogger(__name__)

INJECTION_CATEGORY_CONNECTION = "connection"


class AgentStatusHandler(BaseDataHandler):
    """
    Handler for agent status data.

    Updates agent status fields like state (armed/mode), mission waypoints,
    and other status information. When profile_manager and redis_client are set,
    uses the active injection profile for connection (e.g. connection_online,
    connection_offline) to overlay fields such as isOnline; position is unchanged.
    """

    def __init__(
        self,
        initial_data: Optional[Dict[str, Any]] = None,
        profile_manager: Any = None,
        redis_client: Any = None,
    ):
        """
        Initialize agent status handler.

        Args:
            initial_data: Initial agent_status data from initial_state.json
            profile_manager: Optional; used to resolve preset from Redis profile
            redis_client: Optional; used with profile_manager to read active profile
        """
        super().__init__(initial_data)
        self._profile_manager = profile_manager
        self._redis_client = redis_client
        self._initial_status: Dict[str, Any] = {}

        if initial_data:
            self._initial_status = initial_data.copy()

    @property
    def data_type(self) -> str:
        """Return 'agent_status' for agent status data."""
        return "agent_status"

    @property
    def update_rate_hz(self) -> float:
        """Update agent status every 2 seconds (0.5 Hz)."""
        return 0.5

    @property
    def data_structure(self) -> Dict[str, Any]:
        """Return the expected agent status data structure."""
        return {
            "global_position": {
                "latitude": 48.306000,
                "longitude": 11.907000,
                "altitude": 0.0,
                "hgl": 100.0,
            },
            "local_position": {
                "x": 0.0,
                "y": 0.0,
                "z": 100.0,
            },
            "home_position": {
                "latitude": 48.306000,
                "longitude": 11.907000,
                "altitude": 0.0,
            },
            "state": {
                "armed": True,
                "mode": "AUTO.LOITER",
            },
            "gps_health": {
                "fix_type": 3,
                "satellites_visible": 14,
                "eph_cm": 80,
                "h_acc_mm": 400,
            },
            "soc": {
                "percentage": 0.85,
            },
            "status": "loiter",
            "mission_waypoints": [],
            "current_waypoint_index": 0,
        }

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        """
        Generate agent status update. When injection profile sets a connection
        keyword (e.g. connection_offline), overlays preset fields (e.g. isOnline)
        on top of current/initial status; position and other fields are preserved.
        """
        if current_state and "agent_status" in current_state:
            updated_status = current_state["agent_status"].copy()
        else:
            updated_status = self._initial_status.copy()

        if self._profile_manager and self._redis_client:
            keywords = self._profile_manager.get_active_keywords(
                self._redis_client, agent_id=agent_id
            )
            keyword = keywords.get(INJECTION_CATEGORY_CONNECTION)
            if keyword:
                preset = self._profile_manager.get_preset_values(
                    INJECTION_CATEGORY_CONNECTION, keyword
                )
                if preset and isinstance(preset, dict):
                    for k, v in preset.items():
                        updated_status[k] = v

        return updated_status

    def initialize(self, agent_id: str, initial_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Initialize agent status from initial_state.json.

        Args:
            agent_id: The agent ID
            initial_data: Initial agent_status data

        Returns:
            Initialized agent_status data
        """
        return initial_data.copy() if initial_data else {}
