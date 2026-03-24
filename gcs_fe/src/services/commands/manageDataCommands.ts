import store from "../../store";
import { ManageDataMessage } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";

export const manageDataCommands = {
  removeData: (criteria: string[]) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = gcsTypes.MessageTypes.manageData;

    const message: ManageDataMessage = {
      type: messageType,
      payload: {
        action: "REMOVE",
        criteria: criteria,
        agent_id: "BE",
      },
    };
    websocketClient.sendMessage(message);
  },

  updateData: (criteria: string[], value: unknown) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = gcsTypes.MessageTypes.manageData;

    const message: ManageDataMessage = {
      type: messageType,
      payload: {
        action: "UPDATE",
        criteria: criteria,
        value: value,
        agent_id: "BE",
      },
    };
    websocketClient.sendMessage(message);
  },
};
