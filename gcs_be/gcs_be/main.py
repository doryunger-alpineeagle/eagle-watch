import threading
import asyncio
from gcs_be.messages_manager import MessagesManager
from gcs_be.messages_api import MessagesAPI
from gcs_be.server import start_server


def main() -> None:
    """
    Main function to initialize and run the MessagesManager and WebSocket server.
    """
    manager = MessagesManager()

    listener_thread = threading.Thread(target=manager.listen_for_queue_messages)
    listener_thread.daemon = True
    listener_thread.start()
    message_queue = asyncio.Queue()
    api = MessagesAPI(manager, message_queue)

    asyncio.run(start_server(api, message_queue))


if __name__ == "__main__":
    main()
