"""
Docker operations for managing sandbox containers.

Handles pulling images, starting/stopping compose stacks,
health checks, and status reporting.
"""

import asyncio
import json
import logging
import os
import time
from pathlib import Path
from typing import AsyncGenerator, Callable, Optional

import docker
import httpx
import redis as redis_lib

from config import (
    HEALTH_CHECK_INTERVAL,
    HEALTH_CHECK_TIMEOUT,
    LOCAL_MODE,
    LOCAL_SANDBOX_IMAGE,
    LOCAL_SANDBOX_NODE_IMAGE,
    PAT_PACKAGES,
    REGISTRY,
    SANDBOX_COMPOSE_FILE,
    SANDBOX_COMPOSE_PROJECT,
    SANDBOX_CONTAINER_NAME,
    SANDBOX_FRONTEND_PORT,
    SANDBOX_HOST_DIR,
    SANDBOX_IMAGE,
    SANDBOX_NODE_CONTAINER_NAME,
    SANDBOX_NODE_IMAGE,
    SANDBOX_WS_PORT,
)

logger = logging.getLogger(__name__)

_launch_state: dict = {
    "running": False,
    "step": None,
    "message": "",
    "progress": 0,
    "detail": "",
    "error": None,
    "done": False,
    "success": False,
    "version": None,
}


def get_launch_state() -> dict:
    """Return a copy of the current launch state."""
    return dict(_launch_state)


def _reset_launch_state() -> None:
    _launch_state.update(
        {
            "running": False,
            "step": None,
            "message": "",
            "progress": 0,
            "detail": "",
            "error": None,
            "done": False,
            "success": False,
            "version": None,
        }
    )


def _get_docker_client() -> docker.DockerClient:
    """Get a Docker client connected to the host Docker daemon."""
    return docker.from_env()


def _extract_version_from_container(container, image_names: list) -> str | None:
    """Extract version tag from a container's image tags."""
    image_tags = container.image.tags if container.image.tags else []
    for tag in image_tags:
        if any(img_name in tag for img_name in image_names):
            return tag.split(":")[-1] if ":" in tag else "unknown"
    return None


def get_sandbox_status() -> dict:
    """
    Check if sandbox containers are running and return status info.

    Returns dict with keys: running, version, containers.
    """
    try:
        client = _get_docker_client()
        status = {
            "running": False,
            "version": None,
            "containers": {},
        }

        image_names = [
            SANDBOX_IMAGE,
            SANDBOX_NODE_IMAGE,
            LOCAL_SANDBOX_IMAGE,
            LOCAL_SANDBOX_NODE_IMAGE,
        ]

        for name in [SANDBOX_CONTAINER_NAME, SANDBOX_NODE_CONTAINER_NAME]:
            try:
                container = client.containers.get(name)
                container_status = container.status
                image_tags = container.image.tags if container.image.tags else []
                version = _extract_version_from_container(container, image_names)

                status["containers"][name] = {
                    "status": container_status,
                    "image": image_tags[0] if image_tags else "unknown",
                    "version": version,
                }

                if name == SANDBOX_CONTAINER_NAME and container_status == "running":
                    status["running"] = True
                    status["version"] = version

            except docker.errors.NotFound:
                status["containers"][name] = {"status": "not_found"}
            except Exception as e:
                logger.debug("Error checking container %s: %s", name, e)
                status["containers"][name] = {"status": "error", "error": str(e)}

        if not status["running"]:
            try:
                project_containers = client.containers.list(
                    filters={
                        "label": f"com.docker.compose.project={SANDBOX_COMPOSE_PROJECT}"
                    }
                )
                for container in project_containers:
                    if container.status == "running":
                        version = _extract_version_from_container(
                            container, image_names
                        )
                        status["running"] = True
                        status["version"] = version or "unknown"
                        cname = container.name or "unknown"
                        image_tags = (
                            container.image.tags if container.image.tags else []
                        )
                        status["containers"][cname] = {
                            "status": container.status,
                            "image": image_tags[0] if image_tags else "unknown",
                            "version": version,
                        }
            except Exception as e:
                logger.debug("Fallback project label check failed: %s", e)

        client.close()
        return status

    except Exception as e:
        logger.error("Failed to get sandbox status: %s", e)
        return {"running": False, "version": None, "containers": {}, "error": str(e)}


