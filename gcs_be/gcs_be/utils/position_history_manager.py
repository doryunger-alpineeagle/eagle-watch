import json
import logging
import math
import time

from . import geometry_helpers as gh

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class PositionHistoryManager:
    """
    Manages drone position history with efficient storage using MultiLineString approach
    to prevent false connections from GPS drift.
    """

    def __init__(self, redis_client, max_path_length: int = 4000):
        """
        Initialize the position history manager.

        Args:
            redis_client: Redis client instance
            max_path_length: Maximum number of points to store per drone
        """
        self.redis_client = redis_client
        self.max_path_length = max_path_length
        self.last_update_times: dict[str, float] = {}
        self.last_positions: dict[str, dict[str, float]] = {}
        self.update_interval = 0.5
        self.max_path_length = 6000
        self.simplification_factor = 5

    def add_position_to_path(
        self, agent_id: str, position_data: dict[str, float]
    ) -> None:
        """
        Add a position to the agent's path using true MultiLineString approach.

        Args:
            agent_id: The agent identifier
            position_data: Position data dict (same format as global_position)
        """
        try:
            if not agent_id or not isinstance(agent_id, str):
                return

            if not position_data or not isinstance(position_data, dict):
                return

            if "lat" not in position_data or "lon" not in position_data:
                return

            lat = position_data.get("lat")
            lon = position_data.get("lon")

            if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
                return

            if not (-90 <= lat <= 90) or not (-180 <= lon <= 180):
                logger.error(
                    f"Invalid lat/lon values for {agent_id}: lat={lat}, lon={lon}"
                )
                return

            if abs(lat) < 0.000001 or abs(lon) < 0.000001:
                return

            if math.isnan(lat) or math.isnan(lon) or math.isinf(lat) or math.isinf(lon):
                return

            alt = position_data.get("alt")
            if (
                alt is not None
                and isinstance(alt, (int, float))
                and not math.isnan(alt)
            ):
                hgl = position_data.get("hgl")

                if hgl is None or (isinstance(hgl, (int, float)) and math.isnan(hgl)):
                    agent_status_key = f"{agent_id}_agent_status"
                    agent_status_data = self.redis_client.get(agent_status_key)

                    if agent_status_data:
                        try:
                            agent_status = json.loads(agent_status_data)
                            home_position = agent_status.get("home_position")

                            if home_position and "altitude" in home_position:
                                home_altitude = home_position["altitude"]
                                hgl = alt - home_altitude
                        except (json.JSONDecodeError, KeyError, TypeError):
                            hgl = None

                if (
                    hgl is not None
                    and isinstance(hgl, (int, float))
                    and not math.isnan(hgl)
                ):
                    if hgl <= 5.0:
                        path_reset_key = f"{agent_id}_is_path_reset"
                        self.redis_client.set(path_reset_key, "false")
                        return
                    else:
                        path_reset_key = f"{agent_id}_is_path_reset"
                        is_path_reset_data = self.redis_client.get(path_reset_key)
                        is_path_reset = (
                            is_path_reset_data and is_path_reset_data.decode() == "true"
                        )

                        if not is_path_reset:
                            self.clear_agent_path(agent_id)
                            self.redis_client.set(path_reset_key, "true")

            current_time = time.time()
            last_update = self.last_update_times.get(agent_id, 0)

            if current_time - last_update < self.update_interval:
                return

            redis_key = f"{agent_id}_agent_path"
            existing_path_data = self.redis_client.get(redis_key)

            if existing_path_data:
                try:
                    existing_path = json.loads(existing_path_data)
                    if not isinstance(existing_path, list):
                        logger.error(f"Invalid path data format for {agent_id}")
                        existing_path = []
                except (json.JSONDecodeError, TypeError) as e:
                    logger.error(f"Error parsing existing path for {agent_id}: {e}")
                    existing_path = []
            else:
                existing_path = []

            position_with_timestamp = {**position_data, "timestamp": current_time}

            existing_path.append(position_with_timestamp)

            if len(existing_path) > self.max_path_length:
                existing_path = gh.simplify_path(
                    existing_path, self.simplification_factor
                )

            self.redis_client.set(redis_key, json.dumps(existing_path))
            self.last_update_times[agent_id] = current_time
            self.last_positions[agent_id] = position_data

        except Exception as e:
            logger.error(f"Error adding position to path for {agent_id}: {e}")

    def get_agent_path(self, agent_id: str) -> list[dict[str, float]]:
        """
        Get the path for a specific agent.

        Args:
            agent_id: The agent identifier

        Returns:
            List of position dicts with timestamps
        """
        try:
            redis_key = f"{agent_id}_agent_path"
            path_data = self.redis_client.get(redis_key)

            if path_data:
                return json.loads(path_data)
            else:
                return []

        except Exception as e:
            logger.error(f"Error getting path for {agent_id}: {e}")
            return []

    def clear_agent_path(self, agent_id: str) -> None:
        """
        Clear the path for a specific agent.

        Args:
            agent_id: The agent identifier
        """
        try:
            redis_key = f"{agent_id}_agent_path"
            self.redis_client.delete(redis_key)
            self.last_update_times.pop(agent_id, None)
            self.last_positions.pop(agent_id, None)
            logger.info(f"Cleared path for {agent_id}")

        except Exception as e:
            logger.error(f"Error clearing path for {agent_id}: {e}")

    def clear_all_paths(self) -> None:
        """
        Clear all agent paths.
        """
        try:
            pattern = "*_agent_path"
            keys = self.redis_client.keys(pattern)

            if keys:
                self.redis_client.delete(*keys)
                self.last_update_times.clear()
                self.last_positions.clear()
                logger.info(f"Cleared {len(keys)} agent paths")

        except Exception as e:
            logger.error(f"Error clearing all paths: {e}")

    def cleanup_old_timestamps(self, max_age_hours: int = 24) -> None:
        """
        Clean up old timestamps from last_update_times to prevent memory leaks.

        Args:
            max_age_hours: Maximum age in hours for timestamps to keep
        """
        try:
            current_time = time.time()
            max_age_seconds = max_age_hours * 3600
            agents_to_remove = []

            for agent_id, last_update in self.last_update_times.items():
                if current_time - last_update > max_age_seconds:
                    agents_to_remove.append(agent_id)

            for agent_id in agents_to_remove:
                del self.last_update_times[agent_id]
                self.last_positions.pop(agent_id, None)

            if agents_to_remove:
                logger.info(f"Cleaned up {len(agents_to_remove)} old timestamps")

        except Exception as e:
            logger.error(f"Error cleaning up old timestamps: {e}")
