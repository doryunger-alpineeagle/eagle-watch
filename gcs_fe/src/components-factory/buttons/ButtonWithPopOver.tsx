import React, { useState, FC } from "react";
import { ButtonProps } from "./Button";
import classNames from "classnames";
import { store } from "../../store";
import {
  setOpenPopoverId,
  setBatteryLowWarning,
} from "../../store/appDataSlice";

export interface ButtonWithPopOverProps<T> {
  buttonProps: ButtonProps<T>;
  popOverContent: FC<T>;
  popOverProps: T;
  isDemoAction?: boolean;
  popoverId?: string;
  showAutomatically?: boolean;
  batteryLowFlag?: boolean;
}

const ButtonWithPopOver = <T,>({
  buttonProps,
  popOverContent: PopOverContent,
  popOverProps,
  isDemoAction = false,
  popoverId,
  showAutomatically = false,
  batteryLowFlag = false,
}: ButtonWithPopOverProps<T>) => {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  const handleMouseEnter = () => {
    if (!showAutomatically) {
      setIsPopoverOpen(true);
      if (popoverId) {
        store.dispatch(setOpenPopoverId(popoverId));
      }
    }
  };

  const handleMouseLeave = () => {
    if (!showAutomatically) {
      setIsPopoverOpen(false);
      if (popoverId) {
        store.dispatch(setOpenPopoverId(null));
      }
    }
  };

  React.useEffect(() => {
    if (batteryLowFlag && popoverId === "battery") {
      store.dispatch(setBatteryLowWarning(true));
    } else if (!batteryLowFlag && popoverId === "battery") {
      store.dispatch(setBatteryLowWarning(false));
    }
  }, [batteryLowFlag, popoverId]);

  const {
    iconClassName,
    icon,
    label,
    onClick,
    statusDotColor,
    ...restButtonProps
  } = buttonProps;
  return (
    <div
      className="button-with-popover"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="relative">
        <button
          {...restButtonProps}
          onClick={isDemoAction ? onClick : () => {}}
        >
          <img
            src={icon}
            alt={Array.isArray(label) ? label[0] : label}
            className={classNames(iconClassName, "transition-all duration-300")}
          />
          {statusDotColor && (
            <div className="absolute top-[0px] right-[3px] transform-none z-10">
              <span
                className={classNames("status-dot-absolute status-dot-corner", {
                  "bg-green-500": statusDotColor === "greenStatusDot",
                  "bg-red-500": statusDotColor === "redStatusDot",
                  "bg-yellow-500": statusDotColor === "yellowStatusDot",
                  "bg-blue-500": statusDotColor === "bg-editDot",
                })}
              ></span>
            </div>
          )}
        </button>
      </div>
      {(isPopoverOpen ||
        showAutomatically ||
        (batteryLowFlag && popoverId === "battery") ||
        (batteryLowFlag && popoverId === "communication") ||
        (batteryLowFlag && popoverId === "gps") ||
        (batteryLowFlag && popoverId === "visnav")) && (
        <div>
          <PopOverContent as T {...popOverProps} />
        </div>
      )}
    </div>
  );
};

export default ButtonWithPopOver;
