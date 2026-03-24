"""Base class for data type handlers."""

import logging
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)


class BaseDataHandler(ABC):
    """
    Base class for data type handlers.

    Each handler manages a specific data type (battery, GPS health, etc.)
    and defines its structure, update rate, and update logic.
    """

    def __init__(self, initial_data: Optional[Dict[str, Any]] = None):
        """
        Initialize the data handler.

        Args:
            initial_data: Initial data value from initial_state.json
        """
        self.initial_data = initial_data or {}
        self._last_update_time: Optional[float] = None

    @property
    @abstractmethod
    def data_type(self) -> str:
        """
        Return the data type key (e.g., 'soc', 'gps_health', 'agent_status').
        This is used as the Redis key suffix: {agent_id}_{data_type}
        """
        pass

    @property
    @abstractmethod
    def update_rate_hz(self) -> float:
        """
        Return the update rate in Hz (updates per second).
        Example: 1.0 = once per second, 0.1 = once per 10 seconds
        """
        pass

    @property
    @abstractmethod
    def data_structure(self) -> Dict[str, Any]:
        """
        Return the expected data structure as a template/example.
        Used for documentation and validation.

        Returns:
            Dictionary showing the structure with example values
        """
        pass

    def should_update(self, current_time: float) -> bool:
        """
        Check if enough time has passed since last update.

        Args:
            current_time: Current time in seconds

        Returns:
            True if update should occur, False otherwise
        """
        if self._last_update_time is None:
            return True

        time_since_last = current_time - self._last_update_time
        update_interval = 1.0 / self.update_rate_hz
        return time_since_last >= update_interval

    @abstractmethod
    def generate_update(
        self,
        agent_id: str,
        current_time: float,
        current_state: Dict[str, Any],
        elapsed_time: float,
    ) -> Dict[str, Any]:
        """
        Generate the next data update.

        Args:
            agent_id: The agent ID
            current_time: Current time in seconds
            current_state: Current state dictionary for this agent
            elapsed_time: Time elapsed since plan start (seconds)

        Returns:
            Dictionary with updated data matching data_structure
        """
        pass

    def initialize(self, agent_id: str, initial_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Initialize data from initial_state.json.
        Can be overridden to transform initial data.

        Args:
            agent_id: The agent ID
            initial_data: Initial data from initial_state.json

        Returns:
            Initialized data dictionary
        """
        return initial_data.copy() if initial_data else {}

    def mark_updated(self, current_time: float) -> None:
        """Mark that an update was performed at this time."""
        self._last_update_time = current_time
