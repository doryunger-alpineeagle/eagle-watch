import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import store, { RootState } from "../../../store";
import { setAppState, setControlPanelState } from "../../../store/appDataSlice";

interface ToolsCellProps {
  agentId: string;
}

const ToolsCell: React.FC<ToolsCellProps> = React.memo(({ agentId }) => {
  const isScannerDisplayOpen = useSelector(
    (state: RootState) => state.appData.appState.isScannerDisplayOpen,
  );
  const scannerDisplayAgentId = useSelector(
    (state: RootState) =>
      state.appData.appState.scannerDisplayAgentId as string | null,
  );
  const isPIPOpen = useSelector(
    (state: RootState) => state.appData.appState.isPIPOpen,
  );
  const splitScreenEnabled = useSelector(
    (state: RootState) => state.appData.appState.splitScreenEnabled,
  );
  const eagleModules = useSelector(
    (state: RootState) => state.appData.appState.eagleModules as string,
  );
  const videoTopics = useSelector(
    (state: RootState) => state.videoTopics.topics,
  );
  const videoTopicsError = useSelector(
    (state: RootState) => state.videoTopics.error,
  );
  const isDebugMode = useSelector(
    (state: RootState) => state.appData.appState.isDebugMode,
  );
  const isDebugToolOpen = useSelector(
    (state: RootState) => state.appData.appState.isDebugToolOpen,
  );
  const debugToolAgentId = useSelector(
    (state: RootState) =>
      state.appData.appState.debugToolAgentId as string | null,
  );

  const isScannerDisplayOpenForThisAgent = Boolean(
    isScannerDisplayOpen && scannerDisplayAgentId === agentId,
  );

  const isDebugToolOpenForThisAgent = Boolean(
    isDebugToolOpen && debugToolAgentId === agentId,
  );

  const hasVideoFeeding = Boolean(
    eagleModules &&
      eagleModules
        .split(",")
        .map((m) => m.trim())
        .includes("video_feeding"),
  );

  const hasActiveVideoStreams = Boolean(
    hasVideoFeeding &&
      videoTopics &&
      videoTopics.length > 0 &&
      !videoTopicsError,
  );

  const isVideoStreamDisabled = Boolean(
    isPIPOpen || splitScreenEnabled || !hasActiveVideoStreams,
  );

  const handleScannerDisplayToggle = () => {
    if (isScannerDisplayOpenForThisAgent) {
      store.dispatch(
        setAppState({
          isScannerDisplayOpen: false,
          scannerDisplayAgentId: null,
        }),
      );
    } else {
      store.dispatch(
        setAppState({
          isScannerDisplayOpen: true,
          scannerDisplayAgentId: agentId,
        }),
      );
      store.dispatch(
        setControlPanelState({
          expanded: false,
        }),
      );
    }
  };

  const handleVideoStreamToggle = () => {
    if (isPIPOpen) {
      store.dispatch(setAppState({ isPIPOpen: false }));
    } else {
      store.dispatch(setAppState({ isPIPOpen: true }));
    }
  };

  const handleDebugToolToggle = () => {
    if (isDebugToolOpenForThisAgent) {
      store.dispatch(
        setAppState({
          isDebugToolOpen: false,
          debugToolAgentId: null,
        }),
      );
    } else {
      store.dispatch(
        setAppState({
          isDebugToolOpen: true,
          debugToolAgentId: agentId,
        }),
      );
    }
  };

  return (
    <div className="agent-tools-container">
      <div className="agent-tools-grid">
        <div className="agent-tool-item">
          <button
            onClick={handleScannerDisplayToggle}
            disabled={isScannerDisplayOpenForThisAgent}
            className={`agent-tool-button ${
              isScannerDisplayOpenForThisAgent
                ? "agent-tool-button-disabled"
                : "agent-tool-button-enabled"
            }`}
          >
            <img
              src="/icons/scanner-display-icon.png"
              alt="Scanner Display"
              className="agent-tool-icon"
            />
          </button>
          <span className="agent-tool-label">SCANNER DISPLAY</span>
        </div>
        {hasActiveVideoStreams && (
          <div className="agent-tool-item">
            <button
              onClick={handleVideoStreamToggle}
              disabled={isVideoStreamDisabled}
              className={`agent-tool-button ${
                isVideoStreamDisabled
                  ? "agent-tool-button-disabled"
                  : "agent-tool-button-enabled"
              }`}
            >
              <img
                src="/icons/video-stream-camera.png"
                alt="Video Stream"
                className="agent-tool-icon"
              />
            </button>
            <span className="agent-tool-label">VIDEO STREAM</span>
          </div>
        )}
        {isDebugMode && (
          <div className="agent-tool-item">
            <button
              onClick={handleDebugToolToggle}
              disabled={isDebugToolOpenForThisAgent}
              className={`agent-tool-button ${
                isDebugToolOpenForThisAgent
                  ? "agent-tool-button-disabled"
                  : "agent-tool-button-enabled"
              }`}
            >
              <img
                src="/icons/debug-mode-icon.png"
                alt="Debug Tool"
                className="agent-tool-icon"
              />
            </button>
            <span className="agent-tool-label">DEBUG TOOL</span>
          </div>
        )}
      </div>
    </div>
  );
});

ToolsCell.displayName = "ToolsCell";
ToolsCell.propTypes = {
  agentId: PropTypes.string.isRequired,
};

export default ToolsCell;
