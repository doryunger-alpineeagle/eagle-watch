"""
Sandbox ICN Publisher Node.

A ROS2 node that bridges sandbox Redis data to ROS2 topics:
- Publishes Status messages on /icn/out/status at configurable rate (Hz)
- Publishes Detection messages on /icn/out/detection at configurable rate (Hz) for confirmed targets
- Consumes target confirm/clear commands from the gcs_be Redis task queue

Rates are set via EXTERNAL_STATUS_REPORT_RATE_HZ and EXTERNAL_DETECTION_BROADCAST_RATE_HZ.
Only when a rate is above 0 is the corresponding timer created and reports forwarded.
"""

import logging
import os
import time
from typing import List

import redis
import rclpy
from rclpy.node import Node
from rclpy.qos import (
    QoSDurabilityPolicy,
    QoSHistoryPolicy,
    QoSProfile,
    QoSReliabilityPolicy,
)

from icn_msgs.msg import Detection, Status
from icn_logic import (
    build_status_data,
    get_active_agent_ids,
    get_confirmed_detections,
    get_online_agent_ids,
    is_simulation_running,
    poll_command_queue,
)

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("sandbox_node")


class SandboxICNPublisher(Node):
    """
    ROS2 node that publishes ICN Status and Detection messages
    from sandbox Redis data.
    """

    def __init__(
        self,
        redis_client: redis.StrictRedis,
        agent_ids: List[str],
        external_status_report_rate_hz: float = 0.0,
        external_detection_broadcast_rate_hz: float = 0.0,
    ):
        super().__init__("sandbox_icn_publisher")

        self.redis_client = redis_client
        self.agent_ids = agent_ids
        self.external_status_report_rate_hz = external_status_report_rate_hz
        self.external_detection_broadcast_rate_hz = external_detection_broadcast_rate_hz

        self.qos_profile = QoSProfile(
            history=QoSHistoryPolicy.KEEP_LAST,
            depth=10,
            reliability=QoSReliabilityPolicy.RELIABLE,
            durability=QoSDurabilityPolicy.VOLATILE,
        )

        self.status_publisher = self.create_publisher(
            Status, "/icn/out/status", self.qos_profile
        )
        self.detection_publisher = self.create_publisher(
            Detection, "/icn/out/detection", self.qos_profile
        )

        self.timer_status = None
        if external_status_report_rate_hz > 0:
            self.timer_status = self.create_timer(
                1.0 / external_status_report_rate_hz, self.publish_status
            )
        self.timer_detections = None
        if external_detection_broadcast_rate_hz > 0:
            self.timer_detections = self.create_timer(
                1.0 / external_detection_broadcast_rate_hz, self.publish_detections
            )
        self.timer_poll_queue = self.create_timer(0.5, self.poll_queue)

        self._status_publish_count = 0
        self._detection_publish_count = 0
        self._status_log_interval = 25
        self._detection_log_interval = 5
        self._was_publishing = False

        self.get_logger().info(
            f"SandboxICNPublisher started for agents: {self.agent_ids}"
        )

    def poll_queue(self) -> None:
        """Poll Redis task queues for target action commands."""
        poll_command_queue(self.redis_client, self.agent_ids)

    def publish_status(self) -> None:
        """Publish Status messages for all agents at configured rate (only called when rate > 0)."""
        if not is_simulation_running(self.redis_client):
            if self._was_publishing:
                self.get_logger().info("Simulation stopped — pausing status publishing")
                self._was_publishing = False
            return

        online_agents = get_online_agent_ids(self.redis_client)

        if not self._was_publishing:
            self.get_logger().info("Simulation running — resuming status publishing")
            self._was_publishing = True

        for idx, agent_id in enumerate(self.agent_ids):
            if agent_id not in online_agents:
                continue

            status_data = build_status_data(self.redis_client, agent_id, idx + 1)
            if status_data is None:
                continue

            msg = Status()
            msg.header.stamp = self.get_clock().now().to_msg()
            msg.report_id = status_data["report_id"]
            msg.system = 0
            msg.info = 0
            msg.mode = ""
            msg.x = float(status_data["x"])
            msg.y = float(status_data["y"])
            msg.z = float(status_data["z"])
            msg.power_level = 0
            msg.source_adapter = status_data["source_adapter"]
            self.status_publisher.publish(msg)

            self._status_publish_count += 1
            if self._status_publish_count % self._status_log_interval == 0:
                self.get_logger().info(
                    f"[/icn/out/status] agent={agent_id} lat={status_data['x']:.6f} lon={status_data['y']:.6f} alt={status_data['z']:.1f} (published {self._status_publish_count} msgs)"
                )

    def publish_detections(self) -> None:
        """Publish Detection messages for confirmed targets at configured rate (only called when rate > 0)."""
        if not is_simulation_running(self.redis_client):
            return

        online_agents = get_online_agent_ids(self.redis_client)

        for agent_id in self.agent_ids:
            if agent_id not in online_agents:
                continue
            confirmed = get_confirmed_detections(self.redis_client, agent_id)
            for det in confirmed:
                msg = Detection()
                msg.header.stamp = self.get_clock().now().to_msg()
                msg.object_id = str(det.get("track_id", ""))
                msg.object_class = "drone"
                msg.sensor_id = agent_id
                msg.confidence = 1.0
                msg.x = float(det.get("longitude", 0.0))
                msg.y = float(det.get("latitude", 0.0))
                msg.z = float(det.get("altitude", 0.0))
                msg.source_adapter = agent_id
                msg.vx = float(det.get("horizontal_velocity", 0.0))
                msg.vy = 0.0
                msg.vz = 0.0
                msg.state = "active"
                msg.external_id = ""
                msg.datum = "WGS84"
                msg.coordinate_system = "LLA"
                msg.cov_xx = 0.0
                msg.cov_yy = 0.0
                msg.cov_zz = 0.0
                msg.cov_xy = 0.0
                msg.cov_xz = 0.0
                msg.cov_yz = 0.0
                self.detection_publisher.publish(msg)

            if len(confirmed) > 0:
                self._detection_publish_count += 1
                if self._detection_publish_count % self._detection_log_interval == 0:
                    track_ids = [str(d.get("track_id", "?")) for d in confirmed]
                    self.get_logger().info(
                        f"[/icn/out/detection] agent={agent_id} confirmed_targets={track_ids} count={len(confirmed)} (published {self._detection_publish_count} cycles)"
                    )