async def stop_sandbox() -> bool:
    """
    Stop and remove sandbox containers using docker compose.

    Returns True if successful.
    """
    try:
        proc = await asyncio.create_subprocess_exec(
            "docker",
            "compose",
            "-p",
            SANDBOX_COMPOSE_PROJECT,
            "-f",
            SANDBOX_COMPOSE_FILE,
            "down",
            "--remove-orphans",
            "--timeout",
            "15",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()

        if proc.returncode != 0:
            logger.error(
                "docker compose down failed (rc=%d): %s",
                proc.returncode,
                stderr.decode(),
            )
            return False

        logger.info("Sandbox containers stopped successfully")
        return True

    except Exception as e:
        logger.error("Failed to stop sandbox: %s", e)
        return False


def _pull_image_sync(full_image: str, tag: str, step_name: str) -> bool:
    """
    Pull a Docker image with layer-by-layer progress tracking.

    Updates _launch_state with progress information.
    """
    client = _get_docker_client()

    try:
        layer_progress: dict[str, dict] = {}

        auth_config = None
        if PAT_PACKAGES:
            auth_config = {"username": "_", "password": PAT_PACKAGES}

        for chunk in client.api.pull(
            full_image, tag=tag, stream=True, decode=True, auth_config=auth_config
        ):
            if "error" in chunk:
                logger.error(
                    "Pull error for %s:%s - %s", full_image, tag, chunk["error"]
                )
                return False

            layer_id = chunk.get("id", "")
            status = chunk.get("status", "")
            progress_detail = chunk.get("progressDetail", {})

            if layer_id and progress_detail:
                current = progress_detail.get("current", 0)
                total = progress_detail.get("total", 0)
                layer_progress[layer_id] = {
                    "current": current,
                    "total": total,
                    "status": status,
                }

            total_current = sum(lp["current"] for lp in layer_progress.values())
            total_size = sum(lp["total"] for lp in layer_progress.values())
            percent = int(total_current / total_size * 100) if total_size > 0 else 0

            _launch_state["step"] = step_name
            _launch_state["progress"] = min(percent, 100)
            _launch_state["detail"] = ""

            if status == "Status: Image is up to date":
                _launch_state["progress"] = 100
                _launch_state["detail"] = "Already up to date"

            if "Digest:" in status or "Status:" in status:
                _launch_state["progress"] = 100

        logger.info("Pulled %s:%s successfully", full_image, tag)
        return True

    except Exception as e:
        logger.error("Failed to pull %s:%s: %s", full_image, tag, e)
        return False
    finally:
        client.close()


async def _start_sandbox(
    tag: str,
    scenario: str = "",
    home_position: dict | None = None,
    tutorial_mode: bool = False,
) -> bool:
    """
    Start sandbox containers with the specified image tag.

    Launch-time overrides (scenario, tutorial mode, home position) are passed
    as environment variables to docker compose up. The compose file uses
    ${VAR:-default} placeholders for these, so no file rewrite is needed.
    """
    if LOCAL_MODE:
        sandbox_image = f"{LOCAL_SANDBOX_IMAGE}:{tag}"
        sandbox_node_image = f"{LOCAL_SANDBOX_NODE_IMAGE}:{tag}"
    else:
        sandbox_image = f"{REGISTRY}/{SANDBOX_IMAGE}:{tag}"
        sandbox_node_image = f"{REGISTRY}/{SANDBOX_NODE_IMAGE}:{tag}"

    env = {
        "SANDBOX_IMAGE": sandbox_image,
        "SANDBOX_NODE_IMAGE": sandbox_node_image,
    }

    if scenario:
        env["SCENARIO"] = scenario
    if tutorial_mode:
        env["TUTORIAL_MODE"] = "true"
        env["REACT_APP_TUTORIAL_MODE"] = "true"
    if home_position:
        env["REACT_APP_DEFAULT_HOME_POSITION"] = json.dumps(home_position)

    if SANDBOX_HOST_DIR:
        env["SANDBOX_HOST_DIR"] = SANDBOX_HOST_DIR

    full_env = {**os.environ, **env}

    compose_dir = str(Path(SANDBOX_COMPOSE_FILE).parent)
    env_file = Path(compose_dir) / ".env"

    cmd = [
        "docker",
        "compose",
        "-p",
        SANDBOX_COMPOSE_PROJECT,
        "-f",
        SANDBOX_COMPOSE_FILE,
    ]
    if env_file.exists():
        cmd.extend(["--env-file", str(env_file)])

    cmd.extend(["up", "-d"])

    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=full_env,
        )
        stdout, stderr = await proc.communicate()

        if proc.returncode != 0:
            logger.error(
                "docker compose up failed (rc=%d): %s",
                proc.returncode,
                stderr.decode(),
            )
            return False

        logger.info("Sandbox containers started with tag %s", tag)
        return True

    except Exception as e:
        logger.error("Failed to start sandbox: %s", e)
        return False


async def _wait_for_healthy() -> bool:
    """
    Wait for sandbox services to become responsive.

    Polls the frontend port until it responds or timeout is reached.
    """
    start = time.time()

    while (time.time() - start) < HEALTH_CHECK_TIMEOUT:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                response = await client.get(
                    f"http://localhost:{SANDBOX_FRONTEND_PORT}/"
                )
                if response.status_code < 500:
                    logger.info("Sandbox frontend is responding")
                    return True
        except Exception:
            pass

        elapsed = int(time.time() - start)
        _launch_state["detail"] = f"Waiting... ({elapsed}s)"
        await asyncio.sleep(HEALTH_CHECK_INTERVAL)

    logger.error("Health check timed out after %ds", HEALTH_CHECK_TIMEOUT)
    return False


