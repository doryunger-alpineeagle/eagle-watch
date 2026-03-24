#!/usr/bin/env python3
"""
Generate Docker Compose for Eagle Watch from config/version_configuration.json.

Layouts:
  monolith (default) — single eaglewatch image (in-container Redis + gcs_be + gcs_fe via
    supervisord; see Dockerfile.eaglewatch).
  split — gcs_be + gcs_fe only. Redis is not defined here: point REDIS_HOST / REDIS_PORT
    at Redis from EagleGCS POC, sandbox, or another stack (e.g. via .env).

Docker builds for the backend expect repo-root whl/gcs_shared_utils-*.whl (same as
Dockerfile.eaglewatch and gcs_be/Dockerfile).

Run from repository root (or paths are resolved relative to this script).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = REPO_ROOT / "config" / "version_configuration.json"
WHL_GLOB = "gcs_shared_utils-*.whl"


def ensure_shared_utils_wheel() -> None:
    """Warn if the wheel required by gcs_be / Dockerfile.eaglewatch is missing."""
    whl_dir = REPO_ROOT / "whl"
    if not whl_dir.is_dir():
        print(
            "Warning: whl/ directory missing; image builds need " f"whl/{WHL_GLOB}",
            file=sys.stderr,
        )
        return
    if not list(whl_dir.glob(WHL_GLOB)):
        print(
            f"Warning: no whl/{WHL_GLOB} found; docker build for gcs_be / eaglewatch will fail.",
            file=sys.stderr,
        )


def matches_version_pattern(version: str, pattern: str) -> bool:
    if pattern == "*":
        return True
    if pattern.startswith("*"):
        return version.endswith(pattern[1:])
    if pattern.endswith("*"):
        return version.startswith(pattern[:-1])
    return version == pattern


def load_config(path: Path) -> Dict[str, Any]:
    try:
        with open(path, "r", encoding="utf-8") as f:
            config = json.load(f)
    except FileNotFoundError:
        print(f"Error: Configuration file not found: {path}", file=sys.stderr)
        sys.exit(1)
    except json.JSONDecodeError as e:
        print(f"Error: Invalid JSON in {path}: {e}", file=sys.stderr)
        sys.exit(1)

    for key in ("versions", "environment_variables"):
        if key not in config:
            print(f"Error: Missing required key in config: {key}", file=sys.stderr)
            sys.exit(1)
    return config


def get_version_modules(config: Dict, version: str) -> Set[str]:
    if version not in config["versions"]:
        print(f"Error: Version '{version}' not found in configuration", file=sys.stderr)
        sys.exit(1)

    module_groups = list(config["versions"][version].get("modules", []))

    if "conditional_modules" in config:
        for module_name, module_config in config["conditional_modules"].items():
            patterns = module_config.get("versions", [])
            if any(matches_version_pattern(version, p) for p in patterns):
                if module_name not in module_groups:
                    module_groups.append(module_name)
                    desc = module_config.get("description", module_name)
                    print(f"  Adding conditional module '{module_name}': {desc}")

    services: Set[str] = set()
    for group in module_groups:
        if group in config.get("modules", {}):
            services.update(config["modules"][group])
        else:
            print(f"Warning: Module group '{group}' not found in configuration")
    return services


def format_camera_config_for_env(camera_config: Dict) -> str:
    if "drones" not in camera_config:
        print(f"Warning: Camera config missing 'drones' key: {camera_config}")
    return json.dumps(camera_config, separators=(",", ":"))


class VariableResolver:
    """Resolve environment_variables from version_configuration.json for a version."""

    def __init__(self, config: Dict, version: str):
        self.config = config
        self.version = version
        self.resolved_vars: Dict[str, str] = {}
        self._collect_and_resolve_variables()

    def _collect_and_resolve_variables(self) -> None:
        for key, value in os.environ.items():
            self.resolved_vars[key] = value

        for category in self.config.get("environment_variables", {}).values():
            for var_name, var_def in category.get("variables", {}).items():
                if "versions" in var_def:
                    if not any(
                        matches_version_pattern(self.version, p)
                        for p in var_def["versions"]
                    ):
                        continue

                value = None
                default_value = var_def.get("default")
                if (
                    "override_values" in var_def
                    and self.version in var_def["override_values"]
                ):
                    value = var_def["override_values"][self.version]
                elif default_value is not None:
                    value = default_value

                if value is None:
                    continue

                if var_def.get("type") == "object" and isinstance(value, dict):
                    if var_name == "CAMERA_CONFIG":
                        value = format_camera_config_for_env(value)
                    else:
                        value = json.dumps(value, separators=(",", ":"))
                    self.resolved_vars[var_name] = value
                elif isinstance(value, bool):
                    self.resolved_vars[var_name] = str(value).lower()
                else:
                    s = str(value)
                    if s.strip():
                        original = s
                        var_pattern = re.compile(r"\${([A-Za-z0-9_]+)}")
                        for var in var_pattern.findall(s):
                            if var in self.resolved_vars and self.resolved_vars[var]:
                                s = s.replace(f"${{{var}}}", self.resolved_vars[var])
                        if (s == original and "${" in s) or not s.strip():
                            if default_value is not None:
                                s = str(default_value)
                        self.resolved_vars[var_name] = s

        self._resolve_remaining_variables()
        self._handle_react_app_variables()

    def _resolve_remaining_variables(self) -> None:
        var_pattern = re.compile(r"\${([A-Za-z0-9_]+)}")
        for _ in range(10):
            changed = False
            for var_name, value in list(self.resolved_vars.items()):
                if not isinstance(value, str):
                    continue
                for var in var_pattern.findall(value):
                    if var in self.resolved_vars:
                        new_val = value.replace(f"${{{var}}}", self.resolved_vars[var])
                        if new_val != value:
                            self.resolved_vars[var_name] = new_val
                            value = new_val
                            changed = True
            if not changed:
                break

    def _handle_react_app_variables(self) -> None:
        for category in self.config.get("environment_variables", {}).values():
            for var_name in category.get("variables", {}).keys():
                if var_name in self.resolved_vars and not var_name.startswith(
                    "REACT_APP_"
                ):
                    self.resolved_vars[f"REACT_APP_{var_name}"] = self.resolved_vars[
                        var_name
                    ]

    def substitute_variables(self, text: str) -> Optional[str]:
        if not text:
            return None
        result = text
        var_pattern = re.compile(r"\${([A-Za-z0-9_]+)}")
        for var in var_pattern.findall(result):
            if var in self.resolved_vars:
                result = result.replace(f"${{{var}}}", self.resolved_vars[var])
            elif var.lower() in self.resolved_vars:
                result = result.replace(f"${{{var}}}", self.resolved_vars[var.lower()])
        return result if result.strip() else None


def env_for_logical_services(
    config: Dict,
    version: str,
    resolver: VariableResolver,
    logical_services: Set[str],
) -> Dict[str, str]:
    """Variables whose `services` list intersects logical_services (e.g. gcs_be, gcs_fe)."""
    out: Dict[str, str] = {}
    for category in config.get("environment_variables", {}).values():
        for var_name, var_def in category.get("variables", {}).items():
            svcs = var_def.get("services")
            if not svcs or not logical_services.intersection(svcs):
                continue
            if var_name in resolver.resolved_vars:
                out[var_name] = resolver.resolved_vars[var_name]
    return out


def react_env_for_gcs_fe(resolver: VariableResolver, config: Dict) -> Dict[str, str]:
    react: Dict[str, str] = {}
    for category in config.get("environment_variables", {}).values():
        for var_name, var_def in category.get("variables", {}).items():
            if not var_name.startswith("REACT_APP_"):
                continue
            svcs = var_def.get("services", [])
            if "gcs_fe" not in svcs:
                continue
            if var_name in resolver.resolved_vars:
                react[var_name] = resolver.resolved_vars[var_name]
    if "CAMERA_CONFIG" in resolver.resolved_vars:
        react["REACT_APP_CAMERA_CONFIG"] = resolver.resolved_vars["CAMERA_CONFIG"]
    return react


def collect_volume_strings(
    config: Dict,
    version: str,
    resolver: VariableResolver,
    logical_services: Set[str],
) -> List[str]:
    if "volumes" not in config:
        return []
    result: List[str] = []
    for volume_path, volume_config in config["volumes"].items():
        svcs = volume_config.get("services", [])
        if not logical_services.intersection(svcs):
            continue
        if "versions" in volume_config:
            if not any(
                matches_version_pattern(version, p) for p in volume_config["versions"]
            ):
                continue
        if ":" not in volume_path:
            substituted = resolver.substitute_variables(volume_path)
            if substituted and "${" not in substituted:
                result.append(substituted)
            continue
        source, target = volume_path.split(":", 1)
        sub_s = resolver.substitute_variables(source)
        sub_t = resolver.substitute_variables(target)
        if sub_s and sub_t and "${" not in sub_s and "${" not in sub_t:
            result.append(f"{sub_s}:{sub_t}")
    return result


def base_version_env(config: Dict, version: str) -> Dict[str, str]:
    module_groups = config["versions"][version].get("modules", [])
    modules_str = ",".join(module_groups) if module_groups else ""
    return {
        "EAGLEGCS_VERSION": version,
        "EAGLEGCS_MODULES": modules_str,
        "REACT_APP_EAGLEGCS_VERSION": version,
        "REACT_APP_EAGLEGCS_MODULES": modules_str,
    }


def build_monolith_compose(
    config: Dict,
    version: str,
    resolver: VariableResolver,
) -> Dict[str, Any]:
    logical = {"gcs_be", "gcs_fe"}
    merged_env = {
        **base_version_env(config, version),
        **env_for_logical_services(config, version, resolver, logical),
        **react_env_for_gcs_fe(resolver, config),
        "REDIS_HOST": "127.0.0.1",
        "REDIS_PORT": "6379",
        "REDIS_BIND_ADDRESS": "127.0.0.1",
    }

    service: Dict[str, Any] = {
        "build": {"context": ".", "dockerfile": "Dockerfile.eaglewatch"},
        "image": "${EAGLEWATCH_IMAGE:-eaglewatch:latest}",
        "container_name": "eaglewatch",
        "ports": [
            "${EAGLEWATCH_FE_PORT:-3001}:3001",
            "${EAGLEWATCH_BE_PORT:-8765}:8765",
        ],
        "environment": merged_env,
        "restart": "unless-stopped",
    }

    vols = collect_volume_strings(config, version, resolver, logical)
    if vols:
        service["volumes"] = vols

    return {
        "name": "eaglewatch",
        "services": {"eaglewatch": service},
    }


def build_split_compose(
    config: Dict,
    version: str,
    resolver: VariableResolver,
) -> Dict[str, Any]:
    base = base_version_env(config, version)
    be_env = {
        **base,
        **env_for_logical_services(config, version, resolver, {"gcs_be"}),
    }
    # Redis is outside this compose file (EagleGCS POC / sandbox). JSON defaults
    # REDIS_HOST to localhost, which is wrong inside a container; always pass through
    # Compose so REDIS_HOST / REDIS_PORT come from .env or the shell.
    be_env["REDIS_HOST"] = "${REDIS_HOST:-host.docker.internal}"
    be_env["REDIS_PORT"] = "${REDIS_PORT:-6379}"
    fe_env = {
        **base,
        **env_for_logical_services(config, version, resolver, {"gcs_fe"}),
        **react_env_for_gcs_fe(resolver, config),
    }

    gcs_be: Dict[str, Any] = {
        "build": {"context": ".", "dockerfile": "gcs_be/Dockerfile"},
        "extra_hosts": ["host.docker.internal:host-gateway"],
        "ports": ["${EAGLEWATCH_BE_PORT:-8765}:8765"],
        "environment": be_env,
        "restart": "unless-stopped",
    }
    be_vols = collect_volume_strings(config, version, resolver, {"gcs_be"})
    if be_vols:
        gcs_be["volumes"] = be_vols

    gcs_fe: Dict[str, Any] = {
        "build": {"context": "./gcs_fe", "dockerfile": "Dockerfile"},
        "depends_on": ["gcs_be"],
        "ports": ["${EAGLEWATCH_FE_PORT:-3001}:3001"],
        "environment": fe_env,
        "restart": "unless-stopped",
    }
    fe_vols = collect_volume_strings(config, version, resolver, {"gcs_fe"})
    if fe_vols:
        gcs_fe["volumes"] = fe_vols

    return {
        "name": "eaglewatch",
        "services": {
            "gcs_be": gcs_be,
            "gcs_fe": gcs_fe,
        },
    }


def write_compose(compose: Dict[str, Any], output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)

    def clean_dict(d: Any, parent_key: Optional[str] = None) -> Any:
        if isinstance(d, dict):
            cleaned: Dict[str, Any] = {}
            for k, v in d.items():
                if parent_key == "volumes" and (v is None or v == {}):
                    cleaned[k] = {}
                elif parent_key == "environment" and v == "":
                    cleaned[k] = ""
                elif v is not None and v != "":
                    cleaned[k] = clean_dict(v, k)
            return cleaned
        if isinstance(d, list):
            return [clean_dict(x, parent_key) for x in d if x is not None and x != ""]
        return d

    cleaned = clean_dict(compose)
    for name, svc in cleaned.get("services", {}).items():
        if "image" not in svc and "build" not in svc:
            raise ValueError(f"Service {name} must have image or build")

    yaml_str = yaml.dump(
        cleaned,
        default_flow_style=False,
        sort_keys=False,
        default_style=None,
        width=16384,
    )
    output_path.write_text(yaml_str, encoding="utf-8")
    print(f"Wrote {output_path}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate Eagle Watch Docker Compose from version configuration."
    )
    parser.add_argument(
        "version",
        help="Version key in config/version_configuration.json (e.g. local, vanaheim)",
    )
    parser.add_argument(
        "--layout",
        choices=("monolith", "split"),
        default="monolith",
        help=(
            "monolith: single eaglewatch container (bundled Redis in image); "
            "split: gcs_be + gcs_fe only, Redis via REDIS_HOST (e.g. EagleGCS POC)"
        ),
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        help="Output file (default: docker-compose.<version>.yml in repo root)",
    )
    args = parser.parse_args()

    os.chdir(REPO_ROOT)
    ensure_shared_utils_wheel()
    config = load_config(CONFIG_PATH)
    extra = get_version_modules(config, args.version)
    if extra:
        print(f"Module-derived services for '{args.version}' (informative only):")
        for s in sorted(extra):
            print(f"  - {s}")

    resolver = VariableResolver(config, args.version)

    if args.layout == "monolith":
        compose = build_monolith_compose(config, args.version, resolver)
    else:
        compose = build_split_compose(config, args.version, resolver)

    out = args.output
    if out is None:
        out = REPO_ROOT / f"docker-compose.{args.version}.yml"
    else:
        out = Path(out).resolve()

    write_compose(compose, out)


if __name__ == "__main__":
    main()
