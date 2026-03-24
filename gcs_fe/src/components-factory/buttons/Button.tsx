import React, { useRef, useState } from "react";
import classNames from "classnames";
import ExpandedButton, { ExpandedButtonProps } from "./ExpandedButton";
import ButtonWithPopOver from "./ButtonWithPopOver";
import HoldToConfirmButton from "./HoldToConfirmButton";
import CollapsibleButton from "./CollapsibleButton";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";

export interface ButtonProps<T> {
  label?: string | string[];
  onClick: () => void;
  className?: string;
  children?: React.ReactNode;
  icon?: string;
  iconClassName?: string;
  statusDotColor?: string;
  isStepCompleted?: boolean;
  isCompletionRequired?: boolean;
  isDisabled?: boolean;
  isExpandedMode?: boolean;
  expandedModeProperties?: ExpandedButtonProps;
  buttonType?:
    | "default"
    | "popoverButton"
    | "holdToConfirm"
    | "collapsibleButton";
  popOverContent?: React.FC<T>;
  popOverProps?: T;
  popoverId?: string;
  batteryLowFlag?: boolean;
  isDemoAction?: boolean;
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
  collapsibleLabels?: [string, string];
  collapsibleContent?: React.ReactNode;
  collapsibleNodeWrapper?: {
    componentName: string;
    componentProps?: Record<string, unknown>;
    loadingSpinnerProps?: {
      width?: number | string;
      height?: number | string;
      loadingText?: string;
      spinnerColor?: string;
      backgroundColor?: string;
      textColor?: string;
      borderRadius?: string;
      padding?: string;
      showComponentName?: boolean;
    };
  };
  collapsibleAdditionalContentRequired?: boolean;
  arrowDisplay?: boolean;
  openArrow?: string;
  closeArrow?: string;
  arrowMarginLeft?: string;
  collapsibleInitialWidth?: string;
  collapsibleInitialHeight?: string;
  collapsibleButtonWidth?: string;
  collapsibleButtonHeight?: string;
  collapsibleIsButtonGrow?: boolean;
  collapsibleButtonBackground?: string;
  collapsibleContentBackground?: string;
  collapsibleAdditionalContentBackground?: string;
  hoverLabel?: string;
  dataTutorial?: string;
}

