import React from "react";
import { useSelector, shallowEqual } from "react-redux";
import store, { RootState } from "../../store";
import { setSelectedAgentTab } from "../../store/appDataSlice";
import SentinelOverviewMenu from "./SentinelOverviewMenu";
import { BatteryStatusMenu } from "../battery-status-menu/BatteryStatusMenu";
import { CommunicationStatusMenu } from "../communication-status-menu/CommunicationStatusMenu";
import { GPSStatusMenu } from "../gps-status-menu/GPSStatusMenu";

const TabbedAgentsMenu: React.FC = () => {
  const activeTab = useSelector(
    (state: RootState) => state.appData.appState.selectedAgentTab as string,
  );
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
    shallowEqual,
  );

  const tabs = [
    {
      id: "overview",
      label: "OVERVIEW",
    },
    {
      id: "energy",
      label: "ENERGY",
    },
    {
      id: "communication",
      label: "NETWORK",
    },
    {
      id: "gps",
      label: "GPS",
    },
  ];

  const renderActiveTab = () => {
    switch (activeTab) {
      case "overview":
        return <SentinelOverviewMenu />;
      case "energy":
        return (
          <div className="w-full h-full">
            <BatteryStatusMenu title="" agentsData={agentsData} />
          </div>
        );
      case "communication":
        return (
          <div className="w-full h-full">
            <CommunicationStatusMenu title="" agentsData={agentsData} />
          </div>
        );
      case "gps":
        return (
          <div className="w-full h-full">
            <GPSStatusMenu title="" agentsData={agentsData} />
          </div>
        );
      default:
        return <SentinelOverviewMenu />;
    }
  };

  return (
    <div className="default-box-layout min-h-[450px] max-h-[calc(100vh-140px)] p-0">
      <div className="relative left-[6px] text-[24px] font-roboto font-bold text-textPrimary mb-[22px] p-[20px] pb-0">
        SENTINEL STATUS
      </div>
      <div className="flex w-full">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() =>
              store.dispatch(
                setSelectedAgentTab(
                  tab.id as "overview" | "energy" | "communication" | "gps",
                ),
              )
            }
            className={`flex-1 py-3 text-sm font-roboto font-bold tracking-widest transition-colors duration-200 ${
              activeTab === tab.id
                ? "text-textPrimary bg-transparent"
                : "text-gray-400 hover:text-textPrimary bg-tabBackground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="flex-1 custom-scrollbar overflow-y-auto">
        <div className="w-full">{renderActiveTab()}</div>
      </div>
    </div>
  );
};

export default TabbedAgentsMenu;
