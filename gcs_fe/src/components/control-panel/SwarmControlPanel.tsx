import React, { useCallback } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import {
  setControlPanelState,
  NestedStoreObject,
} from "../../store/appDataSlice";
import store from "../../store";
import ControlPanel from "./ControlPanel";
import AgentTabbedMenu from "./AgentTabbedMenu";
import { useBeamsDataTracking } from "./hooks/useBeamsDataTracking";
import {
  getSwarmStatusColor,
  getAgentStatusColor,
  getAgentIssues,
  getAgentIcon,
  getAgentAltitude,
  getAgentSpeed,
  getGroupNameFromSwarm,
} from "./utils/swarmControlPanelUtils";
import "./SwarmControlPanel.css";

const SwarmControlPanel: React.FC = () => {
  const controlPanelExpanded = useSelector((state: RootState) => {
    const controlPanel = state.appData.appState.controlPanel as
      | NestedStoreObject
      | undefined;
    const expanded =
      (controlPanel &&
        typeof controlPanel === "object" &&
        "expanded" in controlPanel &&
        (controlPanel.expanded as boolean)) ??
      false;
    return expanded;
  });

  const currentSwarm = useSelector(
    (state: RootState) => state.appData.appState.currentSwarm,
  ) as string | null;
  const swarmStatus = useSelector(
    (state: RootState) => state.swarmData.swarmStatus,
  ) as string | null;
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  ) as string[];
  const processedAgentData = useSelector(
    (state: RootState) => state.agentStatus.processedData,
  );
  const agentType = useSelector(
    (state: RootState) => state.appData.appState.agentType,
  ) as string;
  const activeAgents = useSelector(
    (state: RootState) => state.swarmData.activeNodes,
  ) as string[];
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  ) as Record<string, unknown>;
  const alerts = useSelector((state: RootState) => state.alerts.alerts);
  const agentsWithBeams = useBeamsDataTracking(swarmAgents, agentsData);

  const handleExpandedChange = useCallback((newExpandedState: boolean) => {
    if (!newExpandedState) {
      store.dispatch(
        setControlPanelState({
          expanded: newExpandedState,
          selectedSubTab: "overview",
        }),
      );
    } else {
      store.dispatch(setControlPanelState({ expanded: newExpandedState }));
    }
  }, []);

  const row1Column2Data = null;

  const shouldShowSwarmRow = swarmAgents.length > 1;

  const row1Content = shouldShowSwarmRow ? (
    controlPanelExpanded ? (
      <div className="swarm-control-panel-row1-expanded">
        <div
          className={`swarm-control-panel-row1-column1 ${
            !row1Column2Data
              ? "swarm-control-panel-row1-column1-full-width"
              : ""
          }`}
        >
          <div className="swarm-control-panel-row1-content">
            <img
              src="/icons/swarm-vtol-icon.png"
              alt="Swarm Icon"
              className="swarm-control-panel-swarm-icon"
            />
            <div className="swarm-control-panel-swarm-name">
              {getGroupNameFromSwarm(currentSwarm)}
            </div>
            <div
              className="swarm-control-panel-status-bar"
              style={{ backgroundColor: getSwarmStatusColor(swarmStatus) }}
            />
          </div>
        </div>
        {row1Column2Data && (
          <>
            <div className="swarm-control-panel-row1-divider" />
            <div className="swarm-control-panel-row1-column2">
              {row1Column2Data}
            </div>
          </>
        )}
      </div>
    ) : (
      <div className="swarm-control-panel-row1-content">
        <img
          src="/icons/swarm-vtol-icon.png"
          alt="Swarm Icon"
          className="swarm-control-panel-swarm-icon"
        />
        <div className="swarm-control-panel-swarm-name">
          {getGroupNameFromSwarm(currentSwarm)}
        </div>
        <div
          className="swarm-control-panel-status-bar"
          style={{ backgroundColor: getSwarmStatusColor(swarmStatus) }}
        />
      </div>
    )
  ) : null;

  const row2Content = swarmAgents.map((agentId) => {
    const baseClass = controlPanelExpanded
      ? "swarm-control-panel-agent-cell-expanded"
      : "swarm-control-panel-agent-cell";
    const hasBeams = agentsWithBeams.has(agentId);
    const gradientClass = hasBeams
      ? "swarm-control-panel-agent-cell-gradient purple"
      : "";
    const className = gradientClass
      ? `${baseClass} ${gradientClass}`.trim()
      : baseClass;

    if (controlPanelExpanded) {
      return (
        <div key={agentId} className={className}>
          <AgentTabbedMenu agentId={agentId} />
        </div>
      );
    }

    const issues = getAgentIssues(agentId, alerts, processedAgentData);
    const agentIcon = getAgentIcon(agentId, agentType, activeAgents);

    return (
      <div key={agentId} className={className}>
        <div className="swarm-control-panel-agent-header">
          <div className="swarm-control-panel-agent-icon">
            <img
              src={agentIcon}
              alt="Agent Icon"
              className="swarm-control-panel-agent-icon-img"
            />
          </div>
          <div className="swarm-control-panel-agent-name">{agentId}</div>
        </div>
        {issues.length > 0 && (
          <div className="swarm-control-panel-agent-alerts">
            {issues.map((issue, idx) => (
              <div
                key={`${issue.type}-${idx}`}
                className="swarm-control-panel-agent-alert"
                title={issue.tooltip || issue.type}
              >
                <div style={{ position: "relative", display: "inline-block" }}>
                  {issue.isSvg ? (
                    <div
                      dangerouslySetInnerHTML={{ __html: issue.icon }}
                      className="swarm-control-panel-alert-icon"
                    />
                  ) : (
                    <img
                      src={issue.icon}
                      alt={issue.type}
                      className="swarm-control-panel-alert-icon"
                    />
                  )}
                  {issue.showBlinkingCross && (
                    <span
                      className={`${issue.crossClassName || "swarm-control-panel-alert-cross-default"} blink-warning`}
                    >
                      X
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <div
          className={`swarm-control-panel-agent-alt-speed${issues.length === 0 ? " swarm-control-panel-agent-alt-speed-no-alerts" : ""}`}
        >
          <div className="swarm-control-panel-altitude-group">
            <div className="swarm-control-panel-label-container">
              <div className="swarm-control-panel-label-top">ALT</div>
              <div className="swarm-control-panel-label-bottom">AMSL</div>
            </div>
            <div className="swarm-control-panel-value">
              {getAgentAltitude(agentId, agentsData)}
            </div>
          </div>
          <div className="swarm-control-panel-speed-group">
            <div className="swarm-control-panel-label-container">
              <div className="swarm-control-panel-label-top">SPEED</div>
              <div className="swarm-control-panel-label-bottom">GROUND</div>
            </div>
            <div className="swarm-control-panel-value">
              {getAgentSpeed(agentId, agentsData)}
            </div>
          </div>
        </div>
        <div
          className="swarm-control-panel-agent-status-bar"
          style={{
            backgroundColor: getAgentStatusColor(
              agentId,
              alerts,
              processedAgentData,
              agentsData,
            ),
          }}
        />
      </div>
    );
  });

  const calculateOptimalWidth = (): string => {
    const MIN_WIDTH_PER_AGENT = controlPanelExpanded ? 17 : 10;
    const MAX_WIDTH_PERCENT = 90;
    const widthPercent = Math.min(
      MIN_WIDTH_PER_AGENT * swarmAgents.length,
      MAX_WIDTH_PERCENT,
    );
    return `${Math.max(MIN_WIDTH_PER_AGENT, widthPercent)}%`;
  };

  if (!currentSwarm || swarmAgents.length === 0) {
    return null;
  }

  return (
    <ControlPanel
      columnCount={swarmAgents.length}
      row1Content={row1Content}
      row2Content={row2Content}
      onExpandedChange={handleExpandedChange}
      calculatedWidth={calculateOptimalWidth()}
      isExpanded={controlPanelExpanded}
    />
  );
};

export default SwarmControlPanel;
