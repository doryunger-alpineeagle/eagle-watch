"""Scenario loader for the sandbox manager."""

import json
import logging
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

logger = logging.getLogger(__name__)


class ScenarioLoader:
    """Loads and validates scenario files."""

    def __init__(self, scenarios_dir: str = "/scenarios"):
        self.scenarios_dir = Path(scenarios_dir)

    def list_scenarios(self) -> list:
        """List all available scenarios."""
        scenarios = []
        if self.scenarios_dir.exists():
            for path in self.scenarios_dir.iterdir():
                if path.is_dir() and (path / "initial_state.json").exists():
                    scenarios.append(path.name)
        return sorted(scenarios)

    def load_scenario(self, scenario_name: str) -> Dict[str, Any]:
        """
        Load a complete scenario.

        Args:
            scenario_name: Name of the scenario folder

        Returns:
            Dictionary with 'metadata', 'initial_state', and 'plan' keys
        """
        scenario_path = self.scenarios_dir / scenario_name

        if not scenario_path.exists():
            raise ValueError(f"Scenario not found: {scenario_name}")

        result = {
            "name": scenario_name,
            "metadata": self._load_metadata(scenario_path),
            "initial_state": self._load_initial_state(scenario_path),
            "plan": self._load_plan(scenario_path),
        }

        logger.info(f"Loaded scenario: {scenario_name}")
        return result

    def _load_metadata(self, scenario_path: Path) -> Dict[str, Any]:
        """Load scenario metadata from scenario.yaml."""
        metadata_file = scenario_path / "scenario.yaml"
        if metadata_file.exists():
            with open(metadata_file, "r") as f:
                return yaml.safe_load(f) or {}
        return {}

    def _load_initial_state(self, scenario_path: Path) -> Dict[str, Any]:
        """Load initial state from initial_state.json."""
        state_file = scenario_path / "initial_state.json"
        if not state_file.exists():
            raise ValueError(f"initial_state.json not found in {scenario_path}")

        with open(state_file, "r") as f:
            state = json.load(f)

        self._validate_initial_state(state)
        return state

    def _load_plan(self, scenario_path: Path) -> Optional[Dict[str, Any]]:
        """
        Load plan from plan.json file.

        Plan is a simpler structure: just an array of commands to execute sequentially.
        """
        plan_file = scenario_path / "plan.json"

        if not plan_file.exists():
            logger.info(f"No plan.json found in {scenario_path}")
            return None

        logger.info(
            f"Loading plan from: {plan_file.name} "
            f"(absolute path: {plan_file.absolute()})"
        )
        with open(plan_file, "r") as f:
            plan = json.load(f)

        self._validate_plan(plan)
        logger.info(
            f"Loaded plan from {plan_file.name}: "
            f"{len(plan.get('commands', []))} commands"
        )
        return plan

    def _validate_plan(self, plan: Dict[str, Any]) -> None:
        """Validate the plan structure."""
        if "commands" not in plan:
            raise ValueError("plan.json must contain 'commands' array")

        if not isinstance(plan["commands"], list):
            raise ValueError("'commands' must be an array")

        for i, command in enumerate(plan["commands"]):
            if not isinstance(command, dict):
                raise ValueError(f"Command {i} must be a dictionary")

            if "type" not in command:
                raise ValueError(f"Command {i} missing 'type' field")

            if "agent_id" not in command:
                raise ValueError(f"Command {i} missing 'agent_id' field")

            if "params" not in command:
                raise ValueError(f"Command {i} missing 'params' field")

            if not isinstance(command["params"], dict):
                raise ValueError(f"Command {i} 'params' must be a dictionary")

        logger.debug(f"Plan validation passed: {len(plan['commands'])} commands")

    def _validate_initial_state(self, state: Dict[str, Any]) -> None:
        """Validate the initial state structure."""
        if not any(key in state for key in ["keys", "hashes", "agents"]):
            raise ValueError(
                "initial_state.json must contain at least one of: keys, hashes, agents"
            )

        if "agents" in state:
            for agent_id, agent_data in state["agents"].items():
                if not isinstance(agent_data, dict):
                    raise ValueError(f"Agent {agent_id} data must be a dictionary")

        logger.debug("Initial state validation passed")
