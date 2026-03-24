import store from "../../store";
import { WSMessage } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";
const gcsTypes = store.getState().gcsTypes;
export const agentCommands = {
  startMission: (swarm_id: string, agents: string[]) => {
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.agentCommand,
      command_type: gcsTypes.CommandTypes.startMission,
      agent_id: swarm_id,
      payload: {
        agents: agents,
      },
    };
    websocketClient.sendMessage(message);
  },
  returnToLaunch: (swarm_id: string, agent_id: string) => {
    console.log(gcsTypes.CommandTypes);
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.agentCommand,
      command_type: gcsTypes.CommandTypes.returnToLaunchCommand,
      agent_id: swarm_id,
      payload: {
        agents: [agent_id],
      },
    };
    websocketClient.sendMessage(message);
  },
};
