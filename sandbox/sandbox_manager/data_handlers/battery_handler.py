"""Battery/SOC data handler."""

import logging
from typing import Any, Dict, Optional

from .base_handler import BaseDataHandler

logger = logging.getLogger(__name__)

INJECTION_CATEGORY_BATTERY = "battery"


class BatteryHandler(BaseDataHandler):
    """
    Handler for battery/State of Charge (SOC) data.

    Updates battery percentage over time, with configurable drain rate.
    When profile_manager and redis_client are set, uses the active injection
    profile from Redis (e.g. battery_ok, battery_low, battery_critical) to
    choose values; otherwise uses drain logic from initial state.
    """

    def __init__(
        self,
        initial_data: Optional[Dict[str, Any]] = None,
        drain_rate_per_hour: float = 5.0,
        min_battery: float = 0.0,
        max_battery: float = 1.0,
        profile_manager: Any = None,
        redis_client: Any = None,
    ):
        """
        Initialize battery handler.

        Args:
            initial_data: Initial SOC data from initial_state.json
            drain_rate_per_hour: Battery drain rate (percentage points per hour)
            min_battery: Minimum battery level (0.0 = 0%)
            max_battery: Maximum battery level (1.0 = 100%)
            profile_manager: Optional; used to resolve preset from Redis profile
            redis_client: Optional; used with profile_manager to read active profile
        """
        super().__init__(initial_data)
        self.drain_rate_per_hour = drain_rate_per_hour
        self.min_battery = min_battery
        self.max_battery = max_battery
        self._profile_manager = profile_manager
        self._redis_client = redis_client
        self._initial_percentage: Optional[float] = None

        if initial_data and "percentage" in initial_data:
            self._initial_percentage = float(initial_data["percentage"])
        elif (
            initial_data
            and "soc" in initial_data
            and "percentage" in initial_data["soc"]
        ):
            self._initial_percentage = float(initial_data["soc"]["percentage"])

    @property
    def data_type(self) -> str:
        """Return 'soc' for State of Charge."""
        return "soc"

    @property
    def update_rate_hz(self) -> float:
        """Update battery every 2 seconds (0.5 Hz)."""
        return 0.5

    @property
    def data_structure(self) -> Dict[str, Any]:
        """Return the expected SOC data structure."""
        return {
            "percentage": 0.85,
        }

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        """
        Generate battery update. When profile_manager and redis_client are set:
        - If the profile has a battery keyword (e.g. battery_ok): return that preset.
        - If no battery keyword: drain only when battery_drain_enabled is True in the
          profile (default False); otherwise hold current/initial.
        When profile is not used: apply drain from initial/current.
        """
        if self._profile_manager and self._redis_client:
            keywords = self._profile_manager.get_active_keywords(
                self._redis_client, agent_id=agent_id
            )
            keyword = keywords.get(INJECTION_CATEGORY_BATTERY)
            if keyword:
                preset = self._profile_manager.get_preset_values(
                    INJECTION_CATEGORY_BATTERY, keyword
                )
                if preset is None:
                    return None
                if isinstance(preset, dict) and "percentage" in preset:
                    return {"percentage": round(float(preset["percentage"]), 4)}
            current_percentage = self._initial_percentage
            if (
                current_state
                and "soc" in current_state
                and "percentage" in current_state["soc"]
            ):
                current_percentage = float(current_state["soc"]["percentage"])
            elif current_state and "agent_status" in current_state:
                agent_status = current_state["agent_status"]
                if "soc" in agent_status and "percentage" in agent_status["soc"]:
                    current_percentage = float(agent_status["soc"]["percentage"])
            if current_percentage is None:
                current_percentage = 0.85
            if not self._profile_manager.get_battery_drain_enabled(self._redis_client):
                return {"percentage": round(float(current_percentage), 4)}
            hours_elapsed = elapsed_time / 3600.0
            drain_amount = (self.drain_rate_per_hour / 100.0) * hours_elapsed
            new_percentage = current_percentage - drain_amount
            new_percentage = max(
                self.min_battery, min(self.max_battery, new_percentage)
            )
            return {"percentage": round(new_percentage, 4)}

        current_percentage = self._initial_percentage
        if (
            current_state
            and "soc" in current_state
            and "percentage" in current_state["soc"]
        ):
            current_percentage = float(current_state["soc"]["percentage"])
        elif current_state and "agent_status" in current_state:
            agent_status = current_state["agent_status"]
            if "soc" in agent_status and "percentage" in agent_status["soc"]:
                current_percentage = float(agent_status["soc"]["percentage"])

        if current_percentage is None:
            current_percentage = 0.85

        hours_elapsed = elapsed_time / 3600.0
        drain_amount = (self.drain_rate_per_hour / 100.0) * hours_elapsed
        new_percentage = current_percentage - drain_amount

        new_percentage = max(self.min_battery, min(self.max_battery, new_percentage))

        return {
            "percentage": round(new_percentage, 4),
        }
