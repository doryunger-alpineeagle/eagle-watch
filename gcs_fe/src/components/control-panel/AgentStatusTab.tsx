import React, { useMemo, useState, useEffect } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import FilteredGPSMenu from "./FilteredGPSMenu";
import FilteredCommunicationMenu from "./FilteredCommunicationMenu";
import { useControlPanelState } from "./hooks/useControlPanelState";
import "./AgentStatusTab.css";

interface AgentStatusTabProps {
  agentId: string;
}

const AgentStatusTab: React.FC<AgentStatusTabProps> = ({ agentId }) => {
  const agentType = store.getState().appData.appState.agentType as string;
  const [activeSubTab, setActiveSubTab] = useState<string>("overview");
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );
  const {
    selectedAgent: selectedControlPanelAgent,
    selectedSubTab: selectedControlPanelSubTab,
  } = useControlPanelState();

  useEffect(() => {
    if (selectedControlPanelAgent === agentId && selectedControlPanelSubTab) {
      setActiveSubTab(selectedControlPanelSubTab);
    }
  }, [selectedControlPanelAgent, selectedControlPanelSubTab, agentId]);

  const subTabs = [
    {
      id: "overview",
      icon: "/icons/agent-staus-icon.png",
      tooltip: "Overview",
      iconClassName: "agent-status-subtab-icon-overview",
    },
    {
      id: "network",
      icon: "/icons/cell-comunication-icon.png",
      tooltip: "Network",
      iconClassName: "agent-status-subtab-icon-network",
    },
    {
      id: "gps",
      icon: "/icons/gps-status-icon.png",
      tooltip: "GPS",
      iconClassName: "agent-status-subtab-icon-gps",
    },
  ];

  const overviewGrid = useMemo(
    () => ({
      rows: 4,
      columns: 2,
      className: "gap-y-2 gap-x-2",
      cells: [
        {
          cellsItems: [
            {
              title: "BATTERY LEVEL",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "BatteryCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "GPS RECEPTION",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "GPSCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "SIGNAL STRENGTH",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "SignalStrengthCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "HOME DISTANCE",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "HomeDistanceCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "ALTITUDE",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "AltitudeCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "GROUND SPEED",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.1875rem] font-semibold pl-[0.5rem] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "SpeedCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
      ],
    }),
    [agentId, agentType],
  );

  const renderSubTabContent = () => {
    switch (activeSubTab) {
      case "overview":
        return (
          <ComponentFactory
            type="gridList"
            props={
              {
                type: "grid",
                divider: "bg-white h-[0.0625rem] w-[17.5rem] mx-auto my-2",
                grids: [overviewGrid],
              } as GridListProps
            }
          />
        );
      case "network":
        return (
          <div className="w-full h-full agent-status-menu-wrapper">
            <FilteredCommunicationMenu agentId={agentId} />
          </div>
        );
      case "gps":
        return (
          <div className="w-full h-full agent-status-menu-wrapper">
            <FilteredGPSMenu agentId={agentId} agentsData={agentsData} />
          </div>
        );
      default:
        return (
          <ComponentFactory
            type="gridList"
            props={
              {
                type: "grid",
                divider: "bg-white h-[0.0625rem] w-[17.5rem] mx-auto my-2",
                grids: [overviewGrid],
              } as GridListProps
            }
          />
        );
    }
  };

  return (
    <div className="agent-status-tab-container">
      <div className="agent-status-subtabs">
        {subTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`agent-status-subtab ${
              activeSubTab === tab.id
                ? "agent-status-subtab-active"
                : "agent-status-subtab-inactive"
            }`}
            title={tab.tooltip}
          >
            <img
              src={tab.icon}
              alt={tab.tooltip}
              className={`agent-status-subtab-icon ${tab.iconClassName || ""}`}
            />
          </button>
        ))}
      </div>
      <div className="agent-status-subtab-content-wrapper font-roboto flex flex-col w-full bg-transparent pl-[2%] pr-[2%] tracking-wide">
        {renderSubTabContent()}
      </div>
    </div>
  );
};

export default React.memo(AgentStatusTab);