async def _set_scenario_in_redis(scenario: str, home_position: dict | None) -> None:
    """
    Pre-set the selected scenario and home position in Redis.

    Called after the sandbox is healthy so the controller loads with
    the correct scenario already selected.
    """
    try:
        r = redis_lib.StrictRedis(host="localhost", port=6379, db=0)
        r.set("sandbox:selected_scenario", scenario)
        if home_position:
            r.set("default_home_position", json.dumps(home_position))
        logger.info("Set scenario=%s and home_position in Redis", scenario)
        r.close()
    except Exception as e:
        logger.warning("Failed to set scenario in Redis: %s", e)


async def launch_sandbox(
    tag: str,
    scenario: str = "",
    home_position: dict | None = None,
    tutorial_mode: bool = False,
) -> None:
    """
    Full launch sequence: stop existing -> pull images -> start -> health check.

    Updates _launch_state throughout the process for SSE streaming.
    Optionally sets the scenario and home position for the sandbox.
    When tutorial_mode is True, the sandbox auto-starts and the frontend
    shows the guided tour overlay.
    """
    _reset_launch_state()
    _launch_state["running"] = True
    _launch_state["version"] = tag

    try:
        status = get_sandbox_status()
        if status["running"]:
            _launch_state["step"] = "stop_existing"
            _launch_state["message"] = (
                f"Stopping current sandbox (v{status['version']})..."
            )
            _launch_state["progress"] = 0
            _launch_state["detail"] = ""

            success = await stop_sandbox()
            if not success:
                _launch_state["error"] = "Failed to stop existing sandbox"
                _launch_state["done"] = True
                return

            await asyncio.sleep(2)

        if LOCAL_MODE:
            _launch_state["step"] = "pull_sandbox"
            _launch_state["message"] = "Using local images (skip pull)..."
            _launch_state["progress"] = 100
            _launch_state["detail"] = f"{LOCAL_SANDBOX_IMAGE}:{tag}"
            logger.info(
                "LOCAL_MODE: skipping pull, using %s:%s", LOCAL_SANDBOX_IMAGE, tag
            )
        else:
            _launch_state["step"] = "pull_sandbox"
            _launch_state["message"] = f"Pulling {SANDBOX_IMAGE}:{tag}..."
            _launch_state["progress"] = 0
            _launch_state["detail"] = ""

            full_image = f"{REGISTRY}/{SANDBOX_IMAGE}"
            success = await asyncio.to_thread(
                _pull_image_sync, full_image, tag, "pull_sandbox"
            )
            if not success:
                _launch_state["error"] = f"Failed to pull {SANDBOX_IMAGE}:{tag}"
                _launch_state["done"] = True
                return

            _launch_state["step"] = "pull_node"
            _launch_state["message"] = f"Pulling {SANDBOX_NODE_IMAGE}:{tag}..."
            _launch_state["progress"] = 0
            _launch_state["detail"] = ""

            full_node_image = f"{REGISTRY}/{SANDBOX_NODE_IMAGE}"
            success = await asyncio.to_thread(
                _pull_image_sync, full_node_image, tag, "pull_node"
            )
            if not success:
                _launch_state["error"] = f"Failed to pull {SANDBOX_NODE_IMAGE}:{tag}"
                _launch_state["done"] = True
                return

        _launch_state["step"] = "start_containers"
        _launch_state["message"] = "Starting containers..."
        _launch_state["progress"] = 0
        _launch_state["detail"] = ""

        success = await _start_sandbox(
            tag,
            scenario=scenario,
            home_position=home_position,
            tutorial_mode=tutorial_mode,
        )
        if not success:
            _launch_state["error"] = "Failed to start sandbox containers"
            _launch_state["done"] = True
            return

        _launch_state["step"] = "health_check"
        _launch_state["message"] = "Waiting for services to be ready..."
        _launch_state["progress"] = 0
        _launch_state["detail"] = ""

        success = await _wait_for_healthy()
        if not success:
            _launch_state["error"] = "Services did not become healthy in time"
            _launch_state["done"] = True
            return

        if scenario:
            await _set_scenario_in_redis(scenario, home_position)

        _launch_state["step"] = "done"
        _launch_state["message"] = "Sandbox is ready!"
        _launch_state["progress"] = 100
        _launch_state["success"] = True
        _launch_state["done"] = True

        logger.info(
            "Sandbox v%s launched successfully (scenario=%s)", tag, scenario or "none"
        )

    except Exception as e:
        logger.error("Launch failed: %s", e)
        _launch_state["error"] = str(e)
        _launch_state["done"] = True
    finally:
        _launch_state["running"] = False
