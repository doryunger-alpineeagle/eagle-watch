#!/usr/bin/env python3

import json
import sys
import shutil
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Set, Tuple

RED = "\033[0;31m"
YELLOW = "\033[1;33m"
GREEN = "\033[0;32m"
NC = "\033[0m"


def print_message(color: str, message: str) -> None:
    """Print a colored message."""
    print(f"{color}{message}{NC}")


def create_backup(config_file: str) -> str:
    """Create a backup of the configuration file."""
    backup_file = f"{config_file}.{datetime.now().strftime('%Y%m%d_%H%M%S')}.bak"
    shutil.copy2(config_file, backup_file)
    return backup_file


def load_config(config_file: str) -> Dict[str, Any]:
    """Load and parse the configuration file."""
    try:
        with open(config_file, "r") as f:
            return json.load(f)
    except FileNotFoundError:
        print_message(RED, f"Error: Configuration file not found at {config_file}")
        sys.exit(1)
    except json.JSONDecodeError:
        print_message(RED, f"Error: Invalid JSON in {config_file}")
        sys.exit(1)


def matches_version_pattern(version: str, pattern: str) -> bool:
    """Check if a version matches a pattern.

    Patterns can be:
    - Exact match (e.g., "local")
    - Wildcard match (e.g., "*")
    - Suffix match (e.g., "*-prod")
    - Prefix match (e.g., "local-*")
    """
    if pattern == "*":
        return True
    if pattern.startswith("*"):
        return version.endswith(pattern[1:])
    if pattern.endswith("*"):
        return version.startswith(pattern[:-1])
    return version == pattern


def is_valid_version_pattern(pattern: str) -> bool:
    """Check if a version pattern is valid.

    Valid patterns are:
    - Exact version names
    - "*" (matches any version)
    - "*-suffix" (matches versions ending with suffix)
    - "prefix-*" (matches versions starting with prefix)
    """
    if pattern == "*":
        return True
    if pattern.startswith("*") or pattern.endswith("*"):
        return pattern.count("*") == 1
    return bool(pattern and not any(c in pattern for c in "*?[]{}"))


def validate_version_exists(config: Dict[str, Any], version: str) -> None:
    """Validate that the version exists in the configuration."""
    if version not in config.get("versions", {}):
        print_message(
            RED, f"Error: Version '{version}' is not defined in configuration"
        )
        print_message(RED, "Valid versions are:")
        for valid_version in config.get("versions", {}).keys():
            print(f"  - {valid_version}")
        sys.exit(1)


def validate_config_structure(config: Dict[str, Any]) -> bool:
    """Validate the structure of the configuration."""
    required_sections = {"versions", "volumes", "environment_variables", "commands"}
    if not all(section in config for section in required_sections):
        missing = required_sections - set(config.keys())
        print_message(RED, f"Error: Missing required sections: {', '.join(missing)}")
        return False
    return True


def validate_version_patterns(config: Dict[str, Any]) -> bool:
    """Validate all version patterns in the configuration."""
    valid_versions = set(config.get("versions", {}).keys())
    has_errors = False

    def validate_patterns_in_object(obj: Dict[str, Any], path: str = "") -> None:
        nonlocal has_errors
        if not isinstance(obj, dict):
            return

        for key, value in obj.items():
            current_path = f"{path}.{key}" if path else key
            if key == "versions":
                if isinstance(value, list):
                    for pattern in value:
                        if not is_valid_version_pattern(pattern):
                            print_message(
                                RED,
                                f"Error: Invalid version pattern '{pattern}' in {current_path}",
                            )
                            has_errors = True
                        elif pattern != "*" and not any(
                            matches_version_pattern(v, pattern) for v in valid_versions
                        ):
                            print_message(
                                YELLOW,
                                f"Warning: Version pattern '{pattern}' in {current_path} doesn't match any valid versions",
                            )
            elif isinstance(value, dict):
                validate_patterns_in_object(value, current_path)
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, dict):
                        validate_patterns_in_object(item, current_path)

    for section in ["volumes", "environment_variables", "commands"]:
        if section in config:
            validate_patterns_in_object(config[section], section)

    return not has_errors


