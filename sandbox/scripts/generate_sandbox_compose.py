#!/usr/bin/env python3
"""
Generate docker-compose.yml for the sandbox from version_configuration.json.

This script reads sandbox/config/version_configuration.json and generates:
1. docker-compose.yml with all environment variables baked as concrete values
2. .env file with deployment variable defaults

All configuration-driven environment variables are resolved and written as
concrete values into docker-compose.yml.  Only deployment/runtime variables
(image names, ports, display) remain as ${VAR:-default} placeholders.

The Version Manager and local start scripts call this with --override flags
to inject launch-time values (scenario, tutorial mode, home position) before
running docker compose up.

Usage:
    python generate_sandbox_compose.py
    python generate_sandbox_compose.py --override SCENARIO=basic_single_uav
    python generate_sandbox_compose.py --override TUTORIAL_MODE=true --override SCENARIO=basic_single_uav
    python generate_sandbox_compose.py --sandbox-dir /app/sandbox
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

SCRIPT_DIR = Path(__file__).parent
SANDBOX_DIR = SCRIPT_DIR.parent
CONFIG_PATH = SANDBOX_DIR / "config" / "version_configuration.json"
COMPOSE_OUTPUT = SANDBOX_DIR / "docker-compose.yml"
ENV_OUTPUT = SANDBOX_DIR / ".env"


def load_config(config_path: Optional[Path] = None) -> Dict[str, Any]:
    """Load the version configuration file."""
    path = config_path or CONFIG_PATH
    if not path.exists():
        print(f"Error: Config file not found: {path}")
        sys.exit(1)

    with open(path, "r") as f:
        return json.load(f)


class VariableResolver:
    """
    Resolves environment variables from configuration.

    Supports runtime overrides that are applied before reference resolution,
    so referenced variables (e.g. REACT_APP_TUTORIAL_MODE -> TUTORIAL_MODE)
    correctly pick up overridden values.
    """

    def __init__(
        self,
        config: Dict[str, Any],
        overrides: Optional[Dict[str, str]] = None,
    ):
        self.config = config
        self.overrides = overrides or {}
        self.resolved_vars: Dict[str, str] = {}
        self._collect_and_resolve_variables()

    def _collect_and_resolve_variables(self):
        if "environment_variables" not in self.config:
            return

        for category in self.config["environment_variables"].values():
            if "variables" not in category:
                continue
            for var_name, var_def in category["variables"].items():
                value = var_def.get("default")
                if value is not None:
                    if var_def.get("type") == "object" and isinstance(value, dict):
                        value = json.dumps(value, separators=(",", ":"))
                    elif isinstance(value, bool):
                        value = str(value).lower()
                    else:
                        value = str(value)
                    self.resolved_vars[var_name] = value

        for key, value in self.overrides.items():
            self.resolved_vars[key] = value

        for category in self.config["environment_variables"].values():
            if "variables" not in category:
                continue
            for var_name, var_def in category["variables"].items():
                if var_def.get("reference"):
                    ref_name = var_def["reference"]
                    if ref_name in self.resolved_vars:
                        self.resolved_vars[var_name] = self.resolved_vars[ref_name]

        self._handle_react_app_variables()

    def _handle_react_app_variables(self):
        """
        For every variable whose services list includes gcs_fe and that
        doesn't already start with REACT_APP_, create a REACT_APP_ prefixed
        copy so the frontend can read it at runtime.
        """
        if "environment_variables" not in self.config:
            return

        for category in self.config["environment_variables"].values():
            if "variables" not in category:
                continue
            for var_name, var_def in category["variables"].items():
                if var_name in self.resolved_vars:
                    services = var_def.get("services", [])
                    if "gcs_fe" not in services:
                        continue
                    if not var_name.startswith("REACT_APP_"):
                        react_var = f"REACT_APP_{var_name}"
                        if react_var not in self.resolved_vars:
                            self.resolved_vars[react_var] = self.resolved_vars[var_name]

    def get_variables_for_service(self, service: str) -> Dict[str, str]:
        """Get environment variables for a specific service."""
        env_vars = {}
        if "environment_variables" not in self.config:
            return env_vars

        for category in self.config["environment_variables"].values():
            if "variables" not in category:
                continue
            for var_name, var_def in category["variables"].items():
                services = var_def.get("services", [])
                if service in services and var_name in self.resolved_vars:
                    env_vars[var_name] = self.resolved_vars[var_name]

        return env_vars

    def get_react_app_variables(self) -> Dict[str, str]:
        """Get all REACT_APP_* variables for frontend."""
        return {
            k: v for k, v in self.resolved_vars.items() if k.startswith("REACT_APP_")
        }

    def get_all_variables(self) -> Dict[str, str]:
        """Get all resolved variables."""
        return self.resolved_vars.copy()


RUNTIME_OVERRIDABLE_VARS = {
    "SCENARIO",
    "TUTORIAL_MODE",
    "REACT_APP_TUTORIAL_MODE",
    "REACT_APP_DEFAULT_HOME_POSITION",
}


def generate_compose(
    config: Dict[str, Any],
    overrides: Optional[Dict[str, str]] = None,
) -> str:
    """
    Generate docker-compose.yml content.

    Most configuration-driven variables are baked as concrete values.
    Runtime-overridable variables and deployment variables use
    ${VAR:-default} placeholders so they can be set via environment
    at launch time without rewriting the compose file.
    """
    resolver = VariableResolver(config, overrides=overrides)

    sandbox_vars = resolver.get_variables_for_service("sandbox")
    gcs_be_vars = resolver.get_variables_for_service("gcs_be")
    gcs_fe_vars = resolver.get_variables_for_service("gcs_fe")
    sandbox_node_vars = resolver.get_variables_for_service("sandbox_node")
    react_vars = resolver.get_react_app_variables()

    merged_vars = {
        **sandbox_vars,
        **gcs_be_vars,
        **gcs_fe_vars,
        **react_vars,
    }

    environment: Dict[str, str] = {}
    environment["REDIS_BIND_ADDRESS"] = "0.0.0.0"

    for key, value in merged_vars.items():
        if key in RUNTIME_OVERRIDABLE_VARS:
            environment[key] = f"${{{key}:-{value}}}"
        else:
            environment[key] = value

    environment["DISPLAY"] = "${DISPLAY:-:0}"

    sandbox_node_environment = {
        "REDIS_HOST": "localhost",
        "REDIS_PORT": "6379",
        "AGENT_IDS": "uav1",
        **sandbox_node_vars,
    }

    compose = {
        "services": {
            "sandbox": {
                "image": "${SANDBOX_IMAGE:-eaglegcs-sandbox:latest}",
                "build": {"context": "..", "dockerfile": "sandbox/Dockerfile"},
                "container_name": "eaglegcs-sandbox",
                "restart": "unless-stopped",
                "ports": [
                    "${FE_PORT:-3001}:3001",
                    "${GUI_WEB_PORT:-3002}:3002",
                    "${WS_PORT:-8765}:8765",
                    "${REDIS_PORT:-6379}:6379",
                ],
                "environment": environment,
                "volumes": [
                    "${SANDBOX_HOST_DIR:-.}/scenarios:/app/scenarios:ro",
                    "${SANDBOX_HOST_DIR:-.}/config:/app/config:ro",
                    "/tmp/.X11-unix:/tmp/.X11-unix",
                ],
            },
            "sandbox_node": {
                "image": "${SANDBOX_NODE_IMAGE:-eaglegcs-sandbox-node:latest}",
                "build": {
                    "context": "..",
                    "dockerfile": "sandbox/Dockerfile.sandbox_node",
                },
                "container_name": "eaglegcs-sandbox-node",
                "restart": "unless-stopped",
                "network_mode": "host",
                "depends_on": ["sandbox"],
                "environment": sandbox_node_environment,
            },
        }
    }

    header = """# Generated from version_configuration.json
