"""
Injection profile manager: loads keyword presets and resolves active profile from Redis.

Enables runtime control of non-position injected data (GPS health, battery, Silvus, connection)
via keywords (e.g. gps_health_low, battery_critical) without restarting the sandbox.
"""

import json
import logging
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

SANDBOX_INJECTION_PROFILE_KEY = "sandbox:injection_profile"
DEFAULT_PRESETS_PATH = (
    Path(__file__).parent.parent / "config" / "injection_presets.json"
)


class InjectionProfileManager:
    """
    Loads injection_presets.json and resolves active keywords from Redis.

    Handlers call get_preset_values(category, keyword) to obtain the value set
    for a given keyword; they obtain the active keyword from get_active_keywords(redis).
    """

    def __init__(
        self,
        presets_path: Path | None = None,
    ):
        self.presets_path = presets_path or DEFAULT_PRESETS_PATH
        self._presets: dict[str, dict[str, Any]] = {}
        self._by_category: dict[str, list[str]] = {}
        self._category_to_data_path: dict[str, str] = {}
        self._load_presets()

    def _load_presets(self) -> None:
        if not self.presets_path.exists():
            logger.warning(
                "Injection presets file not found at %s, profile overrides disabled",
                self.presets_path,
            )
            return
        try:
            with open(self.presets_path) as f:
                data = json.load(f)
        except Exception as e:
            logger.warning(
                "Failed to load injection presets from %s: %s", self.presets_path, e
            )
            return
        self._presets = data.get("presets", {})
        self._category_to_data_path = data.get("category_to_data_path", {})
        self._by_category = {}
        for kw, meta in self._presets.items():
            cat = meta.get("category")
            if cat:
                self._by_category.setdefault(cat, []).append(kw)
        logger.info(
            "Loaded %d injection presets for categories: %s",
            len(self._presets),
            list(self._by_category.keys()),
        )

    def get_preset_values(self, category: str, keyword: str) -> dict[str, Any] | None:
        """
        Return the value set for a given category and keyword.

        The returned dict is the fragment to apply for that category's data path
        (e.g. gps_health, soc, signal_strength, agent_status_fields).
        """
        if keyword not in self._presets:
            return None
        meta = self._presets[keyword]
        if meta.get("category") != category:
            return None
        values = meta.get("values", {})
        data_path = self._category_to_data_path.get(category)
        if not data_path:
            return None
        return values.get(data_path) if values else None

    def get_active_keywords(
        self, redis_client: Any, agent_id: str | None = None
    ) -> dict[str, str]:
        """
        Read active profile from Redis (key: sandbox:injection_profile).

        Returns effective category -> keyword for the given agent (per-agent over global).
        When agent_id is None (e.g. Silvus), returns global or first agent's keywords.
        redis_client: RedisClient or any object with get_key(key) or .client.get().
        """
        profile = None
        try:
            if hasattr(redis_client, "get_key"):
                profile = redis_client.get_key(SANDBOX_INJECTION_PROFILE_KEY)
            else:
                raw = redis_client.client.get(SANDBOX_INJECTION_PROFILE_KEY)
                if raw:
                    if isinstance(raw, bytes):
                        raw = raw.decode("utf-8")
                    profile = json.loads(raw)
        except Exception as e:
            logger.debug("Could not read injection profile from Redis: %s", e)
            return {}
        if not profile or not isinstance(profile, dict):
            return {}
        global_part = profile.get("global") or {}
        if not isinstance(global_part, dict):
            global_part = {}
        agents = (
            profile.get("agents") if isinstance(profile.get("agents"), dict) else None
        )
        if agent_id and agents and agent_id in agents:
            per = agents.get(agent_id) or {}
            merged = {
                **{k: str(v) for k, v in global_part.items() if v},
                **{k: str(v) for k, v in per.items() if v},
            }
            return merged
        if agents:
            first = next(iter(agents.values()), {})
            first = first if isinstance(first, dict) else {}
            merged = {
                **{k: str(v) for k, v in global_part.items() if v},
                **{k: str(v) for k, v in first.items() if v},
            }
            return merged
        return {str(k): str(v) for k, v in global_part.items() if v}

    def get_battery_drain_enabled(self, redis_client: Any) -> bool:
        """
        Return True if battery drain is enabled in the injection profile.

        When enabled and no battery keyword is set, the battery handler applies
        drain. Default is False (no drain when using the profile).
        """
        profile = None
        try:
            if hasattr(redis_client, "get_key"):
                profile = redis_client.get_key(SANDBOX_INJECTION_PROFILE_KEY)
            else:
                raw = redis_client.client.get(SANDBOX_INJECTION_PROFILE_KEY)
                if raw:
                    if isinstance(raw, bytes):
                        raw = raw.decode("utf-8")
                    profile = json.loads(raw)
        except Exception:
            return False
        if not profile or not isinstance(profile, dict):
            return False
        return bool(profile.get("battery_drain_enabled"))

    def list_keywords(self, category: str | None = None) -> dict[str, list[str]]:
        """
        List allowed keywords, optionally filtered by category.

        Returns { category: [keyword, ...] }. If category is given, only that category.
        """
        if category is not None:
            return {category: self._by_category.get(category, [])}
        return dict(self._by_category)

    def get_data_path_for_category(self, category: str) -> str | None:
        """Return the data path key used in presets for this category."""
        return self._category_to_data_path.get(category)
