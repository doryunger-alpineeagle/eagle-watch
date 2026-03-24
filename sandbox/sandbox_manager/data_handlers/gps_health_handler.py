"""GPS health data handler."""

import logging
import random
from typing import Any, Dict, Optional

from .base_handler import BaseDataHandler

logger = logging.getLogger(__name__)

INJECTION_CATEGORY_GPS = "gps"


class GPSHealthHandler(BaseDataHandler):
    """
    Handler for GPS health data.

    Updates GPS fix type, satellite count, and accuracy metrics.
    When profile_manager and redis_client are set, uses the active injection
    profile from Redis (e.g. gps_health_ok, gps_health_low, gps_health_critical)
    to choose values; otherwise uses initial state and optional variation.
    """

    def __init__(
        self,
        initial_data: Optional[Dict[str, Any]] = None,
        enable_variation: bool = True,
        variation_range: float = 0.1,
        profile_manager: Any = None,
        redis_client: Any = None,
    ):
        """
        Initialize GPS health handler.

        Args:
            initial_data: Initial GPS health data from initial_state.json
            enable_variation: Whether to add small random variations
            variation_range: Range of variation (0.1 = ±10%)
            profile_manager: Optional; used to resolve preset from Redis profile
            redis_client: Optional; used with profile_manager to read active profile
        """
        super().__init__(initial_data)
        self.enable_variation = enable_variation
        self.variation_range = variation_range
        self._profile_manager = profile_manager
        self._redis_client = redis_client
        self._initial_fix_type: Optional[int] = None
        self._initial_satellites: Optional[int] = None
        self._initial_eph: Optional[int] = None
        self._initial_h_acc: Optional[int] = None

        if initial_data:
            self._initial_fix_type = initial_data.get("fix_type", 3)
            self._initial_satellites = initial_data.get("satellites_visible", 14)
            self._initial_eph = initial_data.get("eph_cm", 80)
            self._initial_h_acc = initial_data.get("h_acc_mm", 400)
        elif initial_data and "gps_health" in initial_data:
            gps = initial_data["gps_health"]
            self._initial_fix_type = gps.get("fix_type", 3)
            self._initial_satellites = gps.get("satellites_visible", 14)
            self._initial_eph = gps.get("eph_cm", 80)
            self._initial_h_acc = gps.get("h_acc_mm", 400)

    @property
    def data_type(self) -> str:
        """Return 'gps_health' for GPS health data."""
        return "gps_health"

    @property
    def update_rate_hz(self) -> float:
        """Update GPS health every 5 seconds (0.2 Hz)."""
        return 0.2

    @property
    def data_structure(self) -> Dict[str, Any]:
        """Return the expected GPS health data structure."""
        return {
            "fix_type": 3,
            "satellites_visible": 14,
            "h_acc_mm": 400,
        }

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        """
        Generate GPS health update. Uses injection profile preset when available
        (profile_manager + redis_client and active keyword for gps); otherwise
        uses initial state and optional variation.
        """
        if self._profile_manager and self._redis_client:
            keywords = self._profile_manager.get_active_keywords(
                self._redis_client, agent_id=agent_id
            )
            keyword = keywords.get(INJECTION_CATEGORY_GPS)
            if keyword:
                preset = self._profile_manager.get_preset_values(
                    INJECTION_CATEGORY_GPS, keyword
                )
                if preset is None:
                    return None
                if isinstance(preset, dict):
                    return dict(preset)

        fix_type = self._initial_fix_type or 3
        satellites = self._initial_satellites or 14
        eph = self._initial_eph or 80
        h_acc = self._initial_h_acc or 400

        if current_state and "agent_status" in current_state:
            agent_status = current_state["agent_status"]
            if "gps_health" in agent_status:
                gps = agent_status["gps_health"]
                fix_type = gps.get("fix_type", fix_type)
                satellites = gps.get("satellites_visible", satellites)
                eph = gps.get("eph_cm", eph)
                h_acc = gps.get("h_acc_mm", h_acc)

        if self.enable_variation:
            satellites = max(8, min(20, satellites + random.randint(-1, 1)))

            eph_variation = int(eph * self.variation_range * (random.random() * 2 - 1))
            eph = max(50, min(150, eph + eph_variation))

            h_acc_variation = int(
                h_acc * self.variation_range * (random.random() * 2 - 1)
            )
            h_acc = max(200, min(800, h_acc + h_acc_variation))

        return {
            "fix_type": fix_type,
            "satellites_visible": satellites,
            "eph_cm": eph,
            "h_acc_mm": h_acc,
        }
