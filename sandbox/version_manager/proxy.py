"""
Reverse proxy for forwarding requests to sandbox services.

Transparently proxies HTTP and WebSocket traffic to the sandbox
frontend, controller, and WebSocket endpoints.
"""

import asyncio
import logging
import re
from typing import Optional

import httpx
from fastapi import Request, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, Response

from config import SANDBOX_CONTROLLER_PORT, SANDBOX_FRONTEND_PORT, SANDBOX_WS_PORT
from docker_manager import get_sandbox_status

logger = logging.getLogger(__name__)

PROXY_TIMEOUT = 30.0

NOT_RUNNING_HTML = """
<!DOCTYPE html>
<html>
<head>
    <title>Sandbox Not Running</title>
    <style>
        body {
            font-family: 'Roboto', -apple-system, sans-serif;
            background: #000;
            color: #fff;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            margin: 0;
        }
        .container {
            text-align: center;
            padding: 40px;
        }
        h1 { font-size: 24px; margin-bottom: 16px; }
        p { color: #888; margin-bottom: 24px; }
        a {
            display: inline-block;
            padding: 12px 24px;
            background: #2563eb;
            color: white;
            text-decoration: none;
            border-radius: 8px;
            font-weight: 500;
        }
        a:hover { background: #1d4ed8; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Sandbox is not running</h1>
        <p>Launch a sandbox version from the Version Manager.</p>
        <a href="/manager">Open Version Manager</a>
    </div>
</body>
</html>
"""


async def _sandbox_is_running() -> bool:
    """Quick check if sandbox container is running."""
    try:
        status = await asyncio.to_thread(get_sandbox_status)
        return status.get("running", False)
    except Exception:
        return False


def _rewrite_controller_html(html: str) -> str:
    """
    Rewrite absolute paths in the controller HTML so they route
    through the /controller proxy prefix.

    Replaces fetch('/api/...') with fetch('/controller/api/...')
    and src="/static/..." with src="/controller/static/...".
    """
    html = re.sub(
        r"""(fetch\s*\(\s*)([\'\"])(/api/)""",
        r"\1\2/controller/api/",
        html,
    )
    html = re.sub(
        r"""(fetch\s*\(\s*`)(/api/)""",
        r"\1/controller/api/",
        html,
    )
    html = re.sub(
        r"""(src\s*=\s*[\"\'])(/static/)""",
        r"\1/controller/static/",
        html,
    )
    return html


async def proxy_http_request(
    request: Request,
    target_port: int,
    path: str = "",
    rewrite_html: bool = False,
) -> Response:
    """
    Forward an HTTP request to a sandbox service.

    Preserves headers, method, body, and query parameters.
    Returns a "not running" page if the sandbox is down.
    When rewrite_html is True, rewrites paths in HTML responses
    to include the /controller prefix.
    """
    if not await _sandbox_is_running():
        return HTMLResponse(content=NOT_RUNNING_HTML, status_code=503)

    target_url = f"http://localhost:{target_port}/{path}"
    if request.url.query:
        target_url += f"?{request.url.query}"

    headers = dict(request.headers)
    headers.pop("host", None)
    headers.pop("transfer-encoding", None)

    body = await request.body()

    try:
        async with httpx.AsyncClient(timeout=PROXY_TIMEOUT) as client:
            response = await client.request(
                method=request.method,
                url=target_url,
                headers=headers,
                content=body,
            )

        excluded_headers = {
            "transfer-encoding",
            "content-encoding",
            "content-length",
        }
        response_headers = {
            k: v
            for k, v in response.headers.items()
            if k.lower() not in excluded_headers
        }

        content = response.content
        if rewrite_html:
            content_type = response.headers.get("content-type", "")
            if "text/html" in content_type:
                html_text = content.decode("utf-8", errors="replace")
                html_text = _rewrite_controller_html(html_text)
                content = html_text.encode("utf-8")

        return Response(
            content=content,
            status_code=response.status_code,
            headers=response_headers,
        )

    except httpx.ConnectError:
        return HTMLResponse(content=NOT_RUNNING_HTML, status_code=503)
    except Exception as e:
        logger.error("Proxy error to port %d: %s", target_port, e)
        return HTMLResponse(content=f"<h1>Proxy Error</h1><p>{e}</p>", status_code=502)


async def proxy_websocket(websocket: WebSocket) -> None:
    """
    Bidirectional WebSocket proxy to the sandbox WebSocket service.

    Connects to the sandbox WS endpoint and relays messages
    in both directions.
    """
    if not await _sandbox_is_running():
        await websocket.close(code=1013, reason="Sandbox not running")
        return

    await websocket.accept()

    target_url = f"ws://localhost:{SANDBOX_WS_PORT}"

    try:
        import websockets

        async with websockets.connect(target_url) as ws_target:

            async def client_to_target():
                try:
                    while True:
                        data = await websocket.receive_text()
                        await ws_target.send(data)
                except WebSocketDisconnect:
                    pass
                except Exception:
                    pass

            async def target_to_client():
                try:
                    async for message in ws_target:
                        if isinstance(message, str):
                            await websocket.send_text(message)
                        else:
                            await websocket.send_bytes(message)
                except Exception:
                    pass

            await asyncio.gather(
                client_to_target(),
                target_to_client(),
                return_exceptions=True,
            )

    except Exception as e:
        logger.error("WebSocket proxy error: %s", e)
        try:
            await websocket.close(code=1011, reason="Backend unavailable")
        except Exception:
            pass
