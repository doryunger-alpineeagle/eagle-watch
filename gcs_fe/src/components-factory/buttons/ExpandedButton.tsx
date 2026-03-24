import React from "react";
import classNames from "classnames";

export interface ExpandedButtonProps {
  label?: string;
  isExpandedMode?: boolean;
  expandedModeTitle?: string;
  expandedModeButtonLabel?: string;
  expandedModeButtonClassName?: string;
  expandedModeButtonOnClick?: () => void;
  expandedElementClassName?: string;
  expandedIconMode?: string;
  exitExpandedModeIcon?: string;
  definedWidth?: string;
  onCloseExpandedMode?: () => void;
  expandedIconModeClassName?: string;
  isExpandedButtonReady?: boolean;
  disabledExpandedButton?: string;
  additionalClassNameAvailable?: string;
  additionalClassNameUnavailable?: string;
  disabledExpandedButtonIcon?: string;
  enabledExpandedButtonIcon?: string;
  showExpandedContent?: boolean;
}
const ExpandedButton: React.FC<ExpandedButtonProps> = ({
  label,
  isExpandedMode,
  expandedElementClassName,
  expandedIconMode,
  expandedIconModeClassName,
  expandedModeTitle,
  expandedModeButtonLabel,
  expandedModeButtonClassName,
  isExpandedButtonReady,
  additionalClassNameAvailable,
  additionalClassNameUnavailable,
  disabledExpandedButtonIcon,
  enabledExpandedButtonIcon,
  expandedModeButtonOnClick,
  onCloseExpandedMode,
  exitExpandedModeIcon,
  definedWidth,
  showExpandedContent = true,
}) => {
  return (
    <div
      className={classNames(
        `flex items-center gap-3 p-2 ${definedWidth ? definedWidth : "w-full"} transform transition-all duration-2000`,
        isExpandedMode
          ? "translate-x-0 opacity-100 ease-out"
          : "translate-x-full opacity-0 ease-in",
        expandedElementClassName,
      )}
    >
      {showExpandedContent ? (
        <>
          <span className="text-sm font-medium">
            <img
              src={expandedIconMode}
              alt={label}
              className={expandedIconModeClassName}
            />
          </span>
          <span className="text-m font-medium text-textPrimary font-roboto">
            {expandedModeTitle}
          </span>
          <button
            disabled={!isExpandedButtonReady}
            onClick={expandedModeButtonOnClick}
            className={classNames(
              expandedModeButtonClassName,
              isExpandedButtonReady
                ? `${additionalClassNameAvailable} ${isExpandedButtonReady ? "highlight" : ""}`
                : additionalClassNameUnavailable,
            )}
          >
            <img
              src={
                isExpandedButtonReady
                  ? enabledExpandedButtonIcon
                  : disabledExpandedButtonIcon
              }
              alt={label}
              className={"icon-small mt-[4px]"}
            />
            {expandedModeButtonLabel}
          </button>
          <span
            onClick={onCloseExpandedMode}
            className="cursor-pointer hover:scale-110 transition-standard"
          >
            <img
              src={exitExpandedModeIcon}
              alt={label}
              className="w-[13px] h-[13px] max-w-[13px] mt-[2px]"
            />
          </span>
        </>
      ) : (
        <div
          className="w-full h-full flex items-center justify-center cursor-pointer"
          onClick={onCloseExpandedMode}
        >
          <img
            src={expandedIconMode}
            alt={label}
            className={expandedIconModeClassName}
          />
        </div>
      )}
    </div>
  );
};

export default ExpandedButton;
