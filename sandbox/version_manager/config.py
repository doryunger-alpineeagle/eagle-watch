"""
Version Manager configuration constants.
"""

import os

LOCAL_MODE = os.environ.get("LOCAL_MODE", "false").lower() in ("true", "1", "yes")

REGISTRY = os.environ.get("REGISTRY", "ghcr.io/alpine-eagle")
SANDBOX_IMAGE = os.environ.get("SANDBOX_IMAGE_NAME", "ew-sandbox")
SANDBOX_NODE_IMAGE = os.environ.get("SANDBOX_NODE_IMAGE_NAME", "ew-sandbox-node")

LOCAL_SANDBOX_IMAGE = os.environ.get("LOCAL_SANDBOX_IMAGE", "eaglegcs-sandbox")
LOCAL_SANDBOX_NODE_IMAGE = os.environ.get(
    "LOCAL_SANDBOX_NODE_IMAGE", "eaglegcs-sandbox-node"
)

SANDBOX_COMPOSE_PROJECT = "sandbox"
SANDBOX_COMPOSE_FILE = os.environ.get(
    "SANDBOX_COMPOSE_FILE", "/app/sandbox/docker-compose.yml"
)
SANDBOX_SCENARIOS_DIR = os.environ.get(
    "SANDBOX_SCENARIOS_DIR", "/app/sandbox/scenarios"
)
SANDBOX_CONFIG_DIR = os.environ.get("SANDBOX_CONFIG_DIR", "/app/sandbox/config")
SANDBOX_HOST_DIR = os.environ.get("SANDBOX_HOST_DIR", "")

SANDBOX_CONTAINER_NAME = "eaglegcs-sandbox"
SANDBOX_NODE_CONTAINER_NAME = "eaglegcs-sandbox-node"

SANDBOX_FRONTEND_PORT = int(os.environ.get("SANDBOX_FRONTEND_PORT", "3001"))
SANDBOX_CONTROLLER_PORT = int(os.environ.get("SANDBOX_CONTROLLER_PORT", "3002"))
SANDBOX_WS_PORT = int(os.environ.get("SANDBOX_WS_PORT", "8765"))
VERSION_MANAGER_PORT = int(os.environ.get("VERSION_MANAGER_PORT", "3003"))

PAT_PACKAGES = os.environ.get("PAT_PACKAGES", "")

VERSIONS_CACHE_TTL = int(os.environ.get("VERSIONS_CACHE_TTL", "60"))

HEALTH_CHECK_TIMEOUT = int(os.environ.get("HEALTH_CHECK_TIMEOUT", "90"))
HEALTH_CHECK_INTERVAL = 2
