"""Data handlers registry and manager."""

import logging
from typing import Any, Dict, List, Optional

from .agent_status_handler import AgentStatusHandler
from .base_handler import BaseDataHandler
from .battery_handler import BatteryHandler
from .beams_endpoints_handler import BeamsEndpointsHandler
from .fov_handler import FOVHandler
from .gps_health_handler import GPSHealthHandler
from .silvus_handler import SilvusHandler

logger = logging.getLogger(__name__)


class DataHandlerRegistry:
    """
    Registry and manager for all data type handlers.

    Orchestrates updates from multiple handlers based on their update rates.
    When profile_manager and redis_client are provided, handlers use the
    active injection profile from Redis (e.g. set by a future GUI) to choose
    preset values for GPS, battery, Silvus, and connection.
    """

    def __init__(
        self,
        initial_state: Dict[str, Any],
        profile_manager: Any = None,
        redis_client: Any = None,
    ):
        """
        Initialize the data handler registry.

        Args:
            initial_state: Initial state from initial_state.json
            profile_manager: Optional; when set, handlers use Redis profile for preset values
            redis_client: Optional; used with profile_manager to read sandbox:injection_profile
        """
        self.initial_state = initial_state
        self._profile_manager = profile_manager
        self._redis_client = redis_client
        self._agent_handlers: Dict[str, Dict[str, BaseDataHandler]] = {}
        self._silvus_handler: Optional[SilvusHandler] = None
        self._plan_start_time: Optional[float] = None

        agents = initial_state.get("agents", {})
        for agent_id, agent_data in agents.items():
            self._agent_handlers[agent_id] = {}

            if "soc" in agent_data or (
                "agent_status" in agent_data and "soc" in agent_data["agent_status"]
            ):
                soc_data = agent_data.get("soc") or agent_data.get(
                    "agent_status", {}
                ).get("soc", {})
                self._agent_handlers[agent_id]["soc"] = BatteryHandler(
                    initial_data=soc_data,
                    profile_manager=profile_manager,
                    redis_client=redis_client,
                )

            if "gps_health" in agent_data or (
                "agent_status" in agent_data
                and "gps_health" in agent_data["agent_status"]
            ):
                gps_data = agent_data.get("gps_health") or agent_data.get(
                    "agent_status", {}
                ).get("gps_health", {})
                self._agent_handlers[agent_id]["gps_health"] = GPSHealthHandler(
                    initial_data=gps_data,
                    profile_manager=profile_manager,
                    redis_client=redis_client,
                )

            if "agent_status" in agent_data:
                self._agent_handlers[agent_id]["agent_status"] = AgentStatusHandler(
                    initial_data=agent_data["agent_status"],
                    profile_manager=profile_manager,
                    redis_client=redis_client,
                )

            if "fov_configuration" in agent_data:
                self._agent_handlers[agent_id]["fov_configuration"] = FOVHandler(
                    initial_data=agent_data["fov_configuration"],
                    redis_client=redis_client,
                )
                self._agent_handlers[agent_id]["beams_endpoints"] = (
                    BeamsEndpointsHandler(
                        redis_client=redis_client,
                    )
                )

        silvus_data = initial_state.get("silvus", {})
        if silvus_data:
            self._silvus_handler = SilvusHandler(
                initial_data=silvus_data,
                profile_manager=profile_manager,
                redis_client=redis_client,
            )

        logger.info(
            f"Initialized data handlers: {len(self._agent_handlers)} agents, "
            f"silvus={'yes' if self._silvus_handler else 'no'}"
        )

    def start(self, start_time: float) -> None:
        """
        Mark the start of plan execution.

        Args:
            start_time: Plan start time in seconds
        """
        self._plan_start_time = start_time

    def get_all_handlers(self) -> List[BaseDataHandler]:
        """
        Get all registered handlers (for iteration).

        Returns:
            List of all handlers
        """
        handlers = []
        for agent_handlers in self._agent_handlers.values():
            handlers.extend(agent_handlers.values())
        if self._silvus_handler:
            handlers.append(self._silvus_handler)
        return handlers

    def get_agent_handlers(self, agent_id: str) -> Dict[str, BaseDataHandler]:
        """
        Get handlers for a specific agent.

        Args:
            agent_id: The agent ID

        Returns:
            Dictionary of data_type -> handler
        """
        return self._agent_handlers.get(agent_id, {})

    def generate_updates(
        self,
        current_time: float,
        current_state: Dict[str, Dict[str, Any]],
    ) -> Dict[str, Any]:
        """
        Generate updates from all handlers that are due.

        Args:
            current_time: Current time in seconds
            current_state: Current state dictionary (agent_id -> {data_type -> data})

        Returns:
            Dictionary with updates:
            {
                "agents": {
                    agent_id: {
                        data_type: updated_data
                    }
                },
                "silvus": updated_silvus_data or None
            }
        """
        updates = {"agents": {}, "silvus": None}

        if self._plan_start_time is None:
            self._plan_start_time = current_time

        elapsed_time = current_time - self._plan_start_time

        # Generate updates for each agent
        for agent_id, handlers in self._agent_handlers.items():
            agent_updates = {}
            agent_current_state = current_state.get(agent_id, {}).copy()

            for data_type, handler in handlers.items():
                if handler.should_update(current_time):
                    try:
                        update_data = handler.generate_update(
                            agent_id=agent_id,
                            current_time=current_time,
                            current_state=agent_current_state,
                            elapsed_time=elapsed_time,
                        )
                        agent_updates[data_type] = update_data
                        if update_data is None:
                            agent_current_state.pop(data_type, None)
                        else:
                            agent_current_state[data_type] = update_data
                        handler.mark_updated(current_time)
                    except Exception as e:
                        logger.error(
                            f"Error generating {data_type} update for {agent_id}: {e}",
                            exc_info=True,
                        )

            if agent_updates:
                updates["agents"][agent_id] = agent_updates

        if self._silvus_handler and self._silvus_handler.should_update(current_time):
            try:
                silvus_update = self._silvus_handler.generate_update(
                    agent_id="",
                    current_time=current_time,
                    current_state={},
                    elapsed_time=elapsed_time,
                )
                updates["silvus"] = silvus_update
                self._silvus_handler.mark_updated(current_time)
            except Exception as e:
                logger.error(f"Error generating Silvus update: {e}", exc_info=True)

        return updates

    def get_handler_info(self) -> Dict[str, Any]:
        """
        Get information about all registered handlers (for debugging/documentation).

        Returns:
            Dictionary with handler information
        """
        info = {
            "agents": {},
            "silvus": None,
        }

        for agent_id, handlers in self._agent_handlers.items():
            info["agents"][agent_id] = {}
            for data_type, handler in handlers.items():
                info["agents"][agent_id][data_type] = {
                    "update_rate_hz": handler.update_rate_hz,
                    "data_structure": handler.data_structure,
                }

        if self._silvus_handler:
            info["silvus"] = {
                "update_rate_hz": self._silvus_handler.update_rate_hz,
                "data_structure": self._silvus_handler.data_structure,
            }

        return info
