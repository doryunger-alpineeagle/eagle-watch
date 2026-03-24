import store from "../../store";
import { MapMarker, MarkersDataMessage, AgentPathPoint } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";

export const dataUtilityMessages = {
  updateMarkersData: (agentId: string, data: MapMarker[]) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = gcsTypes.MessageTypes.updateData;
    const message: MarkersDataMessage = {
      type: messageType,
      payload: {
        agent_id: agentId,
        key: "map_markers",
        data: data,
      },
    };
    websocketClient.sendMessage(message);
  },

  updatePathData: (agentId: string, data: AgentPathPoint[]) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = gcsTypes.MessageTypes.updateData;
    const message = {
      type: messageType,
      payload: {
        agent_id: agentId,
        key: `${agentId}_agent_path`,
        data: data,
      },
    };
    websocketClient.sendMessage(message);
  },
};
