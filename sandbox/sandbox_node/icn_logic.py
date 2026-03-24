"""
Pure-Python logic for the Sandbox ICN Publisher.

This module contains all business logic (target action handling, status
building, detection filtering, command queue polling) with no ROS2
dependencies, making it unit-testable without a ROS2 installation.
"""

import json
import logging
from typing import Any, Dict, List, Optional

from gcs_types import MessageType
from message_queue import tasks

logger = logging.getLogger("sandbox_node.logic")


def get_active_agent_ids(redis_client: Any, fallback_ids: List[str]) -> List[str]:
    """
    Read active agent IDs from Redis, falling back to configured list.

    Args:
        redis_client: Redis client instance
        fallback_ids: Agent IDs to use if Redis has none

    Returns:
        List of agent ID strings
    """
    try:
        raw = redis_client.get("active_agents")
        if raw:
            agents = (
                json.loads(raw)
                if isinstance(raw, str)
                else json.loads(raw.decode("utf-8"))
            )
            if isinstance(agents, list) and len(agents) > 0:
                return agents
        raw = redis_client.get("active_nodes")
        if raw:
            agents = (
                json.loads(raw)
                if isinstance(raw, str)
                else json.loads(raw.decode("utf-8"))
            )
            if isinstance(agents, list) and len(agents) > 0:
                return agents
    except Exception as e:
        logger.warning("Failed to read active agents from Redis: %s", e)
    return fallback_ids


def is_simulation_running(redis_client: Any) -> bool:
    """
    Check if the sandbox simulation is currently running.

    Args:
        redis_client: Redis client instance

    Returns:
        True if simulation command is 'start' or 'restart', False otherwise
    """
    try:
        command = redis_client.get("sandbox:simulation_command")
        if command is None:
            return False
        return command in ("start", "restart")
    except Exception as e:
        logger.warning("Failed to read simulation command from Redis: %s", e)
        return False


def get_online_agent_ids(redis_client: Any) -> List[str]:
    """
    Read the current list of online (active) agent IDs from Redis.

    Args:
        redis_client: Redis client instance

    Returns:
        List of currently online agent ID strings, empty list on error
    """
    try:
        raw = redis_client.get("active_agents")
        if raw:
            agents = (
                json.loads(raw)
                if isinstance(raw, str)
                else json.loads(raw.decode("utf-8"))
            )
            if isinstance(agents, list):
                return agents
    except Exception as e:
        logger.warning("Failed to read active agents from Redis: %s", e)
    return []


def handle_target_action(
    redis_client: Any,
    agent_id: str,
    content: Dict[str, Any],
    is_enabled: bool,
) -> None:
    """
    Handle a confirm/clear target action by updating confirmed_targets in Redis.

    Only processes sentinel-source targets (confirm/clear).
    Follow target actions are not wired and are silently ignored.

    Args:
        redis_client: Redis client instance
        agent_id: Agent namespace
        content: Message content with target_id, source, action_type
        is_enabled: True for confirm, False for clear
    """
    target_id = content.get("target_id")
    source = content.get("source", "sentinel")
    action_type = content.get("action_type")

    if not target_id:
        logger.warning("TARGET_ACTION message missing target_id, ignoring")
        return

    if action_type == "follow":
        logger.debug("Follow target action not wired, ignoring target_id=%s", target_id)
        return

    if source != "sentinel":
        logger.debug("Non-sentinel target action ignored, source=%s", source)
        return

    redis_key = f"{agent_id}_confirmed_targets"
    try:
        raw = redis_client.get(redis_key)
        confirmed_targets = json.loads(raw) if raw else []
        if not isinstance(confirmed_targets, list):
            confirmed_targets = []

        if is_enabled:
            if target_id not in confirmed_targets:
                confirmed_targets.append(target_id)
                redis_client.set(redis_key, json.dumps(confirmed_targets))
                logger.info(
                    "Target confirmed: agent=%s, target_id=%s", agent_id, target_id
                )
            else:
                logger.debug(
                    "Target already confirmed: agent=%s, target_id=%s",
                    agent_id,
                    target_id,
                )
        else:
            if target_id in confirmed_targets:
                confirmed_targets.remove(target_id)
                redis_client.set(redis_key, json.dumps(confirmed_targets))
                logger.info(
                    "Target cleared: agent=%s, target_id=%s", agent_id, target_id
                )
            else:
                logger.debug(
                    "Target not in confirmed list: agent=%s, target_id=%s",
                    agent_id,
                    target_id,
                )
    except Exception as e:
        logger.error("Error handling target action: %s", e)


