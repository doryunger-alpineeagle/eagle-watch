import { store } from "../../../../../store";
import { setAppState } from "../../../../../store/appDataSlice";
import { addLayerToAgent } from "../../../../../store/layerManagementSlice";
import type { SwarmDataResponseType } from "../../../../../types";
import maplibregl from "maplibre-gl";
import { LAYER_CONSTANTS } from "../layerConstants";
import {
  calculate3DDistance,
  calculateDangerLevel,
  extractAgentPosition,
} from "../../../../../utils/geometryUtils";

let previousCollisionStates: Record<string, string> = {};

const getAGLAltitude = (agentId: string, agentsData: SwarmDataResponseType) => {
  const homePosition = agentsData.home_position as
    | { altitude: number }
    | undefined;
  const agentData = agentsData[agentId] as
    | {
        global_position: {
          lat: number;
          lon: number;
          alt: number;
          agl?: number;
        };
      }
    | undefined;

  if (!agentData?.global_position) {
    return 0;
  }

  if (agentData.global_position.agl !== undefined) {
    return agentData.global_position.agl;
  }

  if (!homePosition) {
    return 0;
  }

  return agentData.global_position.alt - homePosition.altitude;
};

export const detectAgentCollisions = (
  agentsData: SwarmDataResponseType,
  map?: maplibregl.Map | null,
) => {
  const collisionStates: Record<string, string> = {};
  const agentIds = Object.keys(agentsData);

  if (agentIds.length < 2) {
    return collisionStates;
  }

  const hasHomePosition =
    agentsData.home_position &&
    typeof agentsData.home_position === "object" &&
    "altitude" in agentsData.home_position;

  if (!hasHomePosition) {
    return collisionStates;
  }

  const hasAllAgentData = agentIds.every((agentId) => {
    const agentData = agentsData[agentId];
    return (
      agentData &&
      typeof agentData === "object" &&
      "global_position" in agentData &&
      agentData.global_position &&
      typeof agentData.global_position === "object" &&
      "lat" in agentData.global_position &&
      "lon" in agentData.global_position &&
      "alt" in agentData.global_position
    );
  });

  if (!hasAllAgentData) {
    return collisionStates;
  }

  for (let i = 0; i < agentIds.length; i++) {
    const agent1Id = agentIds[i];
    const agentAGLAltitude = getAGLAltitude(agent1Id, agentsData);

    if (isNaN(agentAGLAltitude) || agentAGLAltitude < 20) {
      continue;
    }

    if (collisionStates[agent1Id]) {
      continue;
    }

    const agent1Data = agentsData[agent1Id];
    const agent1Pos = extractAgentPosition(agent1Data);

    if (!agent1Pos) {
      collisionStates[agent1Id] = "safe";
      continue;
    }

    for (let j = i + 1; j < agentIds.length; j++) {
      const agent2Id = agentIds[j];

      if (collisionStates[agent2Id]) {
        continue;
      }

      const agent2Data = agentsData[agent2Id];
      const agent2Pos = extractAgentPosition(agent2Data);

      if (!agent2Pos) continue;

      const distance = calculate3DDistance(agent1Pos, agent2Pos);
      const dangerLevel = calculateDangerLevel(distance);

      if (dangerLevel !== "safe") {
        collisionStates[agent1Id] = dangerLevel;
        collisionStates[agent2Id] = dangerLevel;

        if (dangerLevel.includes("% danger")) {
          const dangerPercent = parseInt(dangerLevel);

          if (
            !isNaN(dangerPercent) &&
            dangerPercent > LAYER_CONSTANTS.COLLISION.SEVERITY_THRESHOLD
          ) {
            store.dispatch(
              addLayerToAgent({ agentId: agent1Id, layerType: "altitude" }),
            );
            store.dispatch(
              addLayerToAgent({ agentId: agent2Id, layerType: "altitude" }),
            );

            const previousState1 = previousCollisionStates[agent1Id] || "safe";
            const previousState2 = previousCollisionStates[agent2Id] || "safe";

            const wasBelowThreshold1 =
              !previousState1.includes("% danger") ||
              parseInt(previousState1) <
                LAYER_CONSTANTS.COLLISION.SEVERITY_THRESHOLD;
            const wasBelowThreshold2 =
              !previousState2.includes("% danger") ||
              parseInt(previousState2) <
                LAYER_CONSTANTS.COLLISION.SEVERITY_THRESHOLD;

            if (
              (wasBelowThreshold1 || wasBelowThreshold2) &&
              map &&
              agent1Data &&
              typeof agent1Data === "object"
            ) {
              const agentData = agent1Data as Record<string, unknown>;
              if (
                agentData.global_position &&
                typeof agentData.global_position === "object"
              ) {
                const position = agentData.global_position as {
                  lat: number;
                  lon: number;
                };

                if (
                  position.lat !== 0 &&
                  position.lon !== 0 &&
                  Math.abs(position.lat) > 0.001 &&
                  Math.abs(position.lon) > 0.001 &&
                  !isNaN(position.lat) &&
                  !isNaN(position.lon)
                ) {
                  map.flyTo({
                    center: [position.lon, position.lat],
                    zoom: 14,
                    duration: 2000,
                  });
                }
              }
            }
          }
        }

        break;
      }
    }

    if (!collisionStates[agent1Id]) {
      collisionStates[agent1Id] = "safe";
    }
  }

  previousCollisionStates = { ...collisionStates };

  return collisionStates;
};

export const updateCollisionStates = (
  agentsData: SwarmDataResponseType,
  map?: maplibregl.Map | null,
) => {
  if (!agentsData || Object.keys(agentsData).length === 0) {
    return;
  }

  const collisionStates = detectAgentCollisions(agentsData, map);

  store.dispatch(
    setAppState({
      agentCollisionStates: collisionStates,
    }),
  );
};

export const getCollisionColor = (
  agentId: string,
  collisionStates: Record<string, string>,
): [number, number, number, number] => {
  const state = collisionStates[agentId];
  if (!state || state === "safe") {
    return [0, 0, 0, 180];
  }

  if (state.includes("% danger")) {
    const dangerPercent = parseInt(state);
    if (isNaN(dangerPercent)) {
      return [0, 0, 0, 180];
    }

    const redIntensity = Math.round((dangerPercent / 100) * 255);
    return [redIntensity, 0, 0, 180];
  }

  return [0, 0, 0, 180];
};