# Do not edit manually - run: python scripts/generate_sandbox_compose.py
#
# All config-driven environment variables are baked as concrete values.
# Only deployment variables (images, ports, display) use ${VAR:-default}.

"""
    yaml_str = yaml.dump(
        compose,
        default_flow_style=False,
        sort_keys=False,
        default_style=None,
    )
    return header + yaml_str


def generate_env_file(config: Dict[str, Any]) -> str:
    """
    Generate .env file with deployment variable defaults.

    Config-driven variables are baked into docker-compose.yml by the
    generator, so the .env file only needs deployment/runtime defaults.
    """
    lines = [
        "# Generated from version_configuration.json",
        "# Deployment defaults - config variables are baked into docker-compose.yml",
        "",
        "# Image names (Version Manager or CI overrides these at launch)",
        "# SANDBOX_IMAGE=eaglegcs-sandbox:latest",
        "# SANDBOX_NODE_IMAGE=eaglegcs-sandbox-node:latest",
        "",
        "# Host directory for scenarios/config volume mounts",
        "# SANDBOX_HOST_DIR=.",
        "",
        "# Port overrides (defaults match docker-compose.yml)",
        "# FE_PORT=3001",
        "# GUI_WEB_PORT=3002",
        "# WS_PORT=8765",
    ]
    return "\n".join(lines) + "\n"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate sandbox docker-compose.yml from version_configuration.json"
    )
    parser.add_argument(
        "--override",
        action="append",
        metavar="KEY=VALUE",
        help="Override a config variable (repeatable)",
    )
    parser.add_argument(
        "--sandbox-dir",
        type=Path,
        default=None,
        help="Path to the sandbox directory (default: auto-detect from script location)",
    )
    return parser.parse_args()


def main():
    args = parse_args()

    sandbox_dir = args.sandbox_dir or SANDBOX_DIR
    config_path = sandbox_dir / "config" / "version_configuration.json"
    compose_output = sandbox_dir / "docker-compose.yml"
    env_output = sandbox_dir / ".env"

    overrides: Dict[str, str] = {}
    if args.override:
        for item in args.override:
            if "=" not in item:
                print(f"Error: override must be KEY=VALUE, got: {item}")
                sys.exit(1)
            key, value = item.split("=", 1)
            overrides[key] = value

    print("Generating sandbox configuration from version_configuration.json...")
    if overrides:
        print(f"  Overrides: {overrides}")

    config = load_config(config_path)

    compose_content = generate_compose(config, overrides=overrides)
    with open(compose_output, "w") as f:
        f.write(compose_content)
    print(f"  Generated: {compose_output}")

    env_content = generate_env_file(config)
    with open(env_output, "w") as f:
        f.write(env_content)
    print(f"  Generated: {env_output}")

    resolver = VariableResolver(config, overrides=overrides)
    print("\nEnvironment variables configured:")
    for service in ["sandbox", "gcs_be", "gcs_fe", "sandbox_node"]:
        svc_vars = resolver.get_variables_for_service(service)
        print(f"  {service}: {len(svc_vars)} variables")

    react_vars = resolver.get_react_app_variables()
    print(f"  REACT_APP_* (runtime): {len(react_vars)} variables")

    print("\nDone!")


if __name__ == "__main__":
    main()
