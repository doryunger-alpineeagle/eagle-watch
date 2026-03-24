import React from "react";
import NavMenu from "../components/nav-menu/NavMenu";
import { useSelector } from "react-redux";
import { NestedStoreObject } from "../store/appDataSlice";
import { RootState } from "../store";
import ReadOnlyOrbitMenu from "../components/mission-objectives-menu/ReadOnlyOrbitMenu";
import ThreadsPopUp from "../components/threats/ThreadsPopUp";
import AgentsStatusMenu from "../components/agents-status-menu/AgentsStatusMenu";
import SentinelLayersMenu from "../components/sentinel-layers-menu/SentinelLayersMenu";
import SentinelPilotMenu from "../components/sentinel-pilot-menu/SentinelPilotMenu";
import SwarmManagementMenu from "../components/swarm-management-menu/SwarmManagementMenu";

interface DefaultTemplateProps {
  updateMissionDetailsState: (
    key: string,
    value: string | boolean | number,
    nestedKey?: string,
  ) => void;
}

const DefaultTemplate: React.FC<DefaultTemplateProps> = ({
  updateMissionDetailsState,
}) => {
  const missionDetails = useSelector(
    (state: RootState) =>
      state.appData.appState.missionDetails as NestedStoreObject,
  );
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );
  const selectedDetection = useSelector(
    (state: RootState) => state.appData.appState.selectedDetection,
  );
  const isNavButtonHovered = useSelector(
    (state: RootState) => state.appData.appState.isNavButtonHovered as boolean,
  );

  return (
    <>
      <>
        {missionDetails && (
          <div data-tutorial="nav-menu">
            <NavMenu
              missionDetails={missionDetails}
              updateMissionDetailsState={updateMissionDetailsState}
            />
          </div>
        )}
        <div
          className={`transition-opacity duration-200 ${isNavButtonHovered ? "opacity-55" : "opacity-100"}`}
        >
          {missionDetails &&
            swarmAgents &&
            missionDetails.currentStep === "missionLayers" && (
              <ReadOnlyOrbitMenu missionDetails={missionDetails} />
            )}

          {missionDetails &&
            swarmAgents &&
            missionDetails.currentStep === "agentsStatus" && (
              <AgentsStatusMenu />
            )}
          {missionDetails &&
            swarmAgents &&
            missionDetails.currentStep === "sentinelPilot" && (
              <SentinelPilotMenu />
            )}
          {missionDetails &&
            swarmAgents &&
            missionDetails.currentStep === "sentinelLayers" && (
              <SentinelLayersMenu />
            )}
          {missionDetails &&
            swarmAgents &&
            missionDetails.currentStep === "swarmManagement" && (
              <SwarmManagementMenu title="SWARM MANAGEMENT" />
            )}
        </div>
        {selectedDetection && <ThreadsPopUp />}
      </>
    </>
  );
};

export default DefaultTemplate;