const Button = <T,>({
  label,
  onClick,
  className,
  children,
  icon,
  iconClassName,
  statusDotColor,
  isStepCompleted,
  isCompletionRequired,
  isDisabled,
  isExpandedMode,
  expandedModeProperties,
  buttonType,
  popOverContent,
  popOverProps,
  popoverId,
  batteryLowFlag,
  isDemoAction,
  holdDuration,
  progressColor,
  progressMode,
  width,
  height,
  opacity,
  disabledOpacity,
  borderStyle,
  collapsibleContent,
  collapsibleNodeWrapper,
  collapsibleAdditionalContentRequired,
  arrowDisplay,
  openArrow,
  closeArrow,
  arrowMarginLeft,
  collapsibleInitialWidth,
  collapsibleInitialHeight,
  collapsibleButtonWidth,
  collapsibleButtonHeight,
  collapsibleIsButtonGrow,
  collapsibleButtonBackground,
  collapsibleContentBackground,
  collapsibleAdditionalContentBackground,
  hoverLabel,
  dataTutorial,
}: ButtonProps<T>) => {
  const [hideLabelAfterTimeout, setHideLabelAfterTimeout] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const iconclassname = iconClassName;
  const isDemoMode = useSelector(
    (state: RootState) => state.appData.appState.isDemoMode,
  ) as boolean;
  const isMissionMode = useSelector(
    (state: RootState) => state.appData.appState.isMissionMode,
  ) as boolean;

  return (
    <div
      className={`w-full ${isExpandedMode ? "mr-[6px]" : ""} transition-standard`}
    >
      {isExpandedMode && expandedModeProperties ? (
        <ExpandedButton {...expandedModeProperties} />
      ) : buttonType === "popoverButton" && popOverContent && popOverProps ? (
        <ButtonWithPopOver<T>
          buttonProps={{
            onClick,
            className,
            children,
            icon,
            label,
            iconClassName,
            statusDotColor,
          }}
          popOverContent={popOverContent}
          popOverProps={popOverProps}
          popoverId={popoverId}
          batteryLowFlag={batteryLowFlag}
          isDemoAction={isDemoAction}
        />
      ) : buttonType === "holdToConfirm" ? (
        <HoldToConfirmButton<T>
          buttonProps={{
            onClick,
            className,
            children,
            icon,
            label,
            iconClassName,
            statusDotColor,
            isDisabled,
          }}
          holdDuration={holdDuration}
          progressColor={progressColor}
          progressMode={progressMode}
          width={width}
          height={height}
          opacity={opacity}
          disabledOpacity={disabledOpacity}
          borderStyle={borderStyle}
        />
      ) : buttonType === "collapsibleButton" ? (
        <CollapsibleButton
          title={Array.isArray(label) ? label : [label || "", label || ""]}
          content={collapsibleContent}
          nodeWrapper={collapsibleNodeWrapper}
          additionalContentRequired={collapsibleAdditionalContentRequired}
          arrowDisplay={arrowDisplay}
          openArrow={openArrow}
          closeArrow={closeArrow}
          arrowMarginLeft={arrowMarginLeft}
          initialWidth={collapsibleInitialWidth}
          initialHeight={collapsibleInitialHeight}
          buttonWidth={collapsibleButtonWidth}
          buttonHeight={collapsibleButtonHeight}
          isButtonGrow={collapsibleIsButtonGrow}
          buttonBackground={collapsibleButtonBackground}
          contentBackground={collapsibleContentBackground}
          additionalContentBackground={collapsibleAdditionalContentBackground}
        />
      ) : (
        <div className="relative group" data-tutorial={dataTutorial}>
          <button
            onClick={isDemoMode ? () => {} : onClick}
            onMouseEnter={() => {
              if (hoverLabel) {
                store.dispatch(setAppState({ isNavButtonHovered: true }));
                setHideLabelAfterTimeout(false);

                hoverTimeoutRef.current = setTimeout(() => {
                  setHideLabelAfterTimeout(true);
                  store.dispatch(setAppState({ isNavButtonHovered: false }));
                }, 3000);
              }
            }}
            onMouseLeave={() => {
              if (hoverLabel) {
                if (hoverTimeoutRef.current) {
                  clearTimeout(hoverTimeoutRef.current);
                  hoverTimeoutRef.current = null;
                }
                setHideLabelAfterTimeout(false);
                store.dispatch(setAppState({ isNavButtonHovered: false }));
              }
            }}
            className={classNames(
              "button-base",
              isExpandedMode ? "slide-out-right" : "fade-in",
              className,
            )}
          >
            {icon &&
              (isDisabled ? (
                <img
                  src={icon}
                  alt={Array.isArray(label) ? label[0] : label}
                  className={classNames(iconclassname, "transition-standard")}
                  style={{ filter: "brightness(0.5)" }}
                />
              ) : (
                <img
                  src={icon}
                  alt={Array.isArray(label) ? label[0] : label}
                  className={classNames(
                    iconclassname,
                    "transition-standard hover:scale-105",
                  )}
                />
              ))}
            {label && <span>{label}</span>}
            {(!isDemoMode || isMissionMode) && (
              <>
                {isCompletionRequired && !isStepCompleted && (
                  <div className="absolute top-[1px] right-[1px] transform-none z-10">
                    <span className="status-dot-absolute status-dot-corner status-dot-yellow"></span>
                  </div>
                )}{" "}
              </>
            )}
            {statusDotColor && (
              <div className="absolute top-[0px] right-[0px] transform-none z-10">
                <span
                  className={classNames(
                    "status-dot-absolute status-dot-corner",
                    {
                      "status-dot-green": statusDotColor === "greenStatusDot",
                      "status-dot-red": statusDotColor === "redStatusDot",
                      "status-dot-yellow": statusDotColor === "yellowStatusDot",
                      "status-dot-edit": statusDotColor === "bg-editDot",
                    },
                  )}
                ></span>
              </div>
            )}
            {children}
          </button>
          {hoverLabel && !hideLabelAfterTimeout && (
            <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 pointer-events-none opacity-0 group-hover:opacity-100 -translate-x-4 group-hover:translate-x-0 transition-all duration-300 ease-out z-[9999]">
              <div className="bg-background text-textPrimary px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap font-roboto text-xs font-bold tracking-wider border border-gray-700">
                {hoverLabel}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default React.memo(Button) as typeof Button;
