import React, { useState, useEffect, useRef } from "react";

export interface DisplayConfig {
  wrapperClassName?: string;
  displayClassName?: string;
  className?: string;
  displayMode?: "start" | "end";
  labels?: {
    titles?: string[];
    subtitles?: string[];
  };
}

export interface StopwatchProps {
  onClick?: () => void;
  onStart?: () => void;
  onStop?: (finalTimeMs?: number) => void;
  onReset?: () => void;
  isActive?: boolean;
  isVisible?: boolean;
  autoStart?: boolean;
  showControls?: boolean;
  displayConfig?: DisplayConfig;
  labels?: {
    title?: string;
    subtitle?: string;
    startLabel?: string;
    stopLabel?: string;
    resetLabel?: string;
    displayClassName?: string;
  };
  displayFormat?: "mm:ss" | "hh:mm:ss" | "ss";
  showMilliseconds?: boolean;
  maxTime?: number;
  onTimeUpdate?: (time: number) => void;
  onMaxTimeReached?: () => void;
  longestTime?: number;
  currentTime?: number;
  hideTimeout?: number;
  onHide?: () => void;
  startTime?: number;
  reflector?: boolean;
  reflectorValue?: number;
}

const Stopwatch: React.FC<StopwatchProps> = ({
  onClick,
  onStart,
  onStop,
  onReset,
  isActive = false,
  isVisible = true,
  autoStart = false,
  showControls = false,
  displayConfig,
  labels = {},
  displayFormat = "mm:ss",
  showMilliseconds = false,
  maxTime,
  onTimeUpdate,
  onMaxTimeReached,
  longestTime = 0,
  currentTime,
  hideTimeout,
  onHide,
  startTime,
  reflector = false,
  reflectorValue = 0,
}) => {
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [internalVisible, setInternalVisible] = useState(isVisible);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastActiveTimeRef = useRef<number | null>(null);

  const {
    startLabel = "START",
    stopLabel = "STOP",
    resetLabel = "RESET",
  } = labels;

  useEffect(() => {
    if (reflector) {
      setElapsedTime(reflectorValue);
      return;
    }

    if (isActive && !isRunning) {
      handleStart();
    } else if (!isActive && isRunning) {
      handleStop();
    }
  }, [isActive, isRunning, reflector, reflectorValue]);

  useEffect(() => {
    if (reflector) return;

    if (autoStart && !isRunning) {
      handleStart();
    }
  }, [autoStart, reflector]);

  useEffect(() => {
    if (reflector) return;

    if (maxTime && elapsedTime >= maxTime) {
      handleStop();
      onMaxTimeReached?.();
    }
  }, [elapsedTime, maxTime, reflector]);

  useEffect(() => {
    if (reflector) return;

    onTimeUpdate?.(elapsedTime);
  }, [elapsedTime, reflector]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setInternalVisible(isVisible);
  }, [isVisible]);

  useEffect(() => {
    if (reflector) {
      setInternalVisible(isVisible);
      return;
    }

    if (isActive) {
      lastActiveTimeRef.current = Date.now();
      setInternalVisible(true);

      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
    } else if (!isActive && hideTimeout && lastActiveTimeRef.current) {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }

      hideTimeoutRef.current = setTimeout(() => {
        setInternalVisible(false);
        onHide?.();
      }, hideTimeout);
    }
  }, [isActive, hideTimeout, onHide, reflector, isVisible]);

  const handleStart = () => {
    if (reflector) return;

    if (!isRunning) {
      setIsRunning(true);
      if (startTime) {
        startTimeRef.current = startTime;
      } else {
        startTimeRef.current = Date.now() - elapsedTime;
      }
      onStart?.();

      intervalRef.current = setInterval(
        () => {
          if (startTimeRef.current) {
            const newTime = Date.now() - startTimeRef.current;
            setElapsedTime(newTime);
          }
        },
        showMilliseconds ? 10 : 1000,
      );
    }
  };

  const handleStop = () => {
    if (reflector) return;

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    setIsRunning(false);
    const finalTime = startTimeRef.current
      ? Date.now() - startTimeRef.current
      : elapsedTime;
    setElapsedTime(finalTime);
    onStop?.(finalTime);
  };

  const handleReset = () => {
    if (reflector) return;

    setIsRunning(false);
    setElapsedTime(0);
    startTimeRef.current = null;
    onReset?.();
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const formatTime = (timeMs: number): string => {
    const totalSeconds = Math.floor(timeMs / 1000);
    const milliseconds = Math.floor((timeMs % 1000) / 10);

    if (displayFormat === "ss") {
      return totalSeconds.toString();
    }

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (displayFormat === "hh:mm:ss") {
      const timeString = `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
      return showMilliseconds
        ? `${timeString}.${milliseconds.toString().padStart(2, "0")}`
        : timeString;
    }

    const timeString = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    return showMilliseconds
      ? `${timeString}.${milliseconds.toString().padStart(2, "0")}`
      : timeString;
  };

  if (!internalVisible) {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (hideTimeoutRef.current) {
      clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }
    return null;
  }

  const renderDisplay = () => {
    const config = displayConfig || {};
    const configDisplayMode = config.displayMode || "start";
    const configLabels = config.labels || {};
    const titles = configLabels.titles || [];
    const subtitles = configLabels.subtitles || [];

    const displayTime = elapsedTime;

    switch (configDisplayMode) {
      case "start":
        return (
          <>
            {titles.map((titleText, index) => (
              <div key={index} className="stopwatch-title">
                {titleText}
              </div>
            ))}
            {subtitles.map((subtitleText, index) => (
              <div key={`sub-${index}`} className="stopwatch-subtitle">
                {subtitleText}
              </div>
            ))}
            <div className="stopwatch-display">{formatTime(displayTime)}</div>
          </>
        );
      case "end": {
        const timeValues = [
          longestTime,
          reflector
            ? reflectorValue
            : currentTime !== undefined
              ? currentTime
              : elapsedTime,
        ];
        return (
          <>
            {titles.map((titleText, index) => (
              <div key={index} className="stopwatch-split-label">
                {titleText}: {formatTime(timeValues[index] || 0)}
              </div>
            ))}
            {subtitles.map((subtitleText, index) => (
              <div key={`sub-${index}`} className="stopwatch-split-label">
                {subtitleText}: {formatTime(displayTime)}
              </div>
            ))}
          </>
        );
      }
      default:
        return (
          <>
            {titles.map((titleText, index) => (
              <div key={index} className="stopwatch-title">
                {titleText}
              </div>
            ))}
            {subtitles.map((subtitleText, index) => (
              <div key={`sub-${index}`} className="stopwatch-subtitle">
                {subtitleText}
              </div>
            ))}
            <div className="stopwatch-display">{formatTime(displayTime)}</div>
          </>
        );
    }
  };

  const config = displayConfig || {};
  const configClassName = config.className || config.wrapperClassName;
  const configDisplayClassName = config.displayClassName;
  const configLabels = config.labels || {};
  const titles = configLabels.titles || [];
  const subtitles = configLabels.subtitles || [];

  const shouldSplit = titles.length > 1 || subtitles.length > 1;

  return (
    <div className={`stopwatch ${configClassName}`} onClick={onClick}>
      <div
        className={`stopwatch-content ${configDisplayClassName} ${shouldSplit ? "stopwatch-split" : ""}`}
      >
        {renderDisplay()}
        {showControls && (
          <div className="stopwatch-controls">
            {!isRunning ? (
              <button
                className="stopwatch-button stopwatch-start"
                onClick={handleStart}
              >
                {startLabel}
              </button>
            ) : (
              <button
                className="stopwatch-button stopwatch-stop"
                onClick={handleStop}
              >
                {stopLabel}
              </button>
            )}
            <button
              className="stopwatch-button stopwatch-reset"
              onClick={handleReset}
            >
              {resetLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Stopwatch;
