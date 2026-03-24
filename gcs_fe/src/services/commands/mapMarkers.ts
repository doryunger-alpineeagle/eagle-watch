import store from "../../store";
import { MapMarker, MarkerDataAction } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";
import { updateMarkerOrbiting } from "../../store/mapMarkersSlice";

export const mapMarkersMessages = {
  scanMarkerArea: (markerData: MapMarker, isEnabled: boolean) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = isEnabled
      ? gcsTypes.MessageTypes.markerActionEnabled
      : gcsTypes.MessageTypes.markerActionDisabled;

    const message: MarkerDataAction = {
      type: messageType,
      payload: {
        agent_id: "node_manager",
        data: markerData,
        command_type: "scan",
      },
    };

    websocketClient.sendMessage(message);
  },
  orbitMarkerArea: (markerData: MapMarker, isEnabled: boolean) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = isEnabled
      ? gcsTypes.MessageTypes.markerActionEnabled
      : gcsTypes.MessageTypes.markerActionDisabled;

    store.dispatch(
      updateMarkerOrbiting({
        markerId: markerData.id,
        orbiting: isEnabled,
      }),
    );

    const message: MarkerDataAction = {
      type: messageType,
      payload: {
        agent_id: "node_manager",
        data: markerData,
        command_type: "orbit",
      },
    };

    websocketClient.sendMessage(message);
  },
};
