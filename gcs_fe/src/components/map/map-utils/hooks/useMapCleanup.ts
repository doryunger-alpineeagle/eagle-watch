import { useEffect } from "react";
import { hotkeyManager } from "../hotkeyManager";
import {
  ContextMenuPosition,
  MarkerContextMenuPosition,
} from "../contextMenuUtils";

export const useMapCleanup = (
  setContextMenuVisible: (visible: boolean) => void,
  setContextMenuPosition: (position: ContextMenuPosition | null) => void,
  setMarkerContextMenuVisible: (visible: boolean) => void,
  setMarkerContextMenuPosition: (
    position: MarkerContextMenuPosition | null,
  ) => void,
) => {
  useEffect(() => {
    const handleHideAllContextMenus = () => {
      setContextMenuVisible(false);
      setContextMenuPosition(null);
      setMarkerContextMenuVisible(false);
      setMarkerContextMenuPosition(null);
    };

    window.addEventListener("hideAllContextMenus", handleHideAllContextMenus);

    return () => {
      window.removeEventListener(
        "hideAllContextMenus",
        handleHideAllContextMenus,
      );
    };
  }, [
    setContextMenuVisible,
    setContextMenuPosition,
    setMarkerContextMenuVisible,
    setMarkerContextMenuPosition,
  ]);

  useEffect(() => {
    return () => {
      hotkeyManager.cleanup();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = async (event: KeyboardEvent) => {
      await hotkeyManager.handleKeyDown(event);
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);
};
