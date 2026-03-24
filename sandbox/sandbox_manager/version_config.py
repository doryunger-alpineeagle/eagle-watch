"""
Shared version configuration utilities.

Lightweight module for reading version_configuration.json values.
No Redis or heavy dependencies so it can be imported safely from gui_web.
"""

import json
import logging
import os
from pathlib import Path
from typing import Any

logger = logging.getLogger("sandbox_manager.version_config")


def load_version_config() -> dict:
    """Load version configuration from JSON file."""
    config_paths = [
        Path("/app/config/version_configuration.json"),
        Path(__file__).parent.parent / "config" / "version_configuration.json",
        Path("config/version_configuration.json"),
    ]

    for config_path in config_paths:
        if config_path.exists():
            try:
                with open(config_path) as f:
                    return json.load(f)
            except Exception as e:
                logger.warning(f"Failed to load config from {config_path}: {e}")

    return {}


def get_config_default(config: dict, var_name: str, fallback: Any) -> Any:
    """Get default value for a variable from version configuration."""
    env_vars = config.get("environment_variables", {})
    for section in env_vars.values():
        variables = section.get("variables", {})
        if var_name in variables:
            return variables[var_name].get("default", fallback)
    return fallback


def get_scenario_home_positions() -> dict:
    """Return the SCENARIO_HOME_POSITIONS mapping from env or version config."""
    raw = os.getenv("SCENARIO_HOME_POSITIONS")
    if raw:
        try:
            return json.loads(raw)
        except (json.JSONDecodeError, TypeError):
            logger.warning("Could not parse SCENARIO_HOME_POSITIONS env var")

    config = load_version_config()
    return get_config_default(config, "SCENARIO_HOME_POSITIONS", {})
