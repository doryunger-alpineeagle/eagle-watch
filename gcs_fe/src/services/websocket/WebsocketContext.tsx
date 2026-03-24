import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import websocketClient from "./websocketClientInstance";

interface WebSocketContextProps {
  websocketClient: typeof websocketClient;
  initialized: boolean;
}

const WebSocketContext = createContext<WebSocketContextProps | undefined>(
  undefined,
);

interface WebSocketProviderProps {
  children: ReactNode;
}

export const WebSocketProvider: React.FC<WebSocketProviderProps> = ({
  children,
}) => {
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    websocketClient.connect();

    const fetchConfig = async () => {
      websocketClient.sendMessage({
        type: "config",
        command_type: "",
        agent_id: "",
        payload: {},
      });
      websocketClient.onMessage((message) => {
        // Ignore binary frames
        if (message instanceof ArrayBuffer) {
          return;
        }
        // Now message is ReceivedWSMessage
        if (message.type === "config") {
          setInitialized(true);
        }
      });
    };

    fetchConfig();
  }, [websocketClient]);

  return (
    <WebSocketContext.Provider value={{ websocketClient, initialized }}>
      {children}
    </WebSocketContext.Provider>
  );
};

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error("useWebSocket must be used within a WebSocketProvider");
  }
  return context;
};
