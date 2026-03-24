import json
import time
import logging
from typing import Dict, Any, Optional

from .fov_processor import process_fov_data, update_fov_config

logger = logging.getLogger("FOVUtils")


def get_logger(agent_name: str = None) -> logging.Logger:
    """Get logger for specific agent or return global logger"""
    if agent_name:
        return logging.getLogger(f"FOVUtils.{agent_name}")
    return logger


def store_configuration_to_redis(
    config_data: Dict[str, Any], namespace: str, message_queue
) -> bool:
    """
    Store FOV configuration data to Redis with duplicate detection.

    Args:
        config_data: Configuration data dictionary
        namespace: Agent namespace
        message_queue: Redis client

    Returns:
        bool: True if stored successfully, False otherwise
    """
    try:
        redis_key = f"{namespace}_fov_configuration"

        existing_data = message_queue.get(redis_key)
        if existing_data:
            try:
                existing_config = json.loads(existing_data)
                if (
                    existing_config.get("min_azimuth_deg")
                    == config_data.get("min_azimuth_deg")
                    and existing_config.get("max_azimuth_deg")
                    == config_data.get("max_azimuth_deg")
                    and existing_config.get("min_elevation_deg")
                    == config_data.get("min_elevation_deg")
                    and existing_config.get("max_elevation_deg")
                    == config_data.get("max_elevation_deg")
                    and len(existing_config.get("beams", []))
                    == len(config_data.get("beams", []))
                ):
                    return True
            except json.JSONDecodeError:
                pass

        config_data["stored_timestamp"] = time.time()
        message_queue.set(redis_key, json.dumps(config_data))
        return True

    except Exception as e:
        logger.error(f"Error storing configuration to Redis: {e}")
        return False


def process_fov_data_for_consolidation(
    agent_id: str,
    raw_beams_data: Dict[str, Any],
    fov_config: Dict[str, Any],
    raw_config_data: Dict[str, Any] = None,
) -> Optional[Dict[str, Any]]:
    """
    Process FOV data for consolidation and return formatted output.

    Args:
        agent_id: The agent identifier
        raw_beams_data: Raw beams data from Redis
        fov_config: FOV processor configuration object
        raw_config_data: Optional raw configuration data from Redis

    Returns:
        Optional[Dict[str, Any]]: Processed FOV data in GeoJSON format, or None if processing fails
    """
    try:

        if not raw_beams_data:
            logger.debug(f"[FOV] No raw beams data for {agent_id}")
            return None

        fov_string = raw_beams_data.get("data", "")
        if not fov_string:
            logger.debug(f"[FOV] No FOV string data in raw_beams_data for {agent_id}")
            return None

        if raw_config_data:
            try:
                success = update_fov_config(raw_config_data, fov_config)
                if success:
                    logger.debug(
                        f"[FOV] Updated FOV config for {agent_id} with configuration data"
                    )
                else:
                    logger.warning(
                        f"[FOV] Failed to update FOV config for {agent_id} - config may be stale"
                    )
            except Exception as e:
                logger.warning(f"[FOV] Failed to update FOV config for {agent_id}: {e}")

        processed_data = process_fov_data(fov_string, fov_config)

        if processed_data:
            return processed_data
        else:
            logger.debug(f"[FOV] process_fov_data returned None/empty for {agent_id}")
            return None

    except Exception as e:
        logger.error(f"[FOV] Error processing FOV data for {agent_id}: {e}")
        return None
