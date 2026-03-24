import { MarkerInteractionConfig } from "./types";

export const DEFAULT_MARKER_CONFIG: MarkerInteractionConfig = {
  minRadius: 50,
  maxRadius: 500,
  minAltitude: 1,
  maxAltitude: 500,
  zoomThreshold: 12,
  altitudeEditThreshold: 12,
  radiusEditThreshold: 13,
  updateThreshold: 16,
  hoverDistance: 50,
};

export const MARKER_COLORS = ["#F52525FF", "#EB18CFFF", "#D4E917FF"];
export const SCANNING_COLORS = ["#FF8C00FF", "#FF4500FF", "#FFA500FF"];

export const DEFAULT_MARKER_PROPERTIES = {
  radius: 250,
  altitude: 150,
  maxMarkers: 3,
};

export const LAYER_PREFIXES = {
  lookout: "lookout-layer",
  circle: "lookout-circle-layer",
  delete: "delete-layer",
  source: {
    marker: "lookout-layer",
    circle: "lookout-circle-source",
    delete: "delete-source",
  },
};

export const CURSOR_TYPES = {
  default: "default",
  grab: "grab",
  grabbing: "grabbing",
  pointer: "pointer",
  neswResize: "nesw-resize",
  nsResize: "ns-resize",
  notAllowed: "not-allowed",
} as const;

export const TEXT_COLORS = {
  valid: "#FFFFFF",
  invalid: "#FF0000",
  warning: "#FFE600",
} as const;

export const UPDATE_THRESHOLDS = {
  position: 0.00001,
  altitude: 1,
  radius: 1,
  time: 0,
} as const;

export const LAYER_OPACITY = {
  visible: 1,
  hidden: 0,
  semiTransparent: 0.3,
} as const;

export const TEXT_TEMPLATES = {
  radius: (value: number) => `Radius:\n${Math.round(value)}m`,
  altitude: (value: number) => `AMSL:\n${Math.round(value)}m`,
  markerInfo: (radius: number, altitude: number) =>
    `Radius:${Math.round(radius)}m\nAMSL:${Math.round(altitude)}m`,
} as const;
