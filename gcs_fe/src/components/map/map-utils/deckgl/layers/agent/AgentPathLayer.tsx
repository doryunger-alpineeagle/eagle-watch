import { PathLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";

interface AgentPathLayerProps {
  agentId: string;
  segment: [number, number][];
  segmentIndex: number;
  type: "older" | "recent" | "outline";
}

export const createAgentPathLayer = (props: AgentPathLayerProps): Layer => {
  const { agentId, segment, segmentIndex, type } = props;

  const getLayerConfig = () => {
    switch (type) {
      case "older":
        return {
          id: `deckgl-agent-path-${agentId}-older-${segmentIndex}`,
          color: [1, 162, 157, 255],
          width: 7,
          widthMinPixels: 3,
          widthMaxPixels: 8,
        };
      case "recent":
        return {
          id: `deckgl-agent-path-${agentId}-recent-${segmentIndex}`,
          color: [0, 255, 255, 180],
          width: 7,
          widthMinPixels: 3,
          widthMaxPixels: 8,
        };
      case "outline":
        return {
          id: `deckgl-agent-path-${agentId}-outline-recent-${segmentIndex}`,
          color: [20, 20, 20, 200],
          width: 13,
          widthMinPixels: 4,
          widthMaxPixels: 10,
        };
      default:
        return {
          id: `deckgl-agent-path-${agentId}-${type}-${segmentIndex}`,
          color: [128, 128, 128, 255],
          width: 5,
          widthMinPixels: 2,
          widthMaxPixels: 6,
        };
    }
  };

  const config = getLayerConfig();

  return new PathLayer({
    id: config.id,
    data: [
      {
        path: segment,
        agentId,
        segmentIndex,
      },
    ],
    getPath: (d: Record<string, unknown>) => d.path as [number, number][],
    getColor: config.color as [number, number, number, number],
    getWidth: config.width,
    widthMinPixels: config.widthMinPixels,
    widthMaxPixels: config.widthMaxPixels,
    minZoom: 10,
  });
};
