import { MessagePayload } from "../../types";

export interface PushedMissionCommandProps {
  commandType: string;
  minimumWaypoint: number;
  id: number;
  payload?: MessagePayload | null;
  exceptionAgents: string[];
}

export const generatePushedMissionCommand = (
  props: PushedMissionCommandProps[],
) => {
  return props.map((prop) => ({
    command: {
      command_type: prop.commandType,
      payload: prop.payload ?? null,
    },
    minimum_waypoint: prop.minimumWaypoint,
    deployed_agents: [],
    exception_agents: prop.exceptionAgents,
    id: prop.id,
  }));
};
