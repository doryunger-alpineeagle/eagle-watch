"""
Scenario helper for the Version Manager.

Lists available scenarios and resolves home positions from the
mounted scenarios directory and version_configuration.json.
"""

import json
import logging
from pathlib import Path
from typing import Any

import yaml

from config import SANDBOX_CONFIG_DIR, SANDBOX_SCENARIOS_DIR

logger = logging.getLogger(__name__)


def _load_version_config() -> dict:
    """Load version_configuration.json from the mounted config directory."""
    config_path = Path(SANDBOX_CONFIG_DIR) / "version_configuration.json"
    if config_path.exists():
        try:
            with open(config_path) as f:
                return json.load(f)
        except Exception as e:
            logger.warning("Failed to load version config: %s", e)
    return {}


def _get_config_default(config: dict, var_name: str, fallback: Any) -> Any:
    """Get default value for a variable from version configuration."""
    env_vars = config.get("environment_variables", {})
    for section in env_vars.values():
        variables = section.get("variables", {})
        if var_name in variables:
            return variables[var_name].get("default", fallback)
    return fallback


def list_scenarios() -> list[dict]:
    """
    List available scenarios from the mounted scenarios directory.

    Returns list of dicts with name, display_name, description.
    """
    scenarios_dir = Path(SANDBOX_SCENARIOS_DIR)
    if not scenarios_dir.exists():
        logger.warning("Scenarios directory not found: %s", scenarios_dir)
        return []

    results = []
    for entry in sorted(scenarios_dir.iterdir()):
        if not entry.is_dir():
            continue
        scenario_file = entry / "scenario.yaml"
        initial_state_file = entry / "initial_state.json"
        if not initial_state_file.exists():
            continue

        name = entry.name
        display_name = name.replace("_", " ").title()
        description = ""

        if scenario_file.exists():
            try:
                with open(scenario_file) as f:
                    meta = yaml.safe_load(f) or {}
                display_name = meta.get("name", display_name)
                description = meta.get("description", "")
            except Exception:
                pass

        results.append(
            {"name": name, "display_name": display_name, "description": description}
        )

    return results


def get_scenario_home_positions() -> dict:
    """Return the SCENARIO_HOME_POSITIONS mapping from version config."""
    config = _load_version_config()
    return _get_config_default(config, "SCENARIO_HOME_POSITIONS", {})


def get_default_home_position() -> dict:
    """Return the default REACT_APP_DEFAULT_HOME_POSITION from version config."""
    config = _load_version_config()
    return _get_config_default(
        config,
        "REACT_APP_DEFAULT_HOME_POSITION",
        {"latitude": 51.219252, "longitude": -2.154797, "altitude": 102},
    )


def get_home_position_for_scenario(scenario_name: str) -> dict | None:
    """
    Resolve the home position for a given scenario.

    Falls back to the default home position if the scenario isn't found.
    """
    positions = get_scenario_home_positions()
    position = positions.get(scenario_name)
    if position:
        return position
    return get_default_home_position()
