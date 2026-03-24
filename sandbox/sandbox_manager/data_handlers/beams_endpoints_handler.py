"""Handler that writes {agent_id}_beams_endpoints for gcs_be high-rate consolidation."""

import json
import logging
from typing import Any, Dict, Optional

from .base_handler import BaseDataHandler

logger = logging.getLogger(__name__)

SANDBOX_RADAR_BEAMS_KEY = "sandbox_radar_beams"


def _radar_beams_config(redis_client: Any) -> Optional[Dict[str, Any]]:
    if not redis_client:
        return None
    try:
        if hasattr(redis_client, "get_key"):
            return redis_client.get_key(SANDBOX_RADAR_BEAMS_KEY)
        raw = redis_client.get(SANDBOX_RADAR_BEAMS_KEY)
        if raw:
            s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            return json.loads(s) if isinstance(s, str) else raw
    except Exception:
        pass
    return None


def _get_fov_config_from_redis(
    redis_client: Any, agent_id: str
) -> Optional[Dict[str, Any]]:
    if not redis_client:
        return None
    try:
        redis_key = f"{agent_id}_fov_configuration"
        if hasattr(redis_client, "get_key"):
            return redis_client.get_key(redis_key)
        raw = redis_client.get(redis_key)
        if raw:
            s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            return json.loads(s) if isinstance(s, str) else raw
    except Exception:
        pass
    return None


class BeamsEndpointsHandler(BaseDataHandler):
    """
    Writes beams_endpoints so gcs_be can run process_fov_data_for_consolidation.

    Always includes a truthy "timestamp" (current_time); gcs_be skips processing
    when it is missing. When Show is on, "data" is non-empty; when off, "data"
    is empty so process_fov_data_for_consolidation returns None.

    Note: This handler reads beams from BOTH current_state (in-memory, from same
    update cycle) AND Redis (persisted). This ensures we catch beams even when
    FOVHandler ran in a previous cycle but this handler's timing is offset.
    """

    def __init__(self, redis_client: Any = None):
        super().__init__(None)
        self._redis_client = redis_client

    @property
    def data_type(self) -> str:
        return "beams_endpoints"

    @property
    def update_rate_hz(self) -> float:
        return 2.0

    @property
    def data_structure(self) -> Dict[str, Any]:
        return {"data": " ", "timestamp": 0.0}

    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        cfg = _radar_beams_config(self._redis_client)
        show = bool(isinstance(cfg, dict) and cfg.get("show"))

        fov_config = current_state.get("fov_configuration", {})
        beams = fov_config.get("beams", [])
        has_beams = len(beams) > 0

        if not has_beams:
            redis_fov_config = _get_fov_config_from_redis(self._redis_client, agent_id)
            if redis_fov_config:
                redis_beams = redis_fov_config.get("beams", [])
                if len(redis_beams) > 0:
                    has_beams = True
                    logger.debug(
                        "[Radar Beams] beams_endpoints for %s: found %d beams in Redis (not in current_state)",
                        agent_id,
                        len(redis_beams),
                    )

        should_trigger = show and has_beams

        logger.debug(
            "[Radar Beams] beams_endpoints for %s: show=%s, has_beams=%s -> trigger=%s",
            agent_id,
            show,
            has_beams,
            should_trigger,
        )
        return {
            "data": " " if should_trigger else "",
            "timestamp": current_time,
        }
