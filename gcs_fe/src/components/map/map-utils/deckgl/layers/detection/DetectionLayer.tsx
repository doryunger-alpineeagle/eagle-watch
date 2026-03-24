import { IconLayer, TextLayer, PathLayer, PolygonLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import type { PickingInfo } from "@deck.gl/core";
import type { MjolnirEvent } from "mjolnir.js";
import type {
  DetectionData,
  SwarmAgentsDataType,
} from "../../../../../../types";
import { store } from "../../../../../../store";
import { createCircleCoordinates } from "../../utils/coordinateUtils";
import { intersectionDetectionService } from "../../../../../../services/intersectionDetectionService";
import type { DetectionIconMapTransform } from "./detectionIconAngle";
import FlippableIconLayer, {
  type FlippableIconLayerProps,
} from "./FlippableIconLayer";

interface DetectionLayerProps {
  detectionId: string;
  detection: DetectionData;
  position: [number, number];
  animatedPositions: Record<string, [number, number]>;
}

interface DetectionLayerWithHandlersProps extends DetectionLayerProps {
  onHover?: (info: { object?: Record<string, unknown> }) => void;
  onClick?: (
    info: PickingInfo<Record<string, unknown>>,
    event: MjolnirEvent,
  ) => void;
  onRightClick?: (
    info: { object?: Record<string, unknown> },
    event?: MjolnirEvent,
  ) => void;
  hoveredDetection?: string | null;
  isStale?: boolean;
  staleOpacity?: number;
  detectionIconMapTransform: DetectionIconMapTransform;
  isSelected?: boolean;
}

interface DetectionFillLayerProps extends DetectionLayerProps {
  onHover?: (info: { object?: Record<string, unknown> }) => void;
  onClick?: (
    info: PickingInfo<Record<string, unknown>>,
    event: MjolnirEvent,
  ) => void;
  onRightClick?: (
    info: { object?: Record<string, unknown> },
    event?: MjolnirEvent,
  ) => void;
  isStale?: boolean;
  staleOpacity?: number;
}

const isDetectionPickable = (detectionId: string): boolean => {
  return !intersectionDetectionService.isDetectionOverlapped(detectionId);
};

const getSelectionOpacityMultiplier = (
  detectionId: string,
  isSelected: boolean,
): number => {
  const selectedDetection = store.getState().appData.appState.selectedDetection;
  if (selectedDetection) {
    return isSelected ? 1.0 : 0.5;
  }
  return 1.0;
};

export const createDetectionFillLayer = (
  props: DetectionFillLayerProps,
): Layer => {
  const {
    detectionId,
    detection,
    position,
    onHover,
    onClick,
    onRightClick,
    isStale,
    staleOpacity,
  } = props;

  if (!detectionId) {
    console.error("createDetectionFillLayer: detectionId is null or undefined");
    return new PolygonLayer({
      id: "deckgl-detection-fill-error",
      data: [],
      getPolygon: () => [],
      getFillColor: [0, 0, 0, 0],
      getLineColor: [0, 0, 0, 0],
      pickable: false,
    });
  }

  const ringRadiusMeters = 150;
  const ringCoordinates = createCircleCoordinates(
    position,
    ringRadiusMeters / 1000,
  );

  return new PolygonLayer({
    id: `deckgl-detection-fill-${detectionId}`,
    data: [
      {
        polygon: ringCoordinates,
        detectionId,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
        source: detection.source || "unknown",
        isStale: isStale || false,
        staleOpacity: staleOpacity || 1.0,
      },
    ],
    getPolygon: (d: Record<string, unknown>) => d.polygon as [number, number][],
    getFillColor: (d: Record<string, unknown>) => {
      const opacity = (d.staleOpacity as number) || 1.0;
      return [0, 0, 0, Math.round(0 * opacity)];
    },
    getLineColor: (d: Record<string, unknown>) => {
      const opacity = (d.staleOpacity as number) || 1.0;
      return [0, 0, 0, Math.round(0 * opacity)];
    },
    pickable: isDetectionPickable(detectionId),
    onHover,
    onClick,
    onRightClick,
  });
};

export const createDetectionIconLayer = (
  props: DetectionLayerWithHandlersProps,
): Layer => {
  const {
    detectionId,
    detection,
    position,
    onHover,
    onClick,
    onRightClick,
    isStale,
    staleOpacity,
    detectionIconMapTransform,
    isSelected,
  } = props;

  const isConfirmed = detection.is_confirmed || false;
  const isApproaching = detection.is_approaching || false;
  const source = detection.source || "unknown";
  const finalOpacity = (staleOpacity as number) || 1.0;

  if (!detectionId) {
    console.error("createDetectionIconLayer: detectionId is null or undefined");
    return new IconLayer({
      id: "deckgl-detection-icon-error",
      data: [],
      getIcon: () => "",
      getPosition: () => [0, 0],
      getSize: () => 0,
      pickable: false,
    });
  }

  const flippableIconProps: FlippableIconLayerProps<Record<string, unknown>> = {
    id: `deckgl-detection-icon-${detectionId}`,
    data: [
      {
        position,
        detectionId,
        heading: detection.heading || 0,
        iconAngleDeg: detectionIconMapTransform.angleDeg,
        iconFlipHorizontal: detectionIconMapTransform.flipHorizontal,
        isConfirmed,
        isApproaching,
        isFollow: detection.is_follow || false,
        source,
        isSelected,
        isStale,
        staleOpacity: finalOpacity,
      },
    ],
    getPosition: (d) => d.position as [number, number],
    getIcon: (d) => {
      const isConfirmed = d.isConfirmed as boolean;
      const isApproaching = d.isApproaching as boolean;
      const isFollow = d.isFollow as boolean;
      const source = d.source as string;
      const detectionId = d.detectionId as string;
      const isSelected = d.isSelected as boolean;
      const selectedDetection =
        store.getState().appData.appState.selectedDetection;
      const useTint = selectedDetection && !isSelected;
      const scanningMarker = store.getState().mapMarkers.scanningMarker;
      const isScanning = scanningMarker === `detection-${detectionId}`;

      if (isScanning)
        return useTint
          ? "c-scanning-detection-tint-icon"
          : "scanning-detection-icon";
      if (isConfirmed || isFollow)
        return useTint ? "c-hostile-uav-tint-icon" : "c-hostile-uav-icon";
      if (isApproaching) return "c-apprached-detection-icon";
      if (source === "sentinel")
        return useTint ? "c-unknown-uav-tint-icon" : "c-unknown-uav-icon";
      return useTint
        ? "c-unknown-external-uav-tint-icon"
        : "c-unknown-external-uav-icon";
    },
    getSize: (d) => {
      const detectionId = d.detectionId as string;
      const scanningMarker = store.getState().mapMarkers.scanningMarker;
      const isScanning = scanningMarker === `detection-${detectionId}`;

      if (isScanning) {
        const time = Date.now() * 0.003;
        const pulseScale = 0.85 + 0.3 * Math.sin(time);
        return 40 * pulseScale;
      }
      return 40;
    },
    getAngle: (d) => (d.iconAngleDeg as number) || 0,
    getFlipHorizontal: (d) => ((d.iconFlipHorizontal as boolean) ? 1 : 0),
    sizeScale: 1,
    getOpacity: (d) => {
      const isSelected = d.isSelected as boolean;
      const detectionId = d.detectionId as string;
      const baseOpacity = (d.staleOpacity as number) || 1.0;
      const opacityMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      return baseOpacity * opacityMultiplier;
    },
    getColor: (d) => {
      const isConfirmed = d.isConfirmed as boolean;
      const isApproaching = d.isApproaching as boolean;
      const isFollow = d.isFollow as boolean;
      const source = d.source as string;
      const detectionId = d.detectionId as string;
      const isSelected = d.isSelected as boolean;
      const scanningMarker = store.getState().mapMarkers.scanningMarker;
      const isScanning = scanningMarker === `detection-${detectionId}`;
      const staleOp = (d.staleOpacity as number) || 1.0;
      const selectionMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      const opacity = staleOp * selectionMultiplier;

      if (isScanning) {
        const scanningColor = "#ef9417";
        const hex = scanningColor.replace("#", "");
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        return [r, g, b, Math.round(255 * opacity)];
      }

      if (isConfirmed) return [218, 76, 33, Math.round(255 * opacity)];
      if (isFollow) return [218, 76, 33, Math.round(255 * opacity)];
      if (isApproaching) return [231, 159, 136, Math.round(255 * opacity)];
      if (source === "external")
        return [108, 240, 187, Math.round(255 * opacity)];
      if (source === "sentinel")
        return [245, 53, 131, Math.round(255 * opacity)];
      return [245, 53, 131, Math.round(255 * opacity)];
    },
    iconAtlas: "/icons/sprite-sheet.png",
    iconMapping: "/icons/sprite-sheet.json",
    pickable: isDetectionPickable(detectionId),
    onHover,
    onClick,
    onRightClick,
  };

  return new FlippableIconLayer(flippableIconProps);
};

export const createDetectionLabelLayer = (
  props: DetectionLayerWithHandlersProps,
): Layer => {
  const { detectionId, detection, position } = props;

  const labelText = detection.track_id || detectionId;

  return new TextLayer({
    id: `deckgl-detection-label-${detectionId}`,
    data: [
      {
        position,
        detectionId,
        text: labelText,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
      },
    ],
    getPosition: (d: Record<string, unknown>) => d.position as [number, number],
    getText: (d: Record<string, unknown>) => d.text as string,
    getSize: 14,
    getColor: [255, 255, 255, 255],
    getAngle: 0,
    textAnchor: "middle",
    alignmentBaseline: "bottom",
    getPixelOffset: () => {
      return [0, -25];
    },
    fontFamily: "Roboto, Arial, sans-serif",
    fontWeight: "bold",
    outlineWidth: 2,
    outlineColor: [0, 0, 0, 255],
    getTextAnchor: "middle",
    pickable: false,
    fontSettings: {
      sdf: true,
    },
  });
};

export const createDetectionPathLayer = (
  props: DetectionLayerProps & { isSelected?: boolean; staleOpacity?: number },
): Layer | null => {
  const { detectionId, detection, isSelected, staleOpacity } = props;

  if (!detection.path || detection.path.length < 2) {
    return null;
  }

  const finalStaleOpacity = (staleOpacity as number) || 1.0;
  const pathCoordinates: [number, number][] = detection.path.map(
    (point: { longitude: number; latitude: number }) => [
      point.longitude,
      point.latitude,
    ],
  );

  return new PathLayer({
    id: `deckgl-detection-path-${detectionId}`,
    data: [
      {
        path: pathCoordinates,
        detectionId,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
        isFollow: detection.is_follow || false,
        source: detection.source || "unknown",
        isSelected: isSelected || false,
        staleOpacity: finalStaleOpacity,
      },
    ],
    getPath: (d: Record<string, unknown>) => d.path as [number, number][],
    getColor: (d: Record<string, unknown>) => {
      const isConfirmed = d.isConfirmed as boolean;
      const isApproaching = d.isApproaching as boolean;
      const isFollow = d.isFollow as boolean;
      const source = d.source as string;
      const detectionId = d.detectionId as string;
      const isSelected = d.isSelected as boolean;
      const staleOp = (d.staleOpacity as number) || 1.0;
      const scanningMarker = store.getState().mapMarkers.scanningMarker;
      const isScanning = scanningMarker === `detection-${detectionId}`;
      const selectionMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      const opacityMultiplier = staleOp * selectionMultiplier;

      let baseAlpha = 180;
      if (source === "external") {
        baseAlpha = 152;
      } else if (source === "sentinel") {
        baseAlpha = 152;
      }

      if (isScanning) {
        const scanningColor = "#ef9417";
        const hex = scanningColor.replace("#", "");
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        return [r, g, b, Math.round(baseAlpha * opacityMultiplier)];
      }
      if (isConfirmed)
        return [218, 76, 33, Math.round(baseAlpha * opacityMultiplier)];
      if (isFollow)
        return [218, 76, 33, Math.round(baseAlpha * opacityMultiplier)];
      if (isApproaching)
        return [231, 159, 136, Math.round(baseAlpha * opacityMultiplier)];
      if (source === "external")
        return [108, 240, 187, Math.round(baseAlpha * opacityMultiplier)];
      if (source === "sentinel")
        return [245, 53, 131, Math.round(baseAlpha * opacityMultiplier)];
      return [245, 53, 131, Math.round(baseAlpha * opacityMultiplier)];
    },
    getWidth: 3,
    widthMinPixels: 2,
    widthMaxPixels: 6,
    minZoom: 9,
  });
};

export const createDetectionLineLayer = (
  props: DetectionLayerProps & { isSelected?: boolean; staleOpacity?: number },
): Layer | null => {
  const {
    detectionId,
    detection,
    animatedPositions,
    isSelected,
    staleOpacity,
  } = props;

  const finalStaleOpacity = (staleOpacity as number) || 1.0;
  const currentPosition = animatedPositions[detectionId] || [
    detection.longitude,
    detection.latitude,
  ];

  const sourceAgent = store.getState().swarmData.agentsData[
    detection.source || ""
  ] as SwarmAgentsDataType;

  if (!sourceAgent || !sourceAgent.global_position) {
    return null;
  }

  const sourcePosition: [number, number] = [
    sourceAgent.global_position.lon as number,
    sourceAgent.global_position.lat as number,
  ];

  const linePath: [number, number][] = [sourcePosition, currentPosition];

  return new PathLayer({
    id: `deckgl-detection-line-${detectionId}`,
    data: [
      {
        path: linePath,
        detectionId,
        isSelected: isSelected || false,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
        isFollow: detection.is_follow || false,
        source: detection.source || "unknown",
        staleOpacity: finalStaleOpacity,
      },
    ],
    getPath: (d: Record<string, unknown>) => d.path as [number, number][],
    getLineColor: (d: Record<string, unknown>) => {
      const isSelected = d.isSelected as boolean;
      const isConfirmed = d.isConfirmed as boolean;
      const isApproaching = d.isApproaching as boolean;
      const isFollow = d.isFollow as boolean;
      const source = d.source as string;
      const detectionId = d.detectionId as string;
      const staleOp = (d.staleOpacity as number) || 1.0;
      const selectionMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      const opacityMultiplier = staleOp * selectionMultiplier;
      const baseAlpha = 255;

      if (isConfirmed)
        return [218, 76, 33, Math.round(baseAlpha * opacityMultiplier)];
      if (isFollow)
        return [218, 76, 33, Math.round(baseAlpha * opacityMultiplier)];
      if (isApproaching)
        return [231, 159, 136, Math.round(baseAlpha * opacityMultiplier)];
      if (source === "external")
        return [108, 240, 187, Math.round(baseAlpha * opacityMultiplier)];
      if (source === "sentinel")
        return [245, 53, 131, Math.round(baseAlpha * opacityMultiplier)];
      return [245, 53, 131, Math.round(baseAlpha * opacityMultiplier)];
    },
    getLineWidth: 2,
    lineWidthMinPixels: 3,
    lineWidthMaxPixels: 8,
    extruded: false,
    stroked: true,
    filled: false,
    pickable: isDetectionPickable(detectionId),
  });
};

export const createDetectionRingShadowLayer = (
  props: DetectionLayerWithHandlersProps,
): Layer => {
  const {
    detectionId,
    detection,
    position,
    isStale,
    staleOpacity,
    isSelected,
  } = props;

  const finalOpacity = (staleOpacity as number) || 1.0;
  const ringRadiusMeters = 150;
  const ringCoordinates = createCircleCoordinates(
    position,
    ringRadiusMeters / 1000,
  );

  return new PolygonLayer({
    id: `deckgl-detection-ring-shadow-${detectionId}`,
    data: [
      {
        polygon: ringCoordinates,
        detectionId,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
        source: detection.source || "unknown",
        isStale: isStale || false,
        staleOpacity: finalOpacity,
        isSelected: isSelected || false,
      },
    ],
    getPolygon: (d: Record<string, unknown>) => d.polygon as [number, number][],
    getFillColor: (d: Record<string, unknown>) => {
      const opacity = (d.staleOpacity as number) || 1.0;
      return [0, 0, 0, Math.round(0 * opacity)];
    },
    getLineColor: (d: Record<string, unknown>) => {
      const detectionId = d.detectionId as string;
      const isSelected = d.isSelected as boolean;
      const staleOp = (d.staleOpacity as number) || 1.0;
      const selectionMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      const opacity = staleOp * selectionMultiplier;
      return [0, 0, 0, Math.round(255 * opacity)];
    },
    getLineWidth: 8,
    lineWidthMinPixels: 8,
    lineWidthMaxPixels: 28,
    extruded: false,
    stroked: true,
    filled: false,
    minZoom: 13,
    pickable: isDetectionPickable(detectionId),
  });
};

export const createDetectionRingLayer = (
  props: DetectionLayerWithHandlersProps,
): Layer => {
  const {
    detectionId,
    detection,
    position,
    onHover,
    onClick,
    onRightClick,
    isStale,
    staleOpacity,
    isSelected,
  } = props;

  const finalOpacity = (staleOpacity as number) || 1.0;
  const ringRadiusMeters = 150;
  const ringCoordinates = createCircleCoordinates(
    position,
    ringRadiusMeters / 1000,
  );

  return new PolygonLayer({
    id: `deckgl-detection-ring-${detectionId}`,
    data: [
      {
        polygon: ringCoordinates,
        detectionId,
        isConfirmed: detection.is_confirmed || false,
        isApproaching: detection.is_approaching || false,
        isFollow: detection.is_follow || false,
        source: detection.source || "unknown",
        isStale: isStale || false,
        staleOpacity: finalOpacity,
        isSelected: isSelected || false,
      },
    ],
    getPolygon: (d: Record<string, unknown>) => d.polygon as [number, number][],
    getFillColor: (d: Record<string, unknown>) => {
      const opacity = (d.staleOpacity as number) || 1.0;
      return [0, 0, 0, Math.round(0 * opacity)];
    },
    getLineColor: (d: Record<string, unknown>) => {
      const isConfirmed = d.isConfirmed as boolean;
      const isApproaching = d.isApproaching as boolean;
      const isFollow = d.isFollow as boolean;
      const source = d.source as string;
      const detectionId = d.detectionId as string;
      const isSelected = d.isSelected as boolean;
      const scanningMarker = store.getState().mapMarkers.scanningMarker;
      const isScanning = scanningMarker === `detection-${detectionId}`;
      const baseOpacity = (d.staleOpacity as number) || 1.0;
      const opacityMultiplier = getSelectionOpacityMultiplier(
        detectionId,
        isSelected,
      );
      const finalOpacity = baseOpacity * opacityMultiplier;

      if (isScanning) {
        const scanningColor = "#ef9417";
        const hex = scanningColor.replace("#", "");
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        return [r, g, b, Math.round(255 * finalOpacity)];
      }
      if (isConfirmed) return [218, 76, 33, Math.round(255 * finalOpacity)];
      if (isFollow) return [218, 76, 33, Math.round(255 * finalOpacity)];
      if (isApproaching) return [231, 159, 136, Math.round(255 * finalOpacity)];
      if (source === "external")
        return [108, 240, 187, Math.round(255 * finalOpacity)];
      if (source === "sentinel")
        return [245, 53, 131, Math.round(255 * finalOpacity)];
      return [245, 53, 131, Math.round(255 * finalOpacity)];
    },
    getLineWidth: 2,
    lineWidthMinPixels: 3,
    lineWidthMaxPixels: 8,
    extruded: false,
    stroked: true,
    filled: false,
    minZoom: 13,
    pickable: isDetectionPickable(detectionId),
    onHover,
    onClick,
    onRightClick,
  });
};

export const createDetectionAltitudeLineLayer = (
  props: DetectionLayerWithHandlersProps,
): Layer | null => {
  const { detectionId, detection, position, isStale, staleOpacity } = props;

  const finalOpacity = (staleOpacity as number) || 1.0;
  const detectingDroneId = detection.source || "";

  if (!detectingDroneId) {
    return null;
  }

  const sourceAgent = store.getState().swarmData.agentsData[
    detectingDroneId
  ] as SwarmAgentsDataType;

  if (!sourceAgent || !sourceAgent.global_position) {
    return null;
  }

  const dronePosition: [number, number] = [
    sourceAgent.global_position.lon as number,
    sourceAgent.global_position.lat as number,
  ];

  const droneAltitude = Math.round(
    typeof sourceAgent.altitude === "number" ? sourceAgent.altitude : 0,
  );
  const detectionAltitude = Math.round(
    typeof detection.altitude === "number" ? detection.altitude : 0,
  );

  const altitudeDifference = detectionAltitude - droneAltitude;
  let lineColor: [number, number, number, number];

  if (Math.abs(altitudeDifference) <= 2) {
    lineColor = [0, 255, 0, 200];
  } else if (altitudeDifference > 2) {
    lineColor = [255, 0, 0, 200];
  } else {
    lineColor = [255, 165, 0, 200];
  }

  return new PathLayer({
    id: `deckgl-detection-line-${detectionId}`,
    data: [
      {
        path: [dronePosition, position],
        detectionId,
        droneAltitude,
        detectionAltitude,
        altitudeDifference,
        isStale,
        staleOpacity: finalOpacity,
      },
    ],
    getPath: (d: Record<string, unknown>) => d.path as [number, number][],
    getColor: (d: Record<string, unknown>) => {
      const opacity = (d.staleOpacity as number) || 1.0;
      const color = lineColor as [number, number, number, number];
      return [color[0], color[1], color[2], Math.round(color[3] * opacity)];
    },
    getWidth: 3,
    widthMinPixels: 3,
    widthMaxPixels: 6,
    pickable: isDetectionPickable(detectionId),
  });
};

export const createAllDetectionLayers = (
  props: DetectionLayerWithHandlersProps,
): Layer[] => {
  const layers: Layer[] = [];

  layers.push(createDetectionFillLayer(props));

  layers.push(createDetectionRingShadowLayer(props));

  layers.push(createDetectionRingLayer(props));

  layers.push(createDetectionIconLayer(props));

  layers.push(createDetectionLabelLayer(props));

  const pathLayer = createDetectionPathLayer(props);
  if (pathLayer) {
    layers.push(pathLayer);
  }

  const altitudeLineLayer = createDetectionAltitudeLineLayer(props);
  if (altitudeLineLayer) {
    layers.push(altitudeLineLayer);
  }

  return layers;
};
