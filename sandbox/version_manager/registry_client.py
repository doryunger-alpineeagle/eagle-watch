"""
GHCR registry client for listing available sandbox image tags.
"""

import asyncio
import base64
import logging
import re
import time
from typing import Optional

import docker
import httpx

from config import (
    LOCAL_MODE,
    LOCAL_SANDBOX_IMAGE,
    REGISTRY,
    SANDBOX_IMAGE,
    PAT_PACKAGES,
    VERSIONS_CACHE_TTL,
)

logger = logging.getLogger(__name__)

_cache: dict = {"versions": [], "fetched_at": 0.0}

SEMVER_PATTERN = re.compile(r"^v?\d+\.\d+\.\d+.*$")
ALLOWED_TAGS = re.compile(r"^(latest|v?\d+\.\d+\.\d+.*)$")


def _parse_registry_url() -> tuple[str, str]:
    """
    Parse REGISTRY into (registry_host, org/image) components.

    Returns tuple of (base_url, image_path) for GHCR API calls.
    """
    parts = REGISTRY.split("/", 1)
    registry_host = parts[0]
    org = parts[1] if len(parts) > 1 else ""
    image_path = f"{org}/{SANDBOX_IMAGE}" if org else SANDBOX_IMAGE
    return registry_host, image_path


async def _fetch_tags_from_ghcr() -> list[str]:
    """
    Fetch all tags for the sandbox image from GHCR.

    Uses the OCI Distribution API (v2) with token-based authentication.
    """
    registry_host, image_path = _parse_registry_url()
    url = f"https://{registry_host}/v2/{image_path}/tags/list"

    headers = {}
    if PAT_PACKAGES:
        credentials = base64.b64encode(f"_:{PAT_PACKAGES}".encode()).decode()
        headers["Authorization"] = f"Basic {credentials}"

    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.get(url, headers=headers)

        if response.status_code == 401:
            www_auth = response.headers.get("www-authenticate", "")
            token = await _get_ghcr_token(client, www_auth, image_path)
            if token:
                headers["Authorization"] = f"Bearer {token}"
                response = await client.get(url, headers=headers)

        response.raise_for_status()
        data = response.json()
        return data.get("tags", [])


async def _get_ghcr_token(
    client: httpx.AsyncClient, www_auth: str, image_path: str
) -> Optional[str]:
    """
    Exchange credentials for a GHCR bearer token using the www-authenticate challenge.
    """
    realm = ""
    service = ""
    scope = ""

    for part in www_auth.replace("Bearer ", "").split(","):
        key_val = part.strip().split("=", 1)
        if len(key_val) == 2:
            key = key_val[0].strip()
            val = key_val[1].strip().strip('"')
            if key == "realm":
                realm = val
            elif key == "service":
                service = val
            elif key == "scope":
                scope = val

    if not realm:
        return None

    if not scope:
        scope = f"repository:{image_path}:pull"

    params = {"service": service, "scope": scope}
    auth = None
    if PAT_PACKAGES:
        auth = httpx.BasicAuth(username="_", password=PAT_PACKAGES)

    token_resp = await client.get(realm, params=params, auth=auth)
    token_resp.raise_for_status()
    token_data = token_resp.json()
    return token_data.get("token")


def _filter_and_sort_tags(tags: list[str]) -> list[dict]:
    """
    Filter tags to only include semver and 'latest', sort newest first.
    """
    filtered = [t for t in tags if ALLOWED_TAGS.match(t)]

    result = []
    for tag in filtered:
        result.append({"tag": tag, "is_latest": tag == "latest"})

    def sort_key(item: dict) -> tuple:
        tag = item["tag"]
        if tag == "latest":
            return (1, 0, 0, 0, "")

        clean = tag.lstrip("v")
        match = re.match(r"(\d+)\.(\d+)\.(\d+)(.*)", clean)
        if match:
            return (
                0,
                int(match.group(1)),
                int(match.group(2)),
                int(match.group(3)),
                match.group(4),
            )
        return (0, 0, 0, 0, tag)

    result.sort(key=sort_key, reverse=True)
    return result


def _list_local_image_tags() -> list[dict]:
    """List tags for locally built sandbox images."""
    try:
        client = docker.from_env()
        images = client.images.list(name=LOCAL_SANDBOX_IMAGE)
        tags: set[str] = set()
        for image in images:
            for tag in image.tags:
                if ":" in tag:
                    tags.add(tag.split(":")[-1])
        client.close()

        filtered = [t for t in tags if ALLOWED_TAGS.match(t)]

        result = []
        for tag in sorted(filtered, reverse=True):
            result.append({"tag": tag, "is_latest": tag == "latest", "local": True})
        if not result:
            result.append({"tag": "latest", "is_latest": True, "local": True})
        return result
    except Exception as e:
        logger.error("Failed to list local images: %s", e)
        return [{"tag": "latest", "is_latest": True, "local": True}]


async def list_versions(force_refresh: bool = False) -> list[dict]:
    """
    List available sandbox versions.

    In LOCAL_MODE, lists locally built Docker images.
    Otherwise, queries GHCR with results cached for VERSIONS_CACHE_TTL seconds.
    """
    if LOCAL_MODE:
        return await asyncio.to_thread(_list_local_image_tags)

    now = time.time()
    if (
        not force_refresh
        and _cache["versions"]
        and (now - _cache["fetched_at"]) < VERSIONS_CACHE_TTL
    ):
        return _cache["versions"]

    try:
        tags = await _fetch_tags_from_ghcr()
        versions = _filter_and_sort_tags(tags)
        _cache["versions"] = versions
        _cache["fetched_at"] = now
        logger.info(
            "Fetched %d versions from registry (%d tags total)",
            len(versions),
            len(tags),
        )
        return versions
    except Exception as e:
        logger.error("Failed to fetch versions from registry: %s", e)
        if _cache["versions"]:
            logger.info("Returning cached versions")
            return _cache["versions"]
        return []
