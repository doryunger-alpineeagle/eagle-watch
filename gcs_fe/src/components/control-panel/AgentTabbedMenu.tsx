import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import {
  NestedStoreObject,
  setControlPanelState,
} from "../../store/appDataSlice";
import store from "../../store";
import AgentStatusTab from "./AgentStatusTab";
import AgentLayersTab from "./AgentLayersTab";
import AgentCommandsTab from "./AgentCommandsTab";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import "./AgentTabbedMenu.css";

interface AgentTabbedMenuProps {
  agentId: string;
}

const getAgentIcon = (agentId: string): string => {
  const agentType = store.getState().appData.appState.agentType as string;
  const activeAgents = store.getState().swarmData.activeNodes;
  const isOnline = activeAgents && activeAgents.includes(agentId);

  if (agentType === "uav") {
    return isOnline ? "/icons/agent-icon.png" : "/icons/vtol-icon.png";
  }
  if (agentType === "mr") {
    return isOnline ? "/icons/agent-mr-icon.png" : "/icons/mr-icon.png";
  }
  return "/icons/vtol-icon.png";
};

const AgentTabbedMenu: React.FC<AgentTabbedMenuProps> = ({ agentId }) => {
  const controlPanelActiveTab = useSelector((state: RootState) => {
    const controlPanel = state.appData.appState.controlPanel as
      | NestedStoreObject
      | undefined;
    if (controlPanel && typeof controlPanel === "object") {
      return (controlPanel.activeTab as string) ?? "status";
    }
    return "status";
  });

  const controlPanelSelectedAgent = useSelector((state: RootState) => {
    const controlPanel = state.appData.appState.controlPanel as
      | NestedStoreObject
      | undefined;
    if (controlPanel && typeof controlPanel === "object") {
      return (controlPanel.selectedAgent as string) ?? "";
    }
    return "";
  });

  const allowCommands = useSelector(
    (state: RootState) => state.featureFlags.allowCommands,
  );

  const [activeTab, setActiveTab] = useState<string>("status");

  useEffect(() => {
    if (controlPanelSelectedAgent === agentId && controlPanelActiveTab) {
      setActiveTab(controlPanelActiveTab);
    }
  }, [controlPanelSelectedAgent, controlPanelActiveTab, agentId]);

  const tabs = useMemo(() => {
    const baseTabs = [
      {
        id: "status",
        label: "STATUS",
      },
      {
        id: "tools",
        label: "TOOLS",
      },
      ...(allowCommands
        ? [
            {
              id: "commands",
              label: "COMMANDS",
            },
          ]
        : []),
      {
        id: "layers",
        label: "LAYERS",
      },
    ];
    return baseTabs;
  }, [allowCommands]);

  const renderActiveTab = () => {
    switch (activeTab) {
      case "status":
        return <AgentStatusTab agentId={agentId} />;
      case "tools":
        return (
          <div className="agent-tabbed-menu-content">
            <ComponentFactory
              type="nodeWrapper"
              props={{
                componentName: "ToolsCell",
                componentProps: { agentId },
              }}
            />
          </div>
        );
      case "commands":
        return (
          <div className="agent-tabbed-menu-content">
            <AgentCommandsTab agentId={agentId} />
          </div>
        );
      case "layers":
        return <AgentLayersTab agentId={agentId} />;
      default:
        return <AgentStatusTab agentId={agentId} />;
    }
  };

  const agentIcon = getAgentIcon(agentId);

  return (
    <div className="agent-tabbed-menu">
      <div className="agent-tabbed-menu-header">
        <img
          src={agentIcon}
          alt="Agent Icon"
          className="agent-tabbed-menu-icon"
        />
        <div className="agent-tabbed-menu-agent-name">{agentId}</div>
      </div>
      <div className="agent-tabbed-menu-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            data-tutorial={`swarm-tab-${tab.id}`}
            onClick={() => {
              setActiveTab(tab.id);
              store.dispatch(setControlPanelState({ activeTab: tab.id }));
            }}
            className={`agent-tabbed-menu-tab ${
              activeTab === tab.id
                ? "agent-tabbed-menu-tab-active"
                : "agent-tabbed-menu-tab-inactive"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="agent-tabbed-menu-content-wrapper">
        {renderActiveTab()}
      </div>
    </div>
  );
};

export default React.memo(AgentTabbedMenu);
