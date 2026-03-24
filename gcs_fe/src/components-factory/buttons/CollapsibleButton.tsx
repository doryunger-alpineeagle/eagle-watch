import React, { useState, useRef, useEffect } from "react";
import classNames from "classnames";
import NodeWrapper from "../layout/NodeWrapper";

export interface CollapsibleButtonProps {
  title: string[] | string;
  isOpen?: boolean;
  onToggle?: (isOpen: boolean) => void;
  className?: string;
  buttonClassName?: string;
  contentClassName?: string;

  content?: React.ReactNode;
  nodeWrapper?: {
    componentName: string;
    componentProps?: Record<string, unknown>;
    wrapperClassName?: string;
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

  additionalContentRequired?: boolean;

  arrowDisplay?: boolean;
  openArrow?: string;
  closeArrow?: string;

  initialWidth?: string;
  initialHeight?: string;
  buttonWidth?: string;
  buttonHeight?: string;
  isButtonGrow?: boolean;
  buttonBackground?: string;
  contentBackground?: string;
  additionalContentBackground?: string;
  arrowMarginLeft?: string;
}

const CollapsibleButton: React.FC<CollapsibleButtonProps> = ({
  title,
  isOpen: controlledIsOpen,
  onToggle,
  className = "",
  buttonClassName = "",
  contentClassName = "",
  content,
  nodeWrapper,
  additionalContentRequired = false,
  arrowDisplay = false,
  openArrow = "▲",
  closeArrow = "▼",
  arrowMarginLeft,
  initialWidth = "100px",
  initialHeight = "50px",
  buttonWidth = "250px",
  buttonHeight = "50px",
  buttonBackground,
  contentBackground,
  additionalContentBackground,
}) => {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [shouldRenderContent, setShouldRenderContent] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const isOpen =
    controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;

  const handleToggle = () => {
    const newIsOpen = !isOpen;
    if (controlledIsOpen === undefined) {
      setInternalIsOpen(newIsOpen);
    }

    if (newIsOpen) {
      setShouldRenderContent(true);
    }

    onToggle?.(newIsOpen);
  };

  useEffect(() => {
    if (!isOpen && shouldRenderContent) {
      const timer = setTimeout(() => {
        setShouldRenderContent(false);
      }, 200);

      return () => clearTimeout(timer);
    }
  }, [isOpen, shouldRenderContent]);

  const getTransitionClasses = () => {
    return "collapsible-content-base";
  };

  const getButtonStyles = (): React.CSSProperties => {
    const styles: React.CSSProperties = {};

    if (buttonBackground && !buttonBackground.startsWith("bg-")) {
      styles.backgroundColor = buttonBackground;
    }

    if (buttonWidth) {
      styles.width = buttonWidth;
    }
    if (buttonHeight) {
      styles.height = buttonHeight;
    }

    return styles;
  };

  const getContentStyles = (): React.CSSProperties => {
    const styles: React.CSSProperties = {};

    if (contentBackground && !contentBackground.startsWith("bg-")) {
      styles.backgroundColor = contentBackground;
    }

    if (isOpen && nodeWrapper?.loadingSpinnerProps?.height) {
      const height = nodeWrapper.loadingSpinnerProps.height;
      let heightValue: string;
      if (typeof height === "number") {
        heightValue = `${height * 1.5}px`;
      } else {
        const match = height.match(/^(\d+(?:\.\d+)?)(px|%)$/);
        if (match) {
          const numericValue = parseFloat(match[1]);
          const unit = match[2];
          heightValue = `${numericValue * 1.5}${unit}`;
        } else {
          heightValue = height;
        }
      }
      styles.maxHeight = heightValue;
    } else if (
      isOpen &&
      contentRef.current &&
      contentRef.current.scrollHeight > 0
    ) {
      styles.maxHeight = contentRef.current.scrollHeight + "px";
    } else {
      styles.maxHeight = "0px";
    }

    return styles;
  };

  const renderContent = () => {
    if (content) {
      return content;
    }

    if (nodeWrapper) {
      return (
        <NodeWrapper
          componentName={nodeWrapper.componentName}
          componentProps={nodeWrapper.componentProps}
          wrapperClassName={nodeWrapper.wrapperClassName || "w-full h-full"}
          loadingSpinnerProps={nodeWrapper.loadingSpinnerProps}
        />
      );
    }

    return null;
  };

  return (
    <div className={classNames("collapsible-button-container", className)}>
      <div className="flex">
        <button
          className={classNames(
            "collapsible-button",
            buttonClassName,
            buttonBackground,
          )}
          onClick={handleToggle}
          style={getButtonStyles()}
        >
          <span>
            {(() => {
              if (Array.isArray(title)) {
                return isOpen ? title[1] : title[0];
              }
              return title;
            })()}
          </span>
          {arrowDisplay && (
            <span style={{ marginLeft: arrowMarginLeft }}>
              {isOpen ? openArrow : closeArrow}
            </span>
          )}
        </button>
        {additionalContentRequired && (
          <div
            className={classNames(
              "collapsible-additional-content",
              isOpen
                ? "collapsible-additional-expanded"
                : "collapsible-additional-collapsed",
            )}
            style={{
              backgroundColor: additionalContentBackground || buttonBackground,
              height: initialHeight,
              width: initialWidth,
            }}
          >
            <div style={{ padding: "10px", color: "white" }}>
              Additional Content
            </div>
          </div>
        )}
      </div>
      <div
        ref={contentRef}
        className={classNames(
          getTransitionClasses(),
          contentClassName,
          contentBackground && contentBackground.startsWith("bg-")
            ? contentBackground
            : undefined,
        )}
        style={getContentStyles()}
      >
        {shouldRenderContent && renderContent()}
      </div>
    </div>
  );
};

export default CollapsibleButton;