def compare_configs(original: Dict[str, Any], cleaned: Dict[str, Any]) -> List[str]:
    """Compare original and cleaned configs, return list of changes."""
    changes = []

    def compare_objects(
        orig: Dict[str, Any], clean: Dict[str, Any], path: str = ""
    ) -> None:
        for key in set(orig.keys()) | set(clean.keys()):
            current_path = f"{path}.{key}" if path else key
            if key not in orig:
                changes.append(f"Added: {current_path}")
            elif key not in clean:
                changes.append(f"Removed: {current_path}")
            elif isinstance(orig[key], dict) and isinstance(clean[key], dict):
                compare_objects(orig[key], clean[key], current_path)
            elif isinstance(orig[key], list) and isinstance(clean[key], list):
                if set(orig[key]) != set(clean[key]):
                    changes.append(
                        f"Modified: {current_path} (versions: {orig[key]} -> {clean[key]})"
                    )
            elif orig[key] != clean[key]:
                changes.append(
                    f"Modified: {current_path} ({orig[key]} -> {clean[key]})"
                )

    compare_objects(original, cleaned)
    return changes


def clean_version_references(
    config: Dict[str, Any], valid_versions: Set[str]
) -> Tuple[Dict[str, Any], int, List[str]]:
    """
    Clean up invalid version references in the configuration.
    Returns the cleaned config, number of invalid references, and list of changes.
    """
    invalid_refs = 0
    cleaned_config = config.copy()
    changes = []

    def clean_versions_array(versions: List[str], path: str) -> List[str]:
        """Clean an array of versions, keeping only valid ones."""
        nonlocal invalid_refs
        valid_vers = []
        for v in versions:
            if v == "*" or any(
                matches_version_pattern(valid_v, v) for valid_v in valid_versions
            ):
                valid_vers.append(v)
            else:
                invalid_refs += 1
                changes.append(f"Removed invalid version pattern '{v}' from {path}")
        return valid_vers

    def clean_object(obj: Dict[str, Any], path: str = "") -> Dict[str, Any]:
        """Recursively clean version references in an object."""
        if not isinstance(obj, dict):
            return obj

        result = {}
        for key, value in obj.items():
            current_path = f"{path}.{key}" if path else key
            if key == "versions":
                if isinstance(value, list):
                    cleaned_versions = clean_versions_array(value, current_path)
                    if cleaned_versions:
                        result[key] = cleaned_versions
                else:
                    result[key] = value
            elif isinstance(value, dict):
                result[key] = clean_object(value, current_path)
            elif isinstance(value, list):
                result[key] = [
                    clean_object(item, current_path) if isinstance(item, dict) else item
                    for item in value
                ]
            else:
                result[key] = value
        return result

    for section in ["volumes", "environment_variables", "commands"]:
        if section in cleaned_config:
            cleaned_config[section] = clean_object(cleaned_config[section], section)

    return cleaned_config, invalid_refs, changes


def save_config(config: Dict[str, Any], config_file: str) -> None:
    """Save the configuration back to file."""
    with open(config_file, "w") as f:
        json.dump(config, f, indent=2)


def cleanup_backup_files(config_file: str) -> None:
    """Clean up backup files for the given configuration file."""
    config_path = Path(config_file)
    backup_pattern = f"{config_path.name}.*.bak"
    for backup_file in config_path.parent.glob(backup_pattern):
        try:
            backup_file.unlink()
            print_message(GREEN, f"Cleaned up backup file: {backup_file}")
        except Exception as e:
            print_message(
                YELLOW, f"Warning: Could not delete backup file {backup_file}: {e}"
            )


def main():
    """Main function."""
    config_file = "config/version_configuration.json"
    version = sys.argv[1] if len(sys.argv) > 1 else "local"
    dry_run = "--dry-run" in sys.argv

    print_message(GREEN, "Starting configuration validation...")

    config = load_config(config_file)
    if not validate_config_structure(config):
        sys.exit(1)
    validate_version_exists(config, version)

    if not validate_version_patterns(config):
        print_message(
            RED, "Configuration validation failed due to invalid version patterns."
        )
        sys.exit(1)

    valid_versions = set(config["versions"].keys())

    if not dry_run:
        backup_file = create_backup(config_file)
        print_message(GREEN, f"Created backup at {backup_file}")

    cleaned_config, invalid_refs, changes = clean_version_references(
        config, valid_versions
    )

    if invalid_refs > 0:
        print_message(
            YELLOW, f"Found {invalid_refs} invalid version references in configuration."
        )
        print_message(GREEN, "Changes to be made:")
        for change in changes:
            print(f"  - {change}")

        if dry_run:
            print_message(YELLOW, "Dry run - no changes made")
        else:
            print_message(GREEN, "Cleaning up invalid version references...")
            save_config(cleaned_config, config_file)
            print_message(GREEN, "Configuration cleaned successfully.")
    else:
        print_message(GREEN, "No invalid versions found in configuration.")

    if not dry_run:
        cleanup_backup_files(config_file)

    print_message(GREEN, "Configuration validation completed.")


if __name__ == "__main__":
    main()
