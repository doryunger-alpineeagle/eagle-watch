import store from "../../store";
import { WSMessage, MessagePayload, PushedMissionType } from "../../types";
import websocketClient from "../websocket/websocketClientInstance";

export const swarmCommands = {
  createSwarm: (
    swarm_id: string,
    agents: string[],
    new_home_position?: { [key: string]: number },
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.swarmCommand,
      command_type: gcsTypes.CommandTypes.createSwarm,
      agent_id: swarm_id,
      payload: {
        agents,
        new_home_position: new_home_position || {},
      },
    };
    websocketClient.sendMessage(message);
  },
  setInitialHomePosition: (
    swarm_id: string,
    newHomePosition: { [key: string]: number },
    agents: string[],
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.agentCommand,
      command_type: gcsTypes.CommandTypes.setInitialHomePosition,
      agent_id: swarm_id,
      payload: {
        waypoint: newHomePosition,
        agents,
      },
    };
    websocketClient.sendMessage(message);
  },
  initiateMissionItems: (
    swarm_id: string,
    payload: {
      geofence: MessagePayload;
      appDepDirections: MessagePayload;
      pushedMissions: PushedMissionType[];
      orbit: MessagePayload;
    },
    agents: string[],
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.swarmCommand,
      command_type: gcsTypes.CommandTypes.initiateMissionItems,
      agent_id: swarm_id,
      payload: {
        geofence: payload.geofence,
        directions: payload.appDepDirections,
        pushed_missions: payload.pushedMissions,
        orbit: payload.orbit,
        agents,
      },
    };
    websocketClient.sendMessage(message);
  },
  startMission: (swarm_id: string, agents: string[]) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.agentCommand,
      command_type: gcsTypes.CommandTypes.startMission,
      agent_id: swarm_id,
      payload: { agents },
    };
    websocketClient.sendMessage(message);
  },
  updatePushedMissions: (
    swarm_id: string,
    payload: { pushedMission: PushedMissionType[] },
    agents: string[],
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.pushedMission,
      command_type: gcsTypes.CommandTypes.updatePushedMissions,
      agent_id: swarm_id,
      payload: { pushed_missions: payload.pushedMission, agents },
    };
    websocketClient.sendMessage(message);
  },
  stopPushedMission: (
    swarm_id: string,
    payload: { pushedMission: PushedMissionType[] },
    agents: string[],
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.pushedMission,
      command_type: gcsTypes.CommandTypes.stopPushedMission,
      agent_id: swarm_id,
      payload: { pushed_missions: payload.pushedMission, agents },
    };
    websocketClient.sendMessage(message);
  },
  createCircleGeofence: (
    swarm_id: string,
    payload: { center_lat: number; center_lon: number },
    agents: string[],
  ) => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.agentCommand,
      command_type: gcsTypes.CommandTypes.createCircleGeofence,
      agent_id: swarm_id,
      payload: {
        center_lat: payload.center_lat,
        center_lon: payload.center_lon,
        agents,
      },
    };
    websocketClient.sendMessage(message);
  },
  startEaglePilot: () => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.eaglePilotCommand,
      command_type: gcsTypes.CommandTypes.startEaglePilot,
      agent_id: "node_manager",
      payload: {},
    };
    websocketClient.sendMessage(message);
  },

  stopEaglePilot: () => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.eaglePilotCommand,
      command_type: gcsTypes.CommandTypes.stopEaglePilot,
      agent_id: "node_manager",
      payload: {},
    };
    websocketClient.sendMessage(message);
  },

  requestEaglePilotStatus: () => {
    const gcsTypes = store.getState().gcsTypes;
    const message: WSMessage = {
      type: gcsTypes.MessageTypes.eaglePilotCommand,
      command_type: gcsTypes.CommandTypes.requestEaglePilotStatus,
      agent_id: "node_manager",
      payload: { request: true },
    };
    websocketClient.sendMessage(message);
  },
};
