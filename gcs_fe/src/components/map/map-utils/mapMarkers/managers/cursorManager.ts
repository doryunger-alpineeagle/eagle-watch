import maplibregl from "maplibre-gl";
import { CursorType } from "../types";
import { CURSOR_TYPES } from "../constants";

let mapRef: maplibregl.Map | null = null;
let currentCursor: CursorType = CURSOR_TYPES.default;

const getMapContainer = (): HTMLElement | null => {
  if (!mapRef) return null;
  return mapRef.getCanvas();
};

const clearAllCursors = () => {
  const container = getMapContainer();
  if (!container) return;

  const cursorTypes: CursorType[] = [
    CURSOR_TYPES.grab,
    CURSOR_TYPES.grabbing,
    CURSOR_TYPES.pointer,
    CURSOR_TYPES.neswResize,
    CURSOR_TYPES.nsResize,
    CURSOR_TYPES.notAllowed,
    CURSOR_TYPES.default,
  ];

  cursorTypes.forEach((type) => {
    container.classList.remove(`cursor-${type}`);
  });
  container.style.cursor = "";

  currentCursor = CURSOR_TYPES.default;
};

const setCursor = (cursorType: CursorType) => {
  const container = getMapContainer();
  if (!container) return;

  clearAllCursors();

  if (cursorType !== CURSOR_TYPES.default) {
    container.classList.add(`cursor-${cursorType}`);
  }

  container.style.cursor = cursorType;

  currentCursor = cursorType;
};

export const cursorManager = {
  setMapRef: (ref: maplibregl.Map) => {
    mapRef = ref;
  },

  getCurrentCursor: (): CursorType => currentCursor,

  setDragCursor: () => setCursor(CURSOR_TYPES.grab),

  setDraggingCursor: () => setCursor(CURSOR_TYPES.grabbing),

  setResizeCursor: () => setCursor(CURSOR_TYPES.neswResize),

  setAltitudeCursor: () => setCursor(CURSOR_TYPES.nsResize),

  setPointerCursor: () => setCursor(CURSOR_TYPES.pointer),

  setNoInteractionCursor: () => setCursor(CURSOR_TYPES.notAllowed),

  resetCursor: () => setCursor(CURSOR_TYPES.default),
};
