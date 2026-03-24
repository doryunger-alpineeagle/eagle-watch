import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../store";
import {
  updateLongestTrackingTime,
  updateMostRecentMeasurement,
} from "../../store/appDataSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { DisplayConfig } from "../../components-factory/layout/Stopwatch";

interface TrackingTimerProps {
  isVisible: boolean;
}

const TrackingTimer: React.FC<TrackingTimerProps> = ({ isVisible }) => {
  const dispatch = useDispatch();
  const [hasEverBeenActive, setHasEverBeenActive] = useState(false);
  const lastDetectionTimeRef = useRef<number | null>(null);
  const previousIsActiveRef = useRef<boolean>(false);

  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );

  const longestTrackingTime = useSelector(
    (state: RootState) =>
      (state.appData.appState.longestTrackingTime as number) || 0,
  );

  const mostRecentMeasurement = useSelector(
    (state: RootState) =>
      (state.appData.appState.mostRecentMeasurement as number) || 0,
  );

  const sentinelDetectionCount = Object.values(swarmDetections).filter(
    (detection) => detection.source === "sentinel",
  ).length;

  const isActive = sentinelDetectionCount > 0;

  useEffect(() => {}, [isActive, sentinelDetectionCount]);

  useEffect(() => {
    if (isActive) {
      setHasEverBeenActive(true);
      lastDetectionTimeRef.current = Date.now();
    }

    if (
      previousIsActiveRef.current &&
      !isActive &&
      lastDetectionTimeRef.current
    ) {
      const measurementTime = Date.now() - lastDetectionTimeRef.current;
      const measurementTimeSeconds = Math.floor(measurementTime / 1000);

      dispatch(updateMostRecentMeasurement(measurementTimeSeconds));

      if (measurementTimeSeconds > longestTrackingTime) {
        dispatch(updateLongestTrackingTime(measurementTimeSeconds));
      }
    }

    previousIsActiveRef.current = isActive;
  }, [isActive, dispatch, longestTrackingTime]);

  useEffect(() => {
    if (!isActive && lastDetectionTimeRef.current) {
      const checkInterval = setInterval(() => {
        if (lastDetectionTimeRef.current) {
          const timeSinceLastDetection =
            Date.now() - lastDetectionTimeRef.current;
          const twoMinutes = 2 * 60 * 1000;

          if (timeSinceLastDetection > twoMinutes) {
            setHasEverBeenActive(false);
            lastDetectionTimeRef.current = null;
            dispatch(updateLongestTrackingTime(0));
            dispatch(updateMostRecentMeasurement(0));
            clearInterval(checkInterval);
          }
        }
      }, 10000);

      return () => clearInterval(checkInterval);
    }
  }, [isActive, dispatch]);

  const handleStop = useCallback(
    (finalTimeMs?: number) => {
      if (finalTimeMs !== undefined) {
        const finalTimeSeconds = Math.floor(finalTimeMs / 1000);
        if (finalTimeSeconds > longestTrackingTime) {
          dispatch(updateLongestTrackingTime(finalTimeSeconds));
        }
      }
    },
    [dispatch, longestTrackingTime],
  );

  useEffect(() => {
    if (!isVisible) {
      lastDetectionTimeRef.current = null;
    }
  }, [isVisible]);

  const shouldShowTimer =
    isActive || (longestTrackingTime > 0 && hasEverBeenActive);

  const startDisplayConfig: DisplayConfig = useMemo(
    () => ({
      className: "tracking-timer",
      displayMode: "start",
      labels: {
        titles: ["TRACKING TIME"],
      },
    }),
    [],
  );

  const endDisplayConfig: DisplayConfig = useMemo(
    () => ({
      className: "tracking-timer",
      displayMode: "end",
      labels: {
        titles: ["LONGEST", "CURRENT"],
      },
    }),
    [],
  );

  const displayConfig = useMemo(
    () => (isActive ? startDisplayConfig : endDisplayConfig),
    [isActive, startDisplayConfig, endDisplayConfig],
  );

  const stopwatchProps = useMemo(
    () => ({
      isActive: isActive,
      isVisible: true,
      displayConfig: displayConfig,
      displayFormat: "mm:ss" as const,
      longestTime: longestTrackingTime * 1000,
      hideTimeout: 2 * 60 * 1000,
      onStop: handleStop,
      autoStart: false,
      reflector: !isActive && mostRecentMeasurement > 0,
      reflectorValue: mostRecentMeasurement * 1000,
    }),
    [
      isActive,
      displayConfig,
      longestTrackingTime,
      mostRecentMeasurement,
      handleStop,
    ],
  );

  if (!isVisible) {
    return null;
  }

  if (!shouldShowTimer) {
    return null;
  }

  if (!hasEverBeenActive && !isActive && longestTrackingTime === 0) {
    return null;
  }

  return (
    <ComponentFactory
      key={isActive ? "active" : "split"}
      type="stopwatch"
      props={stopwatchProps}
    />
  );
};

export default TrackingTimer;
