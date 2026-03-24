import asyncio
import json
import logging

from typing import Optional
from websockets.asyncio.server import ServerConnection

from gcs_types import MessageType, CommandType
import websockets.asyncio
import websockets.asyncio.server
from gcs_be.messages_api import MessagesAPI

MAX_QUEUE_SIZE = 50

connected_clients = set()

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s"
)


def snake_to_camel(snake_str):
    components = snake_str.split("_")
    return components[0] + "".join(x.title() for x in components[1:])


def has_connected_clients() -> bool:
    """
    Check if there are any connected WebSocket clients.
    """
    return len(connected_clients) > 0


def generate_gcs_types() -> str:
    command_types = {snake_to_camel(cmd.value): cmd.value for cmd in CommandType}
    message_types = {snake_to_camel(msg.value): msg.value for msg in MessageType}
    response = {
        "type": MessageType.CONFIG,
        "data": {"commandTypes": command_types, "messageTypes": message_types},
    }
    return json.dumps(response)


SANDBOX_FRONTEND_CONNECTED_KEY = "sandbox:frontend_connected"


async def websocket_handler(
    websocket: ServerConnection, api: MessagesAPI, message_queue: asyncio.Queue
) -> None:
    """
    Handle WebSocket connections and process messages.
    """
    connected_clients.add(websocket)
    if len(connected_clients) == 1:
        try:
            api.manager.redis_client.set(SANDBOX_FRONTEND_CONNECTED_KEY, "1")
        except Exception as e:
            logging.warning(f"Could not set sandbox frontend-ready key: {e}")

    SEND_TIMEOUT = 0.3

    async def send_messages_from_queue() -> None:
        """
        Send queued messages and latest high-rate data snapshot to the WebSocket client.
        High-rate data uses a latest-value slot to avoid queue buildup under TCP backpressure.
        Short send timeout ensures the event loop stays responsive to incoming messages.
        """
        while True:
            try:
                sent_any = False

                while True:
                    try:
                        message = message_queue.get_nowait()
                        payload = (
                            message if isinstance(message, str) else json.dumps(message)
                        )
                        await asyncio.wait_for(
                            websocket.send(payload), timeout=SEND_TIMEOUT
                        )
                        message_queue.task_done()
                        sent_any = True
                    except asyncio.QueueEmpty:
                        break
                    except asyncio.TimeoutError:
                        message_queue.task_done()
                        break

                high_rate = api.get_and_clear_high_rate_data()
                if high_rate is not None:
                    try:
                        await asyncio.wait_for(
                            websocket.send(high_rate), timeout=SEND_TIMEOUT
                        )
                    except asyncio.TimeoutError:
                        pass
                    sent_any = True

                if not sent_any:
                    await asyncio.sleep(0.005)

            except websockets.ConnectionClosed:
                break
            except Exception as e:
                logging.error(f"Error sending message: {str(e)}")

    send_task = asyncio.create_task(send_messages_from_queue())

    async def handle_pushed_mission_messages(data: dict) -> Optional[str]:
        agent_id = data.get("agent_id")
        mission_messages = data.get("payload")
        if agent_id and mission_messages:
            decoded_response = {
                "result": api.update_pushed_mission_data(agent_id, mission_messages)
            }
            return json.dumps(decoded_response)

    async def handle_command(data: dict) -> Optional[str]:
        command_type = data.get("command_type")
        payload = data.get("payload")
        agent_id = data.get("agent_id")
        message_type = data.get("type")

        if message_type and agent_id and command_type:
            try:
                decoded_response = {
                    "result": api.execute_command(
                        message_type, agent_id, command_type, payload
                    )
                }

                return json.dumps(decoded_response)
            except Exception as e:
                logging.error(f"Error in handle_command: {e}", exc_info=True)
                return json.dumps({"error": str(e)})
        else:
            return json.dumps({"error": "Missing required fields"})

    async def handle_message(data: dict, message_type: MessageType) -> Optional[str]:
        if message_queue.qsize() >= MAX_QUEUE_SIZE:
            logging.warning(
                f"Message queue full ({MAX_QUEUE_SIZE} messages), dropping oldest message"
            )
            try:
                message_queue.get_nowait()
            except asyncio.QueueEmpty:
                pass

        return json.dumps(api.send_message(message_type, data))

    async def handle_active_agents() -> str:
        return json.dumps(api.get_active_agents())

    async def handle_swarm_status(data: dict) -> Optional[str]:
        agent_id = data.get("agent_id")
        if agent_id:
            return json.dumps(api.get_latest_swarm_status(agent_id))

    async def handle_config() -> str:
        return generate_gcs_types()

    async def handle_map_markers() -> str:
        result = api.get_map_markers()
        return json.dumps(result)

    async def handle_app_ready(data: dict) -> str:
        swarm_id = data.get("swarm_id", "swarm1")
        api.start_all_push(swarm_id)
        agent_paths = api.get_all_agent_paths()
        detection_paths = api.get_all_detection_paths()
        return json.dumps(
            {
                "result": "status push started",
                "agent_paths": agent_paths,
                "detection_paths": detection_paths,
            }
        )

    message_handlers = {
        MessageType.AGENT_COMMAND: handle_command,
        MessageType.SWARM_COMMAND: handle_command,
        MessageType.EAGLE_PILOT_COMMAND: handle_command,
        MessageType.EAGLE_PILOT_STATUS: handle_command,
        MessageType.ACTIVE_AGENTS: handle_active_agents,
        MessageType.SWARM_STATUS: handle_swarm_status,
        MessageType.CONFIG: handle_config,
        MessageType.PUSHED_MISSION: handle_pushed_mission_messages,
        MessageType.MAP_MARKERS_DATA: handle_map_markers,
        MessageType.APP_READY: handle_app_ready,
    }

    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                message_type = data.get("type")
                if message_type == "ping":
                    await websocket.send(json.dumps({"type": "pong"}))
                    continue

                handler = message_handlers.get(message_type)
                if handler:
                    if (
                        message_type == MessageType.AGENT_COMMAND
                        or message_type == MessageType.SWARM_COMMAND
                        or message_type == MessageType.EAGLE_PILOT_COMMAND
                        or message_type == MessageType.SWARM_STATUS
                        or message_type == MessageType.PUSHED_MISSION
                        or message_type == MessageType.APP_READY
                    ):
                        response = await handler(data)
                    elif message_type == MessageType.MAP_MARKERS_DATA:
                        response = await handler()
                    else:
                        response = await handler()
                elif message_type != None and message_type in [
                    msg.value for msg in MessageType
                ]:
                    response = await handle_message(data, MessageType(message_type))
                else:
                    response = json.dumps({"error": "Unknown message type"})

                await websocket.send(response)
            except Exception as e:
                logging.error(f"Error processing message: {str(e)}")
    except websockets.exceptions.ConnectionClosedOK:
        logging.info("WebSocket connection closed normally.")
    except Exception as e:
        logging.error(f"Unexpected error: {str(e)}")
    finally:
        connected_clients.discard(websocket)
        send_task.cancel()
        if len(connected_clients) == 0:
            api.stop_all_push()


async def start_server(api: MessagesAPI, message_queue: asyncio.Queue) -> None:
    """
    Start the WebSocket server.
    """
    server = await websockets.serve(
        lambda ws: websocket_handler(ws, api, message_queue),
        "0.0.0.0",
        8765,
        ping_interval=20,
        ping_timeout=30,
    )

    logging.info("WebSocket server started on ws://0.0.0.0:8765")
    await server.wait_closed()
