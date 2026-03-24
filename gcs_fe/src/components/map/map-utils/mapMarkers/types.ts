import maplibregl from "maplibre-gl";

export interface BaseInteractionState {
  isActive: boolean;
  startPosition: [number, number] | null;
  currentPosition: [number, number] | null;
  startValue: number;
  currentValue: number;
  textContent: string;
  textColor: string;
  textPosition: { x: number; y: number } | null;
}

export interface ResizeState extends BaseInteractionState {
  originalRadius: number;
  currentRadius: number;
  lastUpdateRadius?: number;
}

export interface YAxisDragState extends BaseInteractionState {
  startY: number | null;
  startYWorld: number | null;
  baseAltitude: number;
  savedPosition: [number, number] | null;
  southernAnchorPosition?: [number, number] | null;
  originalPitch?: number;
  originalBearing?: number;
  lastUpdateAltitude?: number;
  lastUpdatePosition?: [number, number];
  scale?: "LW" | "MD" | "HI";
  isFirstDrag: boolean;
}

export interface DragState {
  isDragging: boolean;
  isUpdatingSource: boolean;
  lastUpdateTime: number;
}

export interface MarkerEventHandlers {
  mouseenter: () => void;
  mouseleave: () => void;
  mousedown: (event: maplibregl.MapMouseEvent) => void;
  hoverMouseenter: () => void;
  hoverMouseleave: () => void;
}

export interface DocumentEventHandlers {
  mousemove: (e: MouseEvent) => void | Promise<void>;
  mouseup: (e: MouseEvent) => void | Promise<void>;
  wheel?: (e: WheelEvent) => void | Promise<void>;
}

export interface AltitudeTouchEventHandlers {
  touchmove: (e: TouchEvent) => void | Promise<void>;
  touchend: (e: TouchEvent) => void | Promise<void>;
}

export interface TouchEventHandlers {
  touchstart: (event: maplibregl.MapTouchEvent) => void;
  touchmove: ((event: maplibregl.MapTouchEvent) => void) | null;
  touchend: () => void;
  touchcancel: () => void;
}

export interface ExtendedMapRef extends maplibregl.Map {
  _longPressMarkerId?: string | null;
  _initialMarkerPosition?: [number, number] | null;
  _longPressTimer?: NodeJS.Timeout | null;
  _globalTouchMoveHandler?: ((event: maplibregl.MapTouchEvent) => void) | null;
  _geolocationCleanup?: (() => void) | null;
  _touchStartPosition?: { x: number; y: number } | null;
}

export interface OverlayState {
  isVisible: boolean;
  screenPosition: { x: number; y: number } | null;
  text: string;
  color?: string;
}

export interface OverlayManagerState {
  hover: OverlayState;
  resize: OverlayState;
  altitude: OverlayState;
  disabledStates: {
    hover: boolean;
    resize: boolean;
    altitude: boolean;
  };
}

export type OverlayType = "hover" | "resize" | "altitude";

export interface MarkerInteractionConfig {
  minRadius: number;
  maxRadius: number;
  minAltitude: number;
  maxAltitude: number;
  zoomThreshold: number;
  altitudeEditThreshold: number;
  radiusEditThreshold: number;
  updateThreshold: number;
  hoverDistance: number;
}

export type CursorType =
  | "grab"
  | "grabbing"
  | "pointer"
  | "nesw-resize"
  | "ew-resize"
  | "ns-resize"
  | "not-allowed"
  | "default";

export interface LayerIds {
  markerLayer: string;
  circleLayer: string;
  circleOutlineLayer: string;
  circleBlackOutlineLayer: string;
  deleteLayer: string;
  deleteSource: string;
  circleSource: string;
}

export type InteractionType =
  | "drag"
  | "resize"
  | "altitude"
  | "delete"
  | "hover";

export interface InteractionEventData {
  markerId: string;
  position: [number, number];
  value?: number;
  type: InteractionType;
}

export interface ValidationResult {
  isValid: boolean;
  value: number;
  message?: string;
}
