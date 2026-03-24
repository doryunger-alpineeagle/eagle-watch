import React, { useEffect, useState, useCallback } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import { useWebSocket } from "../../services/websocket/WebsocketContext";

interface ConnectionStatus {
  isConnected: boolean;
  isConnecting: boolean;
  lastPing: number;
  reconnectAttempts: number;
  hasLostConnection: boolean;
}

const ConnectionGuardian: React.FC = () => {
  const [status, setStatus] = useState<ConnectionStatus>({
    isConnected: false,
    isConnecting: true,
    lastPing: Date.now(),
    reconnectAttempts: 0,
    hasLostConnection: false,
  });

  const websocketActive = useSelector(
    (state: RootState) => state.appData.appState.websocketActive,
  ) as boolean;
  const { websocketClient, initialized } = useWebSocket();

  const handleRetryConnection = () => {
    setStatus((prev) => ({
      ...prev,
      isConnecting: true,
      reconnectAttempts: prev.reconnectAttempts + 1,
      hasLostConnection: false,
    }));

    websocketClient.resetStoredData();
    websocketClient.connect();
  };

  const checkConnection = useCallback(() => {
    const isCurrentlyConnected = Boolean(websocketActive && initialized);

    setStatus((prev) => {
      if (prev.isConnected && !isCurrentlyConnected) {
        return {
          ...prev,
          isConnected: false,
          isConnecting: false,
          hasLostConnection: true,
          lastPing: Date.now(),
        };
      }

      if (!prev.isConnected && !prev.hasLostConnection) {
        return {
          ...prev,
          isConnected: isCurrentlyConnected,
          isConnecting: !initialized,
          lastPing: Date.now(),
        };
      }

      if (isCurrentlyConnected && prev.hasLostConnection) {
        return {
          ...prev,
          isConnected: true,
          isConnecting: false,
          hasLostConnection: false,
          lastPing: Date.now(),
        };
      }

      return prev;
    });
  }, [websocketActive, initialized]);

  useEffect(() => {
    const handlePong = (event: MessageEvent) => {
      try {
        const sanitizedData = event.data.replace(/\bNaN\b/g, "null");
        const data = JSON.parse(sanitizedData);
        if (data.type === "pong") {
          setStatus((prev) => ({
            ...prev,
            lastPing: Date.now(),
          }));
        }
      } catch (e) {
        console.error("Error handling pong message:", e);
      }
    };

    if (websocketClient.ws) {
      websocketClient.ws.addEventListener("message", handlePong);
    }
    const pingInterval = setInterval(() => {
      if (websocketClient && status.isConnected) {
        websocketClient.sendMessage({ type: "ping" });
      }
    }, 15000);

    const statusCheckInterval = setInterval(checkConnection, 1000);

    return () => {
      if (pingInterval) clearInterval(pingInterval);
      if (statusCheckInterval) clearInterval(statusCheckInterval);
      if (websocketClient.ws) {
        websocketClient.ws.removeEventListener("message", handlePong);
      }
    };
  }, [websocketClient, status.isConnected, checkConnection]);

  if (!status.isConnected || status.isConnecting || status.hasLostConnection) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-100">
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-0">
          <img
            src="/img/AE_Logo_White.png"
            alt="Alpine Eagle Logo"
            className="opacity-30 w-full h-full object-contain"
          />
        </div>

        <div className="bg-[#1A1A1A59] p-8 rounded-lg shadow-xl max-w-md w-full mx-4 border border-gray-800 relative z-10">
          {status.isConnecting ? (
            <>
              <div className="flex items-center justify-center mb-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-white"></div>
              </div>
              <h2 className="text-xl font-semibold text-white text-center mb-2">
                {status.reconnectAttempts > 0
                  ? "Reconnecting..."
                  : "Establishing Connection"}
              </h2>
              <p className="text-gray-400 text-center">
                {status.reconnectAttempts > 0
                  ? "Attempting to reconnect to the Ground Control Station..."
                  : "Connecting to the Ground Control Station..."}
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center justify-center mb-4">
                <div className="h-12 w-12 rounded-full bg-gray-800 flex items-center justify-center">
                  <svg
                    className="w-6 h-6 text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </div>
              </div>
              <h2 className="text-xl font-semibold text-white text-center mb-2">
                Connection Lost
              </h2>
              <p className="text-gray-400 text-center mb-6">
                The connection to the Ground Control Station has been lost.
                Please check your network connection and try again.
              </p>
              <div className="flex justify-center">
                <button
                  onClick={handleRetryConnection}
                  className="px-6 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-md transition-colors duration-200 flex items-center space-x-2"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  <span>Retry Connection</span>
                </button>
              </div>
              <p className="text-sm text-gray-500 text-center mt-4">
                Attempt {status.reconnectAttempts + 1}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return null;
};

export default ConnectionGuardian;