def poll_command_queue(redis_client: Any, agent_ids: List[str]) -> None:
    """
    Poll Redis task queues for each agent and handle target action messages.

    Args:
        redis_client: Redis client instance
        agent_ids: List of agent namespaces to poll
    """
    for agent_id in agent_ids:
        try:
            message = tasks.pull(agent_id)
            if not message:
                continue

            msg_type = message.get("type")
            content = message.get("content", {})

            if msg_type == MessageType.TARGET_ACTION_ENABLED:
                handle_target_action(redis_client, agent_id, content, True)
            elif msg_type == MessageType.TARGET_ACTION_DISABLED:
                handle_target_action(redis_client, agent_id, content, False)
            else:
                logger.debug(
                    "Ignoring unhandled message type=%s for agent=%s",
                    msg_type,
                    agent_id,
                )
        except Exception as e:
            logger.error("Error polling queue for agent %s: %s", agent_id, e)


def build_status_data(
    redis_client: Any, agent_id: str, agent_index: int
) -> Optional[Dict[str, Any]]:
    """
    Read agent position from Redis and build status data.

    Args:
        redis_client: Redis client instance
        agent_id: Agent namespace
        agent_index: Numeric index for report_id

    Returns:
        Dict with status fields, or None if no position available
    """
    try:
        raw = redis_client.get(f"{agent_id}_global_position")
        if not raw:
            return None
        position = (
            json.loads(raw) if isinstance(raw, str) else json.loads(raw.decode("utf-8"))
        )
        if not position:
            return None

        lat = position.get("latitude", 0.0)
        lon = position.get("longitude", 0.0)
        alt = position.get("altitude", 0.0)

        if lat == 0.0 and lon == 0.0:
            return None

        return {
            "report_id": str(agent_index),
            "x": lat,
            "y": lon,
            "z": alt,
            "source_adapter": "ae",
        }
    except Exception as e:
        logger.error("Error building status for agent %s: %s", agent_id, e)
        return None


def get_confirmed_detections(redis_client: Any, agent_id: str) -> List[Dict[str, Any]]:
    """
    Read detections from Redis and return only those with confirmed target IDs.

    Args:
        redis_client: Redis client instance
        agent_id: Agent namespace

    Returns:
        List of detection dicts that are confirmed
    """
    try:
        raw_targets = redis_client.get(f"{agent_id}_confirmed_targets")
        if not raw_targets:
            return []
        confirmed_targets = (
            json.loads(raw_targets)
            if isinstance(raw_targets, str)
            else json.loads(raw_targets.decode("utf-8"))
        )
        if not isinstance(confirmed_targets, list) or len(confirmed_targets) == 0:
            return []

        raw_detections = redis_client.get(f"{agent_id}_detections")
        if not raw_detections:
            return []
        detections_data = (
            json.loads(raw_detections)
            if isinstance(raw_detections, str)
            else json.loads(raw_detections.decode("utf-8"))
        )
        if not isinstance(detections_data, dict):
            return []

        agent_detections = detections_data.get(agent_id, {})
        if not isinstance(agent_detections, dict):
            return []

        result = []
        for track_id in confirmed_targets:
            detection = agent_detections.get(track_id)
            if detection and isinstance(detection, dict):
                result.append(detection)
        return result
    except Exception as e:
        logger.error("Error getting confirmed detections for agent %s: %s", agent_id, e)
        return []
