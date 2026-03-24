"""
EagleWatch Sandbox Version Manager - FastAPI application.

Serves the version manager UI, API endpoints for sandbox lifecycle,
and reverse-proxies to the running sandbox services.
"""

import asyncio
import json
import logging
import sys
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from sse_starlette.sse import EventSourceResponse

from config import (
    SANDBOX_CONTROLLER_PORT,
    SANDBOX_FRONTEND_PORT,
    VERSION_MANAGER_PORT,
)
from docker_manager import (
    _reset_launch_state,
    get_launch_state,
    get_sandbox_status,
    launch_sandbox,
    stop_sandbox,
)
from proxy import proxy_http_request, proxy_websocket
from registry_client import list_versions
from scenario_helper import get_home_position_for_scenario, list_scenarios

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s:%(name)s:%(message)s",
    stream=sys.stderr,
)
logger = logging.getLogger(__name__)

app = FastAPI(title="EagleWatch Sandbox Version Manager")
templates = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))

EAGLEWATCH_LOGO_PATHS = [
    Path("/app/static/img/eaglewatch-logo.png"),
    Path(__file__).parent.parent
    / "gcs_fe"
    / "public"
    / "icons"
    / "eaglewatch-logo.png",
]

ALPINE_EAGLE_LOGO_PATHS = [
    Path("/app/static/img/alpine-eagle-logo.png"),
    Path(__file__).parent.parent
    / "gcs_fe"
    / "public"
    / "img"
    / "AE_Logo_White_Logo_Only.png",
]

_launch_task: asyncio.Task | None = None
_last_launch: dict | None = None


@app.get("/manager", response_class=HTMLResponse)
async def manager_page(request: Request):
    """Serve the version manager landing page."""
    return templates.TemplateResponse("index.html", {"request": request})


@app.get("/manager/static/eaglewatch-logo.png")
async def serve_eaglewatch_logo():
    """Serve the EagleWatch logo."""
    for path in EAGLEWATCH_LOGO_PATHS:
        if path.exists():
            return FileResponse(path, media_type="image/png")
    return HTMLResponse("", status_code=404)


@app.get("/manager/static/alpine-eagle-logo.png")
async def serve_alpine_eagle_logo():
    """Serve the Alpine Eagle logo."""
    for path in ALPINE_EAGLE_LOGO_PATHS:
        if path.exists():
            return FileResponse(path, media_type="image/png")
    return HTMLResponse("", status_code=404)


@app.get("/manager/api/versions")
async def api_versions():
    """List available sandbox versions from the registry."""
    versions = await list_versions()
    return JSONResponse({"versions": versions})


@app.get("/manager/api/scenarios")
async def api_scenarios():
    """List available scenarios."""
    scenarios = await asyncio.to_thread(list_scenarios)
    return JSONResponse({"scenarios": scenarios})


@app.get("/manager/api/status")
async def api_status():
    """Get current sandbox status."""
    status = await asyncio.to_thread(get_sandbox_status)
    launch_state = get_launch_state()
    return JSONResponse(
        {
            "sandbox": status,
            "launch": launch_state,
            "scenario": _last_launch.get("scenario", "") if _last_launch else "",
            "tutorial_mode": (
                _last_launch.get("tutorial_mode", False) if _last_launch else False
            ),
        }
    )


@app.post("/manager/api/launch")
async def api_launch(request: Request):
    """Start the launch sequence for a sandbox version."""
    global _launch_task, _last_launch

    data = await request.json()
    tag = data.get("version", "").strip()
    scenario = data.get("scenario", "").strip()
    tutorial_mode = bool(data.get("tutorial_mode", False))

    if not tag:
        return JSONResponse(
            {"success": False, "error": "version is required"}, status_code=400
        )

    launch_state = get_launch_state()
    if launch_state.get("running"):
        return JSONResponse(
            {"success": False, "error": "A launch is already in progress"},
            status_code=409,
        )

    home_position = None
    if scenario:
        home_position = get_home_position_for_scenario(scenario)
        logger.info(
            "Launching with scenario=%s, home_position=%s, tutorial_mode=%s",
            scenario,
            home_position,
            tutorial_mode,
        )

    _last_launch = {
        "version": tag,
        "scenario": scenario,
        "home_position": home_position,
        "tutorial_mode": tutorial_mode,
    }

    _reset_launch_state()
    _launch_task = asyncio.create_task(
        launch_sandbox(
            tag,
            scenario=scenario,
            home_position=home_position,
            tutorial_mode=tutorial_mode,
        )
    )

    return JSONResponse({"success": True, "message": f"Launching v{tag}..."})


