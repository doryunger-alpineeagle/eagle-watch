import { AgentWithStatus } from "./types";
import { calculateHomeDistance } from "../../../utils/geometryUtils";

export const getHomeDistance = (agent: AgentWithStatus): string => {
  if (
    !agent ||
    !agent._isActive ||
    typeof agent.global_position !== "object" ||
    typeof agent.home_position !== "object" ||
    !agent.global_position ||
    !agent.home_position
  ) {
    return "N/A";
  }

  const distance = calculateHomeDistance(
    agent.home_position as {
      latitude: number;
      longitude: number;
      altitude: number;
    },
    agent.global_position as {
      lat: number;
      lon: number;
      alt: number;
    },
  );

  return distance ? `${distance} m` : "N/A";
};
