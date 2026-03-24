import { IconLayer, TextLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import store from "../../../../../../store";

interface VisnavIconLayerProps {
  agentId: string;
  position: [number, number];
  yaw: number;
  status: "green" | "yellow" | "red" | "grey" | null;
  hasPosition: boolean;
}

export const createVisnavIconLayer = (
  props: VisnavIconLayerProps,
): Layer | null => {
  const { agentId, position, yaw, status, hasPosition } = props;

  if (!hasPosition || !position || position[0] === 0 || position[1] === 0) {
    return null;
  }

  const agentType = store.getState().appData.appState.agentType as string;

  const iconName = agentType === "uav" ? "agent-icon" : "agent-mr-icon";

  return new IconLayer({
    id: `deckgl-visnav-${agentId}`,
    data: [
      {
        position,
        agentId,
        status,
        yaw,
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
    getColor: (d: Record<string, unknown>) => {
      const status = d.status as string;
      const alpha = status === "green" ? 255 : 160;
      if (status === "green") return [0, 255, 0, alpha];
      if (status === "yellow") return [255, 255, 102, alpha];
      if (status === "red") return [255, 140, 0, alpha];
      return [128, 128, 128, alpha];
    },
    updateTriggers: {
      getColor: [status],
    },
  });
};

interface VisnavLabelLayerProps {
  agentId: string;
  position: [number, number];
  hasPosition: boolean;
  isTracking?: boolean;
}

export const createVisnavLabelLayer = (
  props: VisnavLabelLayerProps,
): Layer | null => {
  const { agentId, position, hasPosition, isTracking } = props;

  if (!hasPosition || !position || position[0] === 0 || position[1] === 0) {
    return null;
  }

  const alpha = isTracking ? 255 : 140;

  return new TextLayer({
    id: `deckgl-visnav-label-${agentId}`,
    data: [
      {
        position,
        agentId,
        text: agentId,
      },
    ],
    getPosition: (d: Record<string, unknown>) => {
      const pos = d.position as [number, number];
      return pos;
    },
    getText: (d: Record<string, unknown>) => {
      const text = d.text as string;
      return text;
    },
    getSize: 16,
    getColor: [255, 255, 255, alpha],
    getAngle: 0,
    textAnchor: "middle",
    alignmentBaseline: "bottom",
    getPixelOffset: [0, -35],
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
      getColor: [alpha],
    },
  });
};

interface VisnavSubLabelLayerProps {
  agentId: string;
  position: [number, number];
  hasPosition: boolean;
  isTracking?: boolean;
}

export const createVisnavSubLabelLayer = (
  props: VisnavSubLabelLayerProps,
): Layer | null => {
  const { agentId, position, hasPosition, isTracking } = props;

  if (!hasPosition || !position || position[0] === 0 || position[1] === 0) {
    return null;
  }

  const alpha = isTracking ? 255 : 140;

  return new TextLayer({
    id: `deckgl-visnav-sublabel-${agentId}`,
    data: [
      {
        position,
        agentId,
      },
    ],
    getPosition: (d: Record<string, unknown>) => {
      const pos = d.position as [number, number];
      return pos;
    },
    getText: () => "Visual Navigation",
    getSize: 14,
    getColor: [255, 255, 255, alpha],
    getAngle: 0,
    textAnchor: "middle",
    alignmentBaseline: "top",
    getPixelOffset: [0, -18],
    fontFamily: "Roboto, Arial, sans-serif",
    fontWeight: "bold",
    outlineWidth: 4,
    outlineColor: [0, 0, 0, 255],
    getTextAnchor: "middle",
    pickable: false,
    fontSettings: {
      sdf: true,
    },
    updateTriggers: {
      getColor: [alpha],
    },
  });
};

interface VisnavStatusLabelLayerProps {
  agentId: string;
  position: [number, number];
  status: "green" | "yellow" | "red" | "grey" | null;
  statusText: string | null;
  hasPosition: boolean;
}

export const createVisnavStatusLabelLayer = (
  props: VisnavStatusLabelLayerProps,
): Layer | null => {
  const { agentId, position, status, statusText, hasPosition } = props;

  if (!hasPosition || !position || position[0] === 0 || position[1] === 0) {
    return null;
  }

  const getDisplayText = (
    statusColor: "green" | "yellow" | "red" | "grey" | null,
    rawStatus: string | null,
  ): string => {
    if (statusColor === "green") return "TRACKING";
    if (rawStatus) return rawStatus.toUpperCase();
    return "NO DATA";
  };

  const getStatusColor = (
    status: "green" | "yellow" | "red" | "grey" | null,
  ): [number, number, number, number] => {
    if (status === "green") return [0, 255, 0, 255];
    if (status === "yellow") return [255, 255, 102, 255];
    if (status === "red") return [255, 100, 100, 255];
    return [128, 128, 128, 255];
  };

  return new TextLayer({
    id: `deckgl-visnav-status-label-${agentId}`,
    data: [
      {
        position,
        agentId,
        status,
        statusText: getDisplayText(status, statusText),
        statusColor: getStatusColor(status),
      },
    ],
    getPosition: (d: Record<string, unknown>) => {
      const pos = d.position as [number, number];
      return pos;
    },
    getText: (d: Record<string, unknown>) => {
      const statusText = d.statusText as string;
      return statusText;
    },
    getSize: 14,
    getColor: (d: Record<string, unknown>) => {
      const statusColor = d.statusColor as [number, number, number, number];
      return statusColor;
    },
    getAngle: 0,
    textAnchor: "middle",
    alignmentBaseline: "top",
    getPixelOffset: [0, 25],
    fontFamily: "Roboto, Arial, sans-serif",
    fontWeight: "bold",
    outlineWidth: 4,
    outlineColor: [0, 0, 0, 255],
    getTextAnchor: "middle",
    pickable: false,
    fontSettings: {
      sdf: true,
    },
  });
};
