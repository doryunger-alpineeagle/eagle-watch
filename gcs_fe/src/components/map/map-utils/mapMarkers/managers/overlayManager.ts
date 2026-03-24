import { store } from "../../../../../store";
import {
  setHoverTextOverlay,
  setOverlayState,
  setIsAtEditSession,
} from "../../../../../store/mapMarkersSlice";
import { OverlayState, OverlayManagerState, OverlayType } from "../types";
import { TEXT_COLORS, TEXT_TEMPLATES } from "../constants";
import {
  validateRadius,
  validateAltitude,
} from "../../../../../utils/geometryUtils";

const getTextOverlayOffset = (zoomLevel: number): number => {
  if (zoomLevel <= 11) return 1;
  if (zoomLevel <= 12) return 2;
  if (zoomLevel <= 13) return 3;
  if (zoomLevel <= 14) return 5;
  if (zoomLevel <= 15) return 8;
  if (zoomLevel <= 16) return 12;
  return 15;
};
const state: OverlayManagerState = {
  hover: { isVisible: false, screenPosition: null, text: "" },
  resize: { isVisible: false, screenPosition: null, text: "" },
  altitude: { isVisible: false, screenPosition: null, text: "" },
  disabledStates: {
    hover: false,
    resize: false,
    altitude: false,
  },
};

const showHoverOverlay = (
  screenPosition: { x: number; y: number },
  text: string,
  zoomLevel: number = 13,
) => {
  if (state.disabledStates.hover) return;

  const offset = getTextOverlayOffset(zoomLevel);
  const hoverPosition = {
    x: screenPosition.x,
    y: screenPosition.y - offset,
  };

  state.hover = {
    isVisible: true,
    screenPosition: hoverPosition,
    text,
  };

  store.dispatch(
    setHoverTextOverlay({
      isVisible: true,
      screenPosition: hoverPosition,
      text,
    }),
  );
};

const hideHoverOverlay = () => {
  state.hover = {
    isVisible: false,
    screenPosition: null,
    text: "",
  };

  store.dispatch(
    setHoverTextOverlay({
      isVisible: false,
      screenPosition: null,
      text: "",
    }),
  );
};

const showResizeOverlay = (
  screenPosition: { x: number; y: number },
  text: string,
  color: string = TEXT_COLORS.valid,
  zoomLevel: number = 13,
) => {
  if (state.disabledStates.resize) return;

  const offset = getTextOverlayOffset(zoomLevel) + 8;
  const resizePosition = {
    x: screenPosition.x,
    y: screenPosition.y + offset,
  };

  state.resize = {
    isVisible: true,
    screenPosition: resizePosition,
    text,
    color,
  };

  store.dispatch(
    setOverlayState({
      type: "resize",
      isVisible: true,
      position: resizePosition,
      text,
      color,
    }),
  );
};

const hideResizeOverlay = () => {
  state.resize = {
    isVisible: false,
    screenPosition: null,
    text: "",
  };

  store.dispatch(
    setOverlayState({
      type: "resize",
      isVisible: false,
      position: null,
      text: "",
    }),
  );
};

const updateResizeOverlay = (
  screenPosition: { x: number; y: number },
  text: string,
  color: string = TEXT_COLORS.valid,
  zoomLevel: number = 13,
) => {
  if (state.disabledStates.resize) return;

  const offset = getTextOverlayOffset(zoomLevel) + 8;
  const resizePosition = {
    x: screenPosition.x,
    y: screenPosition.y + offset,
  };

  state.resize = {
    isVisible: true,
    screenPosition: resizePosition,
    text,
    color,
  };

  store.dispatch(
    setOverlayState({
      type: "resize",
      isVisible: true,
      position: resizePosition,
      text,
      color,
    }),
  );
};

const showAltitudeOverlay = (
  screenPosition: { x: number; y: number },
  text: string,
  color: string = TEXT_COLORS.valid,
  zoomLevel: number = 13,
  position: "top" | "bottom" = "bottom",
) => {
  if (state.disabledStates.altitude) return;

  const offset = getTextOverlayOffset(zoomLevel);
  const altitudePosition = {
    x: screenPosition.x,
    y:
      position === "top"
        ? screenPosition.y - offset
        : screenPosition.y + offset,
  };

  state.altitude = {
    isVisible: true,
    screenPosition: altitudePosition,
    text,
    color,
  };

  store.dispatch(
    setOverlayState({
      type: "altitude",
      isVisible: true,
      position: altitudePosition,
      text,
      color,
    }),
  );
};

