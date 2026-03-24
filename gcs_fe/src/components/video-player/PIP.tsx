import React, { useState, useEffect, useCallback } from "react";
import DraggableWindow from "../../components-factory/layout/DraggableWindow";
import store from "../../store";
import { setAppState } from "../../store/appDataSlice";

interface PIPProps {
  onFullscreenClick: () => void;
}

const PIP_WIDTH = 320;
const PIP_HEIGHT = 240;

const PIP: React.FC<PIPProps> = ({ onFullscreenClick }) => {
  const getInitialPosition = useCallback(() => {
    const mapContainer = document.querySelector(
      ".map-container",
    ) as HTMLElement;

    if (!mapContainer) {
      return { leftPercent: 0, bottomPercent: 0 };
    }

    const containerWidth = mapContainer.clientWidth;

    const marginXPercent = 2;
    const marginYPercent = 2;
    const leftPercent = Math.min(
      85,
      100 - (PIP_WIDTH / containerWidth) * 100 - marginXPercent,
    );
    const bottomPercent = marginYPercent;

    return {
      leftPercent,
      bottomPercent,
    };
  }, []);

  const [initialPosition, setInitialPosition] = useState(() =>
    getInitialPosition(),
  );

  useEffect(() => {
    const updatePosition = () => {
      setInitialPosition(getInitialPosition());
    };

    const timer = setTimeout(updatePosition, 100);
    window.addEventListener("resize", updatePosition);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", updatePosition);
    };
  }, [getInitialPosition]);

  return (
    <DraggableWindow
      onClose={() => store.dispatch(setAppState({ isPIPOpen: false }))}
      title="VIDEO STREAM"
      initialPosition={initialPosition}
    >
      <div
        className="relative flex flex-col items-center justify-center gap-2"
        style={{
          width: `${PIP_WIDTH}px`,
          height: `${PIP_HEIGHT}px`,
          background: "rgba(0, 0, 0, 0.9)",
          border: "2px solid #374151",
          borderRadius: "8px",
        }}
      >
        <span className="font-roboto text-[18px] font-semibold text-textPrimary tracking-wide text-center px-4">
          Video Feeding Available
        </span>
        <span className="font-space text-[12px] text-textPrimary/70 text-center px-4">
          [click on the full screen button]
        </span>
        <button
          className="pip-button absolute bottom-2 right-2 bg-iconButtonBackground hover:bg-menuItemBackground p-2 rounded transition-colors duration-200"
          onClick={onFullscreenClick}
          title="Open fullscreen"
        >
          <img
            src="/icons/full-screen-icon.png"
            alt="Fullscreen"
            className="w-6 h-6"
            draggable={false}
          />
        </button>
      </div>
    </DraggableWindow>
  );
};

export default PIP;
