import json
import logging
import threading
import time
from typing import Any, Dict

from gcs_be.utils.fov_utils import process_fov_data_for_consolidation
from gcs_be.utils.fov_processor import compute_fov_arc_envelope
from gcs_be.utils.fov_constants import STALE_BEAMS_TIMEOUT_SECONDS
from gcs_be.utils.agent_data_processor import (
    transform_global_position,
    calculate_hgl,
    process_detections_for_agent,
)

logger = logging.getLogger(__name__)


def _without_detection_path(detections: Dict[str, Any]) -> Dict[str, Any]:
    sanitized: Dict[str, Any] = {}
    for track_id, detection in detections.items():
        if isinstance(detection, dict):
            detection_copy = dict(detection)
            detection_copy.pop("path", None)
            sanitized[track_id] = detection_copy
        else:
            sanitized[track_id] = detection
    return sanitized


class HighRateHandlerMixin:
    """Mixin class for high-rate data handling."""

    _last_consolidation_time: float = 0.0
    _consolidation_count: int = 0
    _max_cycle_duration: float = 0.0
    _max_cycle_gap: float = 0.0

    def check_and_start_high_rate_timer(self):
        """Check for active agents and start the high-rate timer if needed."""
        try:
            self.start_high_rate_timer()
        except Exception as e:
            logging.error(f"Error checking active agents: {e}")
        finally:
            if self._data_push_active:
                self.check_active_agents_timer = threading.Timer(
                    1.0, self.check_and_start_high_rate_timer
                )
                self.check_active_agents_timer.daemon = True
                self.check_active_agents_timer.start()
            else:
                self.check_active_agents_timer = None

    def stop_high_rate_timer(self):
        """Cancel both the high-rate timer and the check timer."""
        if self.high_rate_timer is not None:
            self.high_rate_timer.cancel()
            self.high_rate_timer = None
        if self.check_active_agents_timer is not None:
            self.check_active_agents_timer.cancel()
            self.check_active_agents_timer = None

    HIGH_RATE_INTERVAL = 0.2

    def start_high_rate_timer(self):
        """Start the high-rate data timer if not already running."""
        if self.high_rate_timer is None:
            self.high_rate_timer = threading.Timer(
                self.HIGH_RATE_INTERVAL, self.consolidate_and_send_high_rate_data
            )
            self.high_rate_timer.daemon = True
            self.high_rate_timer.start()

    def handle_high_rate_data(self, message: Dict[str, Any]) -> None:
        """Handle high-rate data from agents."""
        if not message.get("content"):
            return

        try:
            data = (
                json.loads(message["content"])
                if isinstance(message["content"], str)
                else message["content"]
            )

            agent_id = data.get("agent_id")
            data_type = data.get("type")
            data_content = data.get("data")

            if not all([agent_id, data_type, data_content]):
                return

            redis_key = f"{agent_id}_high_rate_data"

            current_data = self.redis_client.get(redis_key)
            if current_data:
                current_data = json.loads(current_data)
            else:
                current_data = {}

            if data_type == "gps_speed" and agent_id:
                vel_cms = data_content.get("vel_cms")
                if vel_cms is not None and vel_cms != 65535:
                    data_content = {"speed_ms": round(vel_cms / 100.0, 2)}
                else:
                    data_content = {"speed_ms": None}

            if data_type == "global_position" and agent_id:
                data_content = transform_global_position(data_content)

                agent_status_key = f"{agent_id}_agent_status"
                agent_status_data = self.redis_client.get(agent_status_key)

                if agent_status_data:
                    try:
                        agent_status = json.loads(agent_status_data)
                        home_position = agent_status.get("home_position")

                        if (
                            home_position
                            and "altitude" in home_position
                            and data_content.get("alt") is not None
                        ):
                            home_altitude = home_position["altitude"]
                            hgl = calculate_hgl(data_content["alt"], home_altitude)
                            if hgl is not None:
                                data_content["hgl"] = hgl
                    except (json.JSONDecodeError, KeyError, TypeError) as e:
                        logging.warning(f"Error calculating HGL for {agent_id}: {e}")

            current_data[data_type] = data_content

            self.redis_client.set(redis_key, json.dumps(current_data))

            if data_type == "global_position" and agent_id:
                self.position_history_manager.add_position_to_path(
                    agent_id, data_content
                )

            if self.high_rate_timer is None:
                self.start_high_rate_timer()

        except (json.JSONDecodeError, TypeError) as e:
            logging.error(f"Error processing high-rate data: {e}")
            logging.error(f"Problematic message: {message}")

    def consolidate_and_send_high_rate_data(self):
        """Consolidate high-rate data from separate Redis keys for each agent."""
        cycle_start = time.time()
        gap = (
            cycle_start - self._last_consolidation_time
            if self._last_consolidation_time
            else 0.0
        )
        self._last_consolidation_time = cycle_start

        if gap > self._max_cycle_gap and gap < 60:
            self._max_cycle_gap = gap

        try:
            active_nodes = self.redis_client.get("active_nodes")
            if active_nodes:
                active_nodes = json.loads(active_nodes)
            else:
                active_nodes = []

            high_rate_keys = self.high_rate_fields
            external_high_rate_keys = self.external_high_rate_fields
            consolidated_data = {}

            for agent_id in active_nodes:
                agent_consolidated = {}

                for data_type in high_rate_keys:
                    redis_key = f"{agent_id}_{data_type}"
                    data = self.redis_client.get(redis_key)

                    if data and data_type in [
                        "confirmed_targets",
                        "approaching_targets",
                        "following_targets",
                    ]:
                        try:
                            parsed_data = json.loads(data)
                        except (json.JSONDecodeError, TypeError):
                            pass

                    if data:
                        try:
                            if data_type == "beams_endpoints":
                                raw_beams_data = json.loads(data)

                                data_timestamp = raw_beams_data.get(
                                    "timestamp"
                                ) or raw_beams_data.get("properties", {}).get(
                                    "timestamp"
                                )

                                if data_timestamp:
                                    current_time = time.time()
                                    data_age = current_time - data_timestamp

                                    if data_age > STALE_BEAMS_TIMEOUT_SECONDS:
                                        continue
                                else:
                                    logging.warning(
                                        f"[FOV] No timestamp found in beams_endpoints for {agent_id}"
                                    )

                                config_redis_key = f"{agent_id}_fov_configuration"
                                config_data = self.redis_client.get(config_redis_key)
                                raw_config_data = None

                                if config_data:
                                    try:
                                        raw_config_data = json.loads(config_data)
                                    except json.JSONDecodeError:
                                        logging.warning(
                                            f"[FOV] Failed to parse configuration data for {agent_id}"
                                        )
                                        raw_config_data = None

                                fov_config = self.get_fov_processor_config(agent_id)

                                processed_fov_data = process_fov_data_for_consolidation(
                                    agent_id,
                                    raw_beams_data,
                                    fov_config,
                                    raw_config_data,
                                )

                                if processed_fov_data:
                                    agent_consolidated[data_type] = processed_fov_data
                                    if raw_config_data:
                                        agent_consolidated[
                                            "radar_fov_configuration"
                                        ] = raw_config_data
                                else:
                                    agent_consolidated[data_type] = raw_beams_data
                                    logging.warning(
                                        f"[FOV] Failed to process beams_endpoints for {agent_id}, keeping raw data"
                                    )
                            else:
                                parsed_data = json.loads(data)

                                if data_type == "global_position":
                                    parsed_data = transform_global_position(parsed_data)

                                    agent_status_key = f"{agent_id}_agent_status"
                                    agent_status_data = self.redis_client.get(
                                        agent_status_key
                                    )
                                    if agent_status_data:
                                        try:
                                            agent_status = json.loads(agent_status_data)
                                            home_position = agent_status.get(
                                                "home_position"
                                            )
                                            if (
                                                home_position
                                                and "altitude" in home_position
                                                and parsed_data.get("alt") is not None
                                            ):
                                                home_altitude = home_position[
                                                    "altitude"
                                                ]
                                                hgl = calculate_hgl(
                                                    parsed_data["alt"], home_altitude
                                                )
                                                if hgl is not None:
                                                    parsed_data["hgl"] = hgl
                                        except (
                                            json.JSONDecodeError,
                                            KeyError,
                                            TypeError,
                                        ) as e:
                                            logging.warning(
                                                f"Error calculating HGL for {agent_id}: {e}"
                                            )

                                    self.position_history_manager.add_position_to_path(
                                        agent_id, parsed_data
                                    )

                                agent_consolidated[data_type] = parsed_data

                                if data_type == "imu_data":
                                    if "yaw" in parsed_data:
                                        logging.debug(
                                            f"[IMU] Including IMU data for {agent_id}: yaw={parsed_data.get('yaw', 'N/A')}"
                                        )

                        except json.JSONDecodeError as e:
                            logging.error(
                                f"Error decoding {data_type} data for {agent_id}: {e}"
                            )

                fov_envelope = compute_fov_arc_envelope(agent_id, self.redis_client)
                if fov_envelope:
                    agent_consolidated["fov_envelope"] = fov_envelope

                processed_detections = process_detections_for_agent(
                    self.redis_client, agent_id
                )
                if processed_detections:
                    detections_for_stream = _without_detection_path(
                        processed_detections
                    )
                    agent_consolidated["detections"] = {agent_id: detections_for_stream}
                    agent_consolidated["processed_detections"] = detections_for_stream

                if agent_consolidated:
                    consolidated_data[agent_id] = agent_consolidated

            external_data_consolidated = {}
            external_agent_id = "external"
            for field in external_high_rate_keys:
                redis_key = f"{external_agent_id}_{field}"
                data = self.redis_client.get(redis_key)
                if data:
                    try:
                        external_data_consolidated[field] = json.loads(data)
                    except json.JSONDecodeError as e:
                        logging.error(f"Error decoding {field} data for external: {e}")

            processed_external_detections = process_detections_for_agent(
                self.redis_client, external_agent_id
            )
            if processed_external_detections:
                external_detections_for_stream = _without_detection_path(
                    processed_external_detections
                )
                external_data_consolidated["detections"] = {
                    external_agent_id: external_detections_for_stream
                }
                external_data_consolidated["processed_detections"] = (
                    external_detections_for_stream
                )

            consolidated_data[external_agent_id] = external_data_consolidated

            if consolidated_data:
                if self.api_client:
                    self.api_client.send_high_rate_data(consolidated_data)

        except Exception as e:
            logging.error(f"Error in consolidate_and_send_high_rate_data: {e}")
        finally:
            cycle_duration = time.time() - cycle_start
            if cycle_duration > self._max_cycle_duration:
                self._max_cycle_duration = cycle_duration

            self._consolidation_count += 1
            if self._consolidation_count % 100 == 0:
                logger.info(
                    f"[HIGH_RATE_TIMING] cycles={self._consolidation_count}, "
                    f"last_duration={cycle_duration:.4f}s, "
                    f"last_gap={gap:.4f}s, "
                    f"max_duration={self._max_cycle_duration:.4f}s, "
                    f"max_gap={self._max_cycle_gap:.4f}s"
                )
                self._max_cycle_duration = 0.0
                self._max_cycle_gap = 0.0

            if self._data_push_active:
                self.high_rate_timer = threading.Timer(
                    self.HIGH_RATE_INTERVAL, self.consolidate_and_send_high_rate_data
                )
                self.high_rate_timer.daemon = True
                self.high_rate_timer.start()
            else:
                self.high_rate_timer = None
