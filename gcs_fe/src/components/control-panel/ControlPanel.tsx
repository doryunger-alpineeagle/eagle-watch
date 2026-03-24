import React, { useState, useEffect, useCallback } from "react";
import "./ControlPanel.css";

interface ControlPanelProps {
  columnCount?: number;
  row1Content?: React.ReactNode;
  row2Content?: React.ReactNode[];
  collapsedViewMode?: "two-rows" | "single-row";
  className?: string;
  onExpandedChange?: (isExpanded: boolean) => void;
  calculatedWidth?: string;
  isExpanded?: boolean;
}

const ControlPanel: React.FC<ControlPanelProps> = ({
  columnCount = 3,
  row1Content,
  row2Content = [],
  collapsedViewMode = "two-rows",
  className = "",
  onExpandedChange,
  calculatedWidth,
  isExpanded: externalIsExpanded,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isExpanded =
    externalIsExpanded !== undefined ? externalIsExpanded : internalExpanded;
  const [calculatedHeight, setCalculatedHeight] = useState({
    collapsed: "22vh",
    expanded: "42vh",
  });
  const REFERENCE_HEIGHT = 1080;
  const [viewportHeight, setViewportHeight] = useState(window.innerHeight);

  const calculateResponsiveHeight = useCallback(() => {
    const viewportHeight = window.innerHeight;

    const SMALL_SCREEN_THRESHOLD = 800;
    const LARGE_SCREEN_THRESHOLD = 1200;

    const isCollapsedSingleRow =
      !isExpanded && (!row1Content || collapsedViewMode === "single-row");

    const isExpandedSingleRow = isExpanded && !row1Content;

    const COLLAPSED_MIN = isCollapsedSingleRow ? 17 : 22;
    const COLLAPSED_MAX = isCollapsedSingleRow ? 12 : 16;

    const EXPANDED_TWO_ROW_MIN = 42;
    const EXPANDED_TWO_ROW_MAX = 32;
    const EXPANDED_SINGLE_ROW_MIN = EXPANDED_TWO_ROW_MIN * 0.9;
    const EXPANDED_SINGLE_ROW_MAX = EXPANDED_TWO_ROW_MAX * 0.8;
    const EXPANDED_MIN = isExpandedSingleRow
      ? EXPANDED_SINGLE_ROW_MIN
      : EXPANDED_TWO_ROW_MIN;
    const EXPANDED_MAX = isExpandedSingleRow
      ? EXPANDED_SINGLE_ROW_MAX
      : EXPANDED_TWO_ROW_MAX;

    let collapsedPercent: number;
    let expandedPercent: number;

    if (viewportHeight <= SMALL_SCREEN_THRESHOLD) {
      collapsedPercent = COLLAPSED_MIN;
      expandedPercent = EXPANDED_MIN;
    } else if (viewportHeight >= LARGE_SCREEN_THRESHOLD) {
      collapsedPercent = COLLAPSED_MAX;
      expandedPercent = EXPANDED_MAX;
    } else {
      const ratio =
        (viewportHeight - SMALL_SCREEN_THRESHOLD) /
        (LARGE_SCREEN_THRESHOLD - SMALL_SCREEN_THRESHOLD);
      collapsedPercent =
        COLLAPSED_MIN - (COLLAPSED_MIN - COLLAPSED_MAX) * ratio;
      expandedPercent = EXPANDED_MIN - (EXPANDED_MIN - EXPANDED_MAX) * ratio;
    }

    setCalculatedHeight({
      collapsed: `${collapsedPercent}vh`,
      expanded: `${expandedPercent}vh`,
    });
  }, [isExpanded, row1Content, collapsedViewMode]);

  useEffect(() => {
    calculateResponsiveHeight();

    const handleResize = () => {
      calculateResponsiveHeight();
      setViewportHeight(window.innerHeight);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isExpanded, row1Content, collapsedViewMode, calculateResponsiveHeight]);

  const getAspectRatioAdjustedWidth = (): string => {
    if (calculatedWidth) {
      return calculatedWidth;
    }

    const COLLAPSED_WIDTH_REF = 10;
    const EXPANDED_WIDTH_REF = 20;
    const baseWidth = isExpanded ? EXPANDED_WIDTH_REF : COLLAPSED_WIDTH_REF;
    return `${baseWidth}%`;
  };

  const toggleExpanded = () => {
    if (externalIsExpanded !== undefined && onExpandedChange) {
      const newState = !externalIsExpanded;
      onExpandedChange(newState);
    } else {
      const newExpandedState = !internalExpanded;
      setInternalExpanded(newExpandedState);
      onExpandedChange?.(newExpandedState);
    }
  };

  const shouldShowSingleRow =
    !row1Content || (!isExpanded && collapsedViewMode === "single-row");
  const singleRowContent =
    row2Content.length > 0
      ? row2Content
      : Array.from({ length: columnCount }).map((_, idx) => (
          <div key={idx} className="control-panel-placeholder">
            Row 2 - Column {idx + 1}
          </div>
        ));

  const panelStyle = {
    "--calculated-width": getAspectRatioAdjustedWidth(),
    "--calculated-height-collapsed": calculatedHeight.collapsed,
    "--calculated-height-expanded": calculatedHeight.expanded,
    "--viewport-height": `${viewportHeight}px`,
    "--reference-height": `${REFERENCE_HEIGHT}px`,
  } as React.CSSProperties;

  return (
    <div
      className={`control-panel ${isExpanded ? "expanded" : "collapsed"} ${shouldShowSingleRow ? "collapsed-single-row" : ""} ${className}`}
      data-tutorial="swarm-panel"
      style={panelStyle}
    >
      <button
        onClick={toggleExpanded}
        className="control-panel-toggle"
        aria-label={isExpanded ? "Collapse panel" : "Expand panel"}
      >
        {isExpanded ? "▼" : "▲"}
      </button>
      {shouldShowSingleRow ? (
        <div
          className="control-panel-single-row"
          style={{ gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}
        >
          {singleRowContent.map((content, idx) => (
            <div key={idx} className="control-panel-cell">
              {content}
            </div>
          ))}
        </div>
      ) : (
        <div
          className="control-panel-grid"
          style={{ gridTemplateColumns: `repeat(${columnCount}, 1fr)` }}
        >
          <div className="control-panel-row1">
            {row1Content || (
              <div className="control-panel-placeholder">Row 1 Content</div>
            )}
          </div>
          <div className="control-panel-row2">
            {row2Content.length > 0
              ? row2Content.map((content, idx) => (
                  <div key={idx} className="control-panel-cell">
                    {content}
                  </div>
                ))
              : Array.from({ length: columnCount }).map((_, idx) => (
                  <div key={idx} className="control-panel-cell">
                    <div className="control-panel-placeholder">
                      Row 2 - Column {idx + 1}
                    </div>
                  </div>
                ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ControlPanel;
