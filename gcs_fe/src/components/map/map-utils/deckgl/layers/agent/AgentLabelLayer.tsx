import { TextLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";

interface AgentLabelLayerProps {
  agentId: string;
  position: [number, number];
  isOffline: boolean;
  hasCurrentData: boolean;
  hasVisnavPosition?: boolean;
  isVisnavTracking?: boolean;
}

export const createAgentLabelLayer = (props: AgentLabelLayerProps): Layer => {
  const {
    agentId,
    position,
    isOffline,
    hasCurrentData,
    hasVisnavPosition,
    isVisnavTracking,
  } = props;

  const opacity = hasVisnavPosition && isVisnavTracking ? 140 : 255;

  return new TextLayer({
    id: `deckgl-agent-label-${agentId}`,
    data: [
      {
        position,
        agentId,
        isOffline,
        hasCurrentData,
        hasVisnavPosition,
      },
    ],
    getPosition: (d: Record<string, unknown>) => {
      const pos = d.position as [number, number];
      return pos;
    },
    getText: (d: Record<string, unknown>) => {
      const agentId = d.agentId as string;
      return agentId;
    },
    getSize: 16,
    getColor: [255, 255, 255, opacity],
    getAngle: 0,
    textAnchor: "middle",
    alignmentBaseline: "top",
    getPixelOffset: [0, -20],
    fontFamily: "Roboto, Arial, sans-serif",
    fontWeight: "bold",
    outlineWidth: 5,
    outlineColor: [0, 0, 0, 255],
    getTextAnchor: "middle",
    pickable: false,
    fontSettings: {
      sdf: true,
    },
    updateTriggers: {
      getColor: [opacity],
    },
  });
};