def main() -> None:
    redis_host = os.getenv("REDIS_HOST", "localhost")
    redis_port = int(os.getenv("REDIS_PORT", "6379"))
    fallback_agent_ids = os.getenv("AGENT_IDS", "uav1").split(",")
    try:
        external_status_report_rate_hz = float(
            os.getenv("EXTERNAL_STATUS_REPORT_RATE_HZ", "0")
        )
    except ValueError:
        external_status_report_rate_hz = 0.0
    try:
        external_detection_broadcast_rate_hz = float(
            os.getenv("EXTERNAL_DETECTION_BROADCAST_RATE_HZ", "0")
        )
    except ValueError:
        external_detection_broadcast_rate_hz = 0.0

    logger.info(
        "Connecting to Redis at %s:%d, fallback agents=%s",
        redis_host,
        redis_port,
        fallback_agent_ids,
    )

    redis_client = redis.StrictRedis(
        host=redis_host, port=redis_port, db=0, decode_responses=True
    )

    retries = 0
    max_retries = 30
    while retries < max_retries:
        try:
            redis_client.ping()
            logger.info("Redis connection established")
            break
        except redis.ConnectionError:
            retries += 1
            logger.info("Waiting for Redis... attempt %d/%d", retries, max_retries)
            time.sleep(2)
    else:
        logger.error("Could not connect to Redis after %d attempts", max_retries)
        return

    agent_ids = get_active_agent_ids(redis_client, fallback_agent_ids)
    logger.info("Active agents: %s", agent_ids)

    rclpy.init()
    node = SandboxICNPublisher(
        redis_client=redis_client,
        agent_ids=agent_ids,
        external_status_report_rate_hz=external_status_report_rate_hz,
        external_detection_broadcast_rate_hz=external_detection_broadcast_rate_hz,
    )

    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        logger.info("Shutting down sandbox_node...")
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