const hideAltitudeOverlay = () => {
  state.altitude = {
    isVisible: false,
    screenPosition: null,
    text: "",
  };

  store.dispatch(
    setOverlayState({
      type: "altitude",
      isVisible: false,
      position: null,
      text: "",
    }),
  );
};

const updateAltitudeOverlay = (
  screenPosition: { x: number; y: number },
  text: string,
  color: string = TEXT_COLORS.valid,
  zoomLevel: number = 13,
  position: "top" | "bottom" = "bottom",
) => {
  if (state.disabledStates.altitude) return;

  const offset = getTextOverlayOffset(zoomLevel);
  const altitudePosition = {
    x: screenPosition.x,
    y:
      position === "top"
        ? screenPosition.y - offset
        : screenPosition.y + offset,
  };

  state.altitude = {
    isVisible: true,
    screenPosition: altitudePosition,
    text,
    color,
  };

  store.dispatch(
    setOverlayState({
      type: "altitude",
      isVisible: true,
      position: altitudePosition,
      text,
      color,
    }),
  );
};

const hideAllOverlays = () => {
  hideHoverOverlay();
  hideResizeOverlay();
  hideAltitudeOverlay();
};

const disableOverlays = () => {
  state.disabledStates.hover = true;
  hideHoverOverlay();
  store.dispatch(setIsAtEditSession(true));
};

const enableOverlays = () => {
  state.disabledStates.hover = false;
  state.disabledStates.resize = false;
  state.disabledStates.altitude = false;
  store.dispatch(setIsAtEditSession(false));
};

const updateOverlay = (
  type: OverlayType,
  screenPosition: { x: number; y: number },
  text: string,
  color: string = TEXT_COLORS.valid,
) => {
  switch (type) {
    case "hover":
      showHoverOverlay(screenPosition, text);
      break;
    case "resize":
      updateResizeOverlay(screenPosition, text, color);
      break;
    case "altitude":
      updateAltitudeOverlay(screenPosition, text, color);
      break;
  }
};

const hideOverlay = (type: OverlayType) => {
  switch (type) {
    case "hover":
      hideHoverOverlay();
      break;
    case "resize":
      hideResizeOverlay();
      break;
    case "altitude":
      hideAltitudeOverlay();
      break;
  }
};

const generateRadiusText = (
  radius: number,
): { text: string; color: string } => {
  const validation = validateRadius(radius);
  const text = TEXT_TEMPLATES.radius(radius);
  const color = validation.isValid ? TEXT_COLORS.valid : TEXT_COLORS.invalid;

  return { text, color };
};

const generateAltitudeText = (altitude: number): string => {
  return TEXT_TEMPLATES.altitude(altitude);
};

const generateMarkerInfoText = (radius: number, altitude: number): string => {
  return TEXT_TEMPLATES.markerInfo(radius, altitude);
};

const getRadiusTextColor = (radius: number): string => {
  const validation = validateRadius(radius);
  return validation.isValid ? TEXT_COLORS.valid : TEXT_COLORS.invalid;
};

const getAltitudeTextColor = (altitude: number): string => {
  const validation = validateAltitude(altitude);
  return validation.isValid ? TEXT_COLORS.valid : TEXT_COLORS.invalid;
};

export const overlayManager = {
  showHoverOverlay,
  hideHoverOverlay,
  showResizeOverlay,
  hideResizeOverlay,
  updateResizeOverlay,
  showAltitudeOverlay,
  hideAltitudeOverlay,
  updateAltitudeOverlay,
  hideAllOverlays,
  disableOverlays,
  enableOverlays,
  updateOverlay,
  hideOverlay,

  generateRadiusText,
  generateAltitudeText,
  generateMarkerInfoText,
  getRadiusTextColor,
  getAltitudeTextColor,

  getHoverState: (): OverlayState => ({ ...state.hover }),
  getResizeState: (): OverlayState => ({ ...state.resize }),
  getAltitudeState: (): OverlayState => ({ ...state.altitude }),
  getFullState: (): OverlayManagerState => ({ ...state }),
  isOverlayDisabled: (): boolean => state.disabledStates.hover,
};
