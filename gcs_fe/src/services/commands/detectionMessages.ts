import store from "../../store";
import { TargetMessage } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";

export const detectionMessages = {
  updateTargetAction: (
    agentId: string,
    targetId: string,
    targetActionEnabled: boolean,
    source: string,
    actionType?: string,
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const messageType = targetActionEnabled
      ? gcsTypes.MessageTypes.targetActionEnabled
      : gcsTypes.MessageTypes.targetActionDisabled;

    const message: TargetMessage = {
      type: messageType,
      payload: {
        agent_id: agentId,
        target_id: targetId,
        action_enabled: targetActionEnabled,
        source: source,
        action_type: actionType,
      },
    };
    websocketClient.sendMessage(message);
  },
};
