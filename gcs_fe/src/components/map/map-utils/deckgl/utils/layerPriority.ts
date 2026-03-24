import type { Layer } from "@deck.gl/core";

export const sortLayersByPriority = (layers: Layer[]) => {
  return layers.sort((a, b) => {
    const getPriority = (layerId: string) => {
      if (layerId.includes("agent-radar-fov")) return 1;
      if (layerId.includes("agent-radar-beams")) return 2;
      if (layerId.includes("agent-camera-fov")) return 3;
      if (layerId.includes("agent-path")) return 4;
      if (layerId.includes("agent-altitude")) return 5;
      if (layerId.includes("agent-label")) return 12;
      if (layerId.includes("agent")) return 12;
      if (layerId.includes("detection-ring-shadow")) return 13;
      if (layerId.includes("detection-ring")) return 14;
      if (layerId.includes("detection-line")) return 15;
      if (layerId.includes("detection-path")) return 16;
      if (layerId.includes("detection-icon")) return 17;
      if (layerId.includes("detection-label")) return 18;

      return 5;
    };

    return getPriority(a.id) - getPriority(b.id);
  });
};
