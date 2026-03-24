"""
Client API for reading and writing the sandbox injection profile in Redis.

Intended for use by a GUI or any in-process Python code in the same container:
import and call get_profile(), set_profile(), load_options(). No CLI or
subprocess required.
"""

import json
import os
from pathlib import Path
from typing import Any

SANDBOX_INJECTION_PROFILE_KEY = "sandbox:injection_profile"
ALLOWED_CATEGORIES = frozenset({"gps", "battery", "silvus", "connection"})
DEFAULT_PRESETS_PATH = (
    Path(__file__).parent.parent / "config" / "injection_presets.json"
)


def get_redis_client(host: str | None = None, port: int | None = None):
    import redis

    host = host or os.getenv("REDIS_HOST", "localhost")
    port = int(port or os.getenv("REDIS_PORT", "6379"))
    return redis.StrictRedis(host=host, port=port, db=0)


def load_options(presets_path: Path | None = None) -> dict[str, list[str]]:
    path = presets_path or DEFAULT_PRESETS_PATH
    if not path.exists():
        return {}
    try:
        with open(path) as f:
            data = json.load(f)
    except Exception:
        return {}
    presets = data.get("presets", {})
    out: dict[str, list[str]] = {}
    for kw, meta in presets.items():
        cat = meta.get("category")
        if cat and cat in ALLOWED_CATEGORIES:
            out.setdefault(cat, []).append(kw)
    return out


def _read_profile_raw(redis_client: Any) -> dict[str, Any]:
    raw = redis_client.get(SANDBOX_INJECTION_PROFILE_KEY)
    if not raw:
        return {}
    try:
        s = raw.decode("utf-8") if isinstance(raw, bytes) else raw
        data = json.loads(s)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _effective_profile_for_agent(
    profile: dict[str, Any], agent_id: str | None
) -> dict[str, str]:
    if not profile:
        return {}
    global_part = {
        k: str(v)
        for k, v in (profile.get("global") or {}).items()
        if k in ALLOWED_CATEGORIES and v
    }
    if not isinstance(profile.get("agents"), dict):
        return {
            k: str(v) for k, v in profile.items() if k in ALLOWED_CATEGORIES and v
        } or global_part
    agents = profile["agents"]
    if agent_id and agent_id in agents:
        per = agents.get(agent_id) or {}
        merged = {
            **global_part,
            **{k: str(v) for k, v in per.items() if k in ALLOWED_CATEGORIES and v},
        }
        return merged
    if agents:
        first = next(iter(agents.values()), {})
        return {
            **global_part,
            **{
                k: str(v)
                for k, v in (first if isinstance(first, dict) else {}).items()
                if k in ALLOWED_CATEGORIES and v
            },
        }
    return global_part


def get_profile(
    redis_client: Any = None,
    host: str | None = None,
    port: int | None = None,
    with_options: bool = False,
    agent_id: str | None = None,
) -> dict[str, Any]:
    if redis_client is None:
        redis_client = get_redis_client(host=host, port=port)
    profile = _read_profile_raw(redis_client)
    effective = _effective_profile_for_agent(profile, agent_id)
    result: dict[str, Any] = {"profile": effective}
    if with_options:
        result["options"] = load_options()
    return result


def set_profile(
    update: dict[str, Any],
    redis_client: Any = None,
    host: str | None = None,
    port: int | None = None,
    agent_id: str | None = None,
) -> dict[str, Any]:
    if redis_client is None:
        redis_client = get_redis_client(host=host, port=port)
    if not isinstance(update, dict):
        update = {}
    current = _read_profile_raw(redis_client)
    if "agents" not in current or not isinstance(current["agents"], dict):
        legacy = {k: v for k, v in current.items() if k in ALLOWED_CATEGORIES}
        current = {"global": legacy, "agents": {}}
    if "battery_drain_enabled" in update:
        current["battery_drain_enabled"] = bool(update["battery_drain_enabled"])
    partial = {
        k: str(v)
        for k, v in update.items()
        if k in ALLOWED_CATEGORIES and v is not None
    }
    if not partial and "battery_drain_enabled" not in update:
        return get_profile(redis_client=redis_client, agent_id=agent_id)
    if partial:
        if agent_id and agent_id != "(no agents)":
            current["agents"][agent_id] = {
                **(current["agents"].get(agent_id) or {}),
                **partial,
            }
        else:
            current["global"] = {**(current.get("global") or {}), **partial}
    redis_client.set(SANDBOX_INJECTION_PROFILE_KEY, json.dumps(current))
    return {"profile": _effective_profile_for_agent(current, agent_id)}
