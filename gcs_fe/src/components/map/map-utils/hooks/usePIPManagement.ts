import { useEffect, useState, useRef } from "react";
import store from "../../../../store";
import {
  setAppState,
  setSplitScreenEnabled,
  setVideoEnabled,
} from "../../../../store/appDataSlice";

export const usePIPManagement = (
  splitScreenEnabled: boolean | string | null | undefined,
  isPIPOpen: boolean | string | null | undefined,
  hasActiveVideoStreams: boolean,
) => {
  const splitScreenEnabledBool = Boolean(splitScreenEnabled);
  const isPIPOpenBool = Boolean(isPIPOpen);
  const [pipTransitioning, setPipTransitioning] = useState(false);
  const hasAutoOpenedPIP = useRef(false);

  useEffect(() => {
    if (splitScreenEnabledBool) {
      if (isPIPOpenBool) {
        store.dispatch(setAppState({ isPIPOpen: false }));
      }
    } else if (hasActiveVideoStreams && !hasAutoOpenedPIP.current) {
      setPipTransitioning(true);
      const timer = setTimeout(() => {
        setPipTransitioning(false);
        store.dispatch(setAppState({ isPIPOpen: true }));
      }, 350);

      hasAutoOpenedPIP.current = true;

      return () => clearTimeout(timer);
    }
  }, [splitScreenEnabledBool, hasActiveVideoStreams, isPIPOpenBool]);

  const handleOpenFullscreen = () => {
    setPipTransitioning(false);
    store.dispatch(setSplitScreenEnabled(true));
    store.dispatch(setVideoEnabled(true));
  };

  return {
    pipTransitioning,
    handleOpenFullscreen,
  };
};
