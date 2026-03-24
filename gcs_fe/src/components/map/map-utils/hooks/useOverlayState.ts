import { useMemo } from "react";

interface OverlayStateItem {
  isVisible: boolean;
  position: { x: number; y: number } | null;
  text: string;
  color?: string;
}

interface OverlayState {
  hover: OverlayStateItem;
  resize: OverlayStateItem;
  altitude: OverlayStateItem;
  disabledStates: {
    hover: boolean;
    resize: boolean;
    altitude: boolean;
  };
}

const defaultOverlayState: OverlayState = {
  hover: { isVisible: false, position: null, text: "" },
  resize: { isVisible: false, position: null, text: "", color: "#FFFFFF" },
  altitude: { isVisible: false, position: null, text: "", color: "#FFFFFF" },
  disabledStates: {
    hover: false,
    resize: false,
    altitude: false,
  },
};

export const useOverlayState = (overlayState: OverlayState | null) => {
  const safeOverlayState = useMemo(
    () => overlayState ?? defaultOverlayState,
    [overlayState],
  );

  return safeOverlayState;
};
