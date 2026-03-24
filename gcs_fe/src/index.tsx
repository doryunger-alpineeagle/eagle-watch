import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import App from "./App";
import { store, persistor } from "./store";
import { PersistGate } from "redux-persist/integration/react";
import { WebSocketProvider } from "./services/websocket/WebsocketContext";
import webSocketClient from "./services/websocket/websocketClientInstance";
import Controller from "./services/controller/Controller";
import { MapProvider } from "./contexts/MapContext";
import { resetScanningModeForAllMarkers } from "./components/map/map-utils/mapMarkers";
import "./index.css";
import "./components.css";

const root = ReactDOM.createRoot(
  document.getElementById("root") as HTMLElement,
);

const ControllerInstance = new Controller(store, webSocketClient);

const Root: React.FC = () => {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <WebSocketProvider>
          <MapProvider>
            <App />
          </MapProvider>
        </WebSocketProvider>
      </PersistGate>
    </Provider>
  );
};

root.render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
window.addEventListener("beforeunload", () => {
  ControllerInstance.stopListening();
  resetScanningModeForAllMarkers();
});
