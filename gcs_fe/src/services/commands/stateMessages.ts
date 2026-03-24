import store from "../../store";
import { StateModeUpdateMessage } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";

export const stateUpdateMessages = {
  updateStateMode: (
    agentId: string,
    data: { [state: string]: string | boolean | number },
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = gcsTypes.MessageTypes.stateModeUpdate;

    const message: StateModeUpdateMessage = {
      type: messageType,
      payload: {
        agent_id: agentId,
        data: data,
      },
    };
    websocketClient.sendMessage(message);
  },
};