@app.get("/manager/api/launch/progress")
async def api_launch_progress(request: Request):
    """Stream launch progress via Server-Sent Events."""

    async def event_generator():
        last_state = None

        while True:
            if await request.is_disconnected():
                break

            state = get_launch_state()
            state_json = json.dumps(state)

            if state_json != last_state:
                yield {"event": "progress", "data": state_json}
                last_state = state_json

            if state.get("done"):
                yield {
                    "event": "done",
                    "data": json.dumps(
                        {
                            "success": state.get("success", False),
                            "version": state.get("version"),
                            "error": state.get("error"),
                        }
                    ),
                }
                break

            await asyncio.sleep(0.3)

    return EventSourceResponse(event_generator())


@app.post("/manager/api/stop")
async def api_stop():
    """Stop the running sandbox."""
    status = get_sandbox_status()
    if not status.get("running"):
        return JSONResponse(
            {"success": False, "error": "Sandbox is not running"}, status_code=400
        )

    success = await stop_sandbox()
    if success:
        return JSONResponse({"success": True, "message": "Sandbox stopped"})
    return JSONResponse(
        {"success": False, "error": "Failed to stop sandbox"}, status_code=500
    )


@app.post("/manager/api/reset")
async def api_reset():
    """Restart the sandbox with the same version and scenario."""
    global _launch_task, _last_launch

    if not _last_launch:
        return JSONResponse(
            {"success": False, "error": "No previous launch to reset"}, status_code=400
        )

    launch_state = get_launch_state()
    if launch_state.get("running"):
        return JSONResponse(
            {"success": False, "error": "A launch is already in progress"},
            status_code=409,
        )

    tag = _last_launch["version"]
    scenario = _last_launch.get("scenario", "")
    home_position = _last_launch.get("home_position")
    tutorial_mode = _last_launch.get("tutorial_mode", False)

    _reset_launch_state()
    _launch_task = asyncio.create_task(
        launch_sandbox(
            tag,
            scenario=scenario,
            home_position=home_position,
            tutorial_mode=tutorial_mode,
        )
    )

    return JSONResponse({"success": True, "message": f"Resetting sandbox v{tag}..."})


@app.websocket("/ws")
async def websocket_proxy(websocket: WebSocket):
    """WebSocket proxy to sandbox backend."""
    await proxy_websocket(websocket)


@app.api_route(
    "/controller/{path:path}",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
)
async def controller_proxy(request: Request, path: str = ""):
    """Proxy requests to the sandbox gui_web controller."""
    return await proxy_http_request(request, SANDBOX_CONTROLLER_PORT, path)


@app.api_route(
    "/controller",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
)
async def controller_proxy_root(request: Request):
    """Proxy root request to the sandbox gui_web controller (HTML rewritten)."""
    return await proxy_http_request(
        request, SANDBOX_CONTROLLER_PORT, "", rewrite_html=True
    )


@app.get("/")
async def root(request: Request):
    """
    Root route - redirects to manager if sandbox not running,
    otherwise proxies to sandbox frontend.
    """
    status = await asyncio.to_thread(get_sandbox_status)
    if not status.get("running"):
        return RedirectResponse(url="/manager")
    return await proxy_http_request(request, SANDBOX_FRONTEND_PORT, "")


@app.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
)
async def catch_all_proxy(request: Request, path: str):
    """
    Catch-all proxy - forwards to sandbox frontend.

    Routes not matched by /manager/*, /controller/*, or /ws
    are forwarded to the sandbox frontend.
    """
    if path.startswith("manager"):
        return JSONResponse({"error": "Not found"}, status_code=404)

    status = await asyncio.to_thread(get_sandbox_status)
    if not status.get("running"):
        return RedirectResponse(url="/manager")
    return await proxy_http_request(request, SANDBOX_FRONTEND_PORT, path)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=VERSION_MANAGER_PORT, log_level="info")
