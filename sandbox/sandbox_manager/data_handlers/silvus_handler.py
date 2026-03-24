"""Silvus network data handler."""

import logging
import random
import time
from typing import Any, Dict, Optional

from .base_handler import BaseDataHandler

logger = logging.getLogger(__name__)

INJECTION_CATEGORY_SILVUS = "silvus"


class SilvusHandler(BaseDataHandler):
    """
    Handler for Silvus network data.

    Updates Silvus node data including signal strength, distance, and timestamps.
    When profile_manager and redis_client are set, uses the active injection
    profile from Redis (e.g. signal_ok, signal_weak) for signal_strength per node;
    otherwise uses initial data and optional variation.
    """

    def __init__(
        self,
        initial_data: Optional[Dict[str, Any]] = None,
        enable_variation: bool = True,
        signal_variation_db: float = 2.0,
        profile_manager: Any = None,
        redis_client: Any = None,
    ):
        """
        Initialize Silvus handler.

        Args:
            initial_data: Initial Silvus nodes data from initial_state.json
            enable_variation: Whether to add small random variations to signal strength
            signal_variation_db: Range of signal strength variation in dB
            profile_manager: Optional; used to resolve preset from Redis profile
            redis_client: Optional; used with profile_manager to read active profile
        """
        super().__init__(initial_data)
        self.enable_variation = enable_variation
        self.signal_variation_db = signal_variation_db
        self._profile_manager = profile_manager
        self._redis_client = redis_client
        self._initial_nodes: Dict[str, Any] = {}

        if initial_data:
            self._initial_nodes = initial_data.copy()

    @property
    def data_type(self) -> str:
        """Return 'silvus' for Silvus network data."""
        return "silvus"

    @property
    def update_rate_hz(self) -> float:
        """Update Silvus data every 5 seconds (0.2 Hz)."""
        return 0.2

    @property
    def data_structure(self) -> Dict[str, Any]:
        """Return the expected Silvus node data structure."""
        return {
            "101": {
                "node_label": "Ground Station",
                "tof": 0.000001,
                "age": 0.5,
                "distance": 150.0,
                "signal_strength": {
                    "channel_1": -45.0,
                    "channel_2": -52.0,
                },
                "total_air_time": 23.5,
                "timestamp": 1737525600,
            }
        }

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        """
        Generate Silvus network data update. Uses injection profile preset for
        signal_strength when available; otherwise uses initial data and optional
        variation. Returns all nodes (global data).
        """
        signal_preset: Optional[Dict[str, float]] = None
        signal_unavailable = False
        if self._profile_manager and self._redis_client:
            keywords = self._profile_manager.get_active_keywords(self._redis_client)
            keyword = keywords.get(INJECTION_CATEGORY_SILVUS)
            if keyword:
                preset = self._profile_manager.get_preset_values(
                    INJECTION_CATEGORY_SILVUS, keyword
                )
                if preset is None:
                    signal_unavailable = True
                elif isinstance(preset, dict):
                    signal_preset = preset

        if signal_unavailable:
            return {}

        updated_nodes = {}
        current_timestamp = int(time.time())

        for node_id, node_data in self._initial_nodes.items():
            updated_node = node_data.copy()

            updated_node["timestamp"] = current_timestamp
            updated_node["age"] = 1.0 / self.update_rate_hz

            if signal_preset and isinstance(signal_preset, dict):
                updated_node["signal_strength"] = dict(signal_preset)
            elif self.enable_variation and "signal_strength" in updated_node:
                signal_strength = updated_node["signal_strength"].copy()
                for channel in signal_strength:
                    base_signal = signal_strength[channel]
                    variation = random.uniform(
                        -self.signal_variation_db, self.signal_variation_db
                    )
                    signal_strength[channel] = round(base_signal + variation, 1)
                updated_node["signal_strength"] = signal_strength

            updated_nodes[node_id] = updated_node

        return updated_nodes

    def initialize(self, agent_id: str, initial_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Initialize Silvus data (global, not per-agent).

        Args:
            agent_id: Not used (Silvus is global)
            initial_data: Initial Silvus nodes data

        Returns:
            Initialized Silvus nodes data
        """
        return initial_data.copy() if initial_data else {}
