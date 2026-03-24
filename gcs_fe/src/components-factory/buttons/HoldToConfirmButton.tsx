import React, { useState, useRef, useCallback } from "react";
import { ButtonProps } from "./Button";
import classNames from "classnames";

export interface HoldToConfirmButtonProps<T> {
  buttonProps: ButtonProps<T>;
  holdDuration?: number;
  progressColor?: string;
  progressMode?: "fill" | "border";
  width?: string;
  height?: string;
  opacity?: number;
  disabledOpacity?: number;
  borderStyle?: {
    borderRadius?: string;
    padding?: string;
    transform?: string;
    mask?: string;
    maskComposite?: string;
    WebkitMask?: string;
    WebkitMaskComposite?: string;
  };
}

const HoldToConfirmButton = <T,>({
  buttonProps,
  holdDuration = 1500,
  progressColor = "#ffffff",
  progressMode = "fill",
  width = "100%",
  height = "100%",
  opacity = 1,
  disabledOpacity = 0.7,
  borderStyle = {
    borderRadius: "0.5rem",
    padding: "0.125rem",
    transform: "scale(1.05)",
    mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    maskComposite: "xor",
    WebkitMask:
      "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    WebkitMaskComposite: "xor",
  },
}: HoldToConfirmButtonProps<T>) => {
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);

  const {
    onClick,
    className,
    children,
    icon,
    iconClassName,
    label,
    statusDotColor,
    isDisabled,
    ...restButtonProps
  } = buttonProps;

  const startHold = useCallback(() => {
    if (isDisabled) {
      return;
    }

    setIsHolding(true);
    setProgress(0);
    startTimeRef.current = Date.now();

    progressIntervalRef.current = setInterval(() => {
      if (isDisabled) {
        clearInterval(progressIntervalRef.current!);
        setIsHolding(false);
        setProgress(0);
        return;
      }

      const elapsed = Date.now() - startTimeRef.current;
      const newProgress = Math.min((elapsed / holdDuration) * 100, 100);
      setProgress(newProgress);

      if (newProgress >= 100) {
        clearInterval(progressIntervalRef.current!);
        setIsHolding(false);
        setProgress(0);
        if (!isDisabled) {
          onClick();
        }
      }
    }, 16);
  }, [isDisabled, holdDuration, onClick]);

  const stopHold = useCallback(() => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    setIsHolding(false);
    setProgress(0);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isDisabled) return;
    if (e.button !== 0) return;
    startHold();
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (isDisabled) return;
    if (e.button !== 0) return;
    stopHold();
  };

  const handleMouseLeave = () => {
    if (isDisabled) return;
    stopHold();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isDisabled) return;
    e.preventDefault();
    startHold();
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (isDisabled) return;
    e.preventDefault();
    stopHold();
  };

  return (
    <div className="relative">
      {isHolding && progressMode === "border" && (
        <div
          className="absolute pointer-events-none"
          style={{
            top: "0",
            left: "0",
            width: width,
            height: height,
            background: `conic-gradient(from 180deg, ${progressColor} 0deg, ${progressColor} ${(progress / 100) * 360}deg, transparent ${(progress / 100) * 360}deg, transparent 360deg)`,
            ...borderStyle,
          }}
        />
      )}

      <button
        {...restButtonProps}
        className={classNames(
          "relative overflow-hidden transition-all duration-200 focus:outline-none focus:ring-0",
          className,
          {
            "cursor-not-allowed": isDisabled,
            "cursor-pointer": !isDisabled,
          },
        )}
        style={{
          WebkitTapHighlightColor: "transparent",
          WebkitTouchCallout: "none",
          WebkitUserSelect: "none",
          userSelect: "none",
          opacity: isDisabled ? disabledOpacity : opacity,
        }}
        onMouseDown={isDisabled ? undefined : handleMouseDown}
        onMouseUp={isDisabled ? undefined : handleMouseUp}
        onMouseLeave={isDisabled ? undefined : handleMouseLeave}
        onTouchStart={isDisabled ? undefined : handleTouchStart}
        onTouchEnd={isDisabled ? undefined : handleTouchEnd}
        disabled={isDisabled}
      >
        {isHolding && progressMode === "fill" && (
          <div
            className="absolute inset-0 transition-all duration-75 ease-out"
            style={{
              background: progressColor,
              width: `${progress}%`,
              opacity: 0.7,
            }}
          />
        )}

        <div className="relative z-30 flex items-center gap-2">
          {icon && (
            <img
              src={icon}
              alt={Array.isArray(label) ? label[0] : label}
              className={classNames(iconClassName, "transition-standard")}
            />
          )}
          {label && <span>{Array.isArray(label) ? label[0] : label}</span>}
          {children}
        </div>

        {statusDotColor && (
          <div className="absolute top-[0px] right-[0px] transform-none z-10">
            <span
              className={classNames("status-dot-absolute status-dot-corner", {
                "status-dot-green": statusDotColor === "greenStatusDot",
                "status-dot-red": statusDotColor === "redStatusDot",
                "status-dot-yellow": statusDotColor === "yellowStatusDot",
                "status-dot-edit": statusDotColor === "bg-editDot",
              })}
            ></span>
          </div>
        )}
      </button>
    </div>
  );
};

export default HoldToConfirmButton;
