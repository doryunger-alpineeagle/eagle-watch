import { IconLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import { store } from "../../../../../../store";

interface AgentIconLayerProps {
  agentId: string;
  position: [number, number];
  yaw: number;
  isOffline: boolean;
  hasCurrentData: boolean;
  hasVisnavPosition?: boolean;
  isVisnavTracking?: boolean;
}

export const createAgentIconLayer = (props: AgentIconLayerProps): Layer => {
  const {
    agentId,
    position,
    yaw,
    isOffline,
    hasCurrentData,
    hasVisnavPosition,
    isVisnavTracking,
  } = props;

  const agentType = store.getState().appData.appState.agentType as string;

  const iconName = isOffline
    ? agentType === "uav"
      ? "agent-offline-icon"
      : "agent-mr-offline-icon"
    : agentType === "uav"
      ? "agent-icon"
      : "agent-mr-icon";

  const opacity = hasVisnavPosition && isVisnavTracking ? 160 : 255;

  return new IconLayer({
    id: `deckgl-agent-${agentId}`,
    data: [
      {
        position,
        agentId,
        status: hasCurrentData ? "active" : "inactive",
        yaw,
        isOffline,
        hasCurrentData,
        hasVisnavPosition,
      },
    ],
    getPosition: (d: Record<string, unknown>) => d.position as [number, number],
    getIcon: () => iconName,
    getSize: 20,
    sizeScale: 1,
    iconAtlas: "/icons/sprite-sheet.png",
    iconMapping: "/icons/sprite-sheet.json",
    pickable: false,
    billboard: false,
    getPixelOffset: [0, 0],
    getAngle: yaw * -1,
    getColor: [255, 255, 255, opacity],
    updateTriggers: {
      getColor: [opacity],
    },
  });
};
