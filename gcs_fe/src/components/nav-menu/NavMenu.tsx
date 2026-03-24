import React from "react";
import { NestedStoreObject } from "../../store/appDataSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import store from "../../store";
import { setAppState } from "../../store/appDataSlice";

interface NavMenuProps {
  missionDetails: NestedStoreObject;
  updateMissionDetailsState: (key: string, value: string) => void;
}

const MissionDataMenu: React.FC<NavMenuProps> = ({
  missionDetails,
  updateMissionDetailsState,
}) => {
  const currentStep = missionDetails.currentStep as string;
  const stepCompletion = missionDetails?.stepCompletion as NestedStoreObject;
  const isMissionMode = store.getState().appData.appState.isMissionMode;

  const swarmAgents = store.getState().swarmData.swarmAgents || [];
  const hasAgents = swarmAgents.length > 0;
  const isSwarmMode = store.getState().appData.appState.isSwarmMode;
  const shouldShowSwarmManagement = swarmAgents.length === 2;

  if (!hasAgents) {
    return null;
  }

  const swarmOrbitData = store.getState().swarmData.agentsData
    .orbit as NestedStoreObject;
  const hasOrbitData = Boolean(
    swarmOrbitData?.lat && swarmOrbitData?.lon && swarmOrbitData?.radius,
  );

  const swarmButtons = [
    {
      className: `sidebar-button sidebar-button-spacing mt-[7px] justify-center ${
        !hasAgents
          ? "sidebar-button-disabled opacity-50 cursor-not-allowed"
          : currentStep === "sentinelPilot"
            ? "sidebar-button-active"
            : "sidebar-button-inactive"
      }`,
      onClick: () => {
        if (!hasAgents) return;

        if (
          currentStep === "sentinelPilot" &&
          store.getState().appData.appState.isSentinelPilotOpen === true
        )
          store.dispatch(setAppState({ isSentinelPilotOpen: false }));

        updateMissionDetailsState(
          "currentStep",
          currentStep === "sentinelPilot" ? "" : "sentinelPilot",
        );
      },
      icon: "/icons/eagle-pilot-icon.png",
      iconClassName: "sidebar-icon w-[30px] h-[30px] max-w-[35px] max-h-[35px]",
      hoverLabel: "SENTINEL PILOT",
    },
    ...(hasOrbitData
      ? [
          {
            className: `sidebar-button sidebar-button-spacing mt-[6px] ${
              !hasAgents
                ? "sidebar-button-disabled opacity-50 cursor-not-allowed"
                : currentStep === "missionLayers"
                  ? "sidebar-button-active"
                  : "sidebar-button-inactive"
            }`,
            onClick: () => {
              if (!hasAgents) return;
              updateMissionDetailsState(
                "currentStep",
                currentStep === "missionLayers" ? "" : "missionLayers",
              );
            },
            icon: "/icons/mission-layers-icon.png",
            iconClassName: "sidebar-icon",
            hoverLabel: "MISSION LAYERS",
          },
        ]
      : []),
  ];
  const missionButtons = [
    {
      className: `sidebar-button ${currentStep === "missionData" ? "sidebar-button-active" : "sidebar-button-inactive"}`,
      onClick: () =>
        updateMissionDetailsState(
          "currentStep",
          currentStep === "missionData" ? "" : "missionData",
        ),
      icon: "/icons/mission-information-icon.png",
      iconClassName: "sidebar-icon",
      isStepCompleted:
        !isMissionMode ||
        missionDetails.missionStatus === "active" ||
        (stepCompletion?.missionData as boolean),
      isCompletionRequired: true,
      hoverLabel: "MISSION DATA",
    },
    {
      className: `sidebar-button sidebar-button-spacing ${currentStep === "missionObjectives" ? "sidebar-button-active" : "sidebar-button-inactive"}`,
      onClick: () =>
        updateMissionDetailsState(
          "currentStep",
          currentStep === "missionObjectives" ? "" : "missionObjectives",
        ),
      icon: "/icons/mission-objectives-icon.png",
      iconClassName: "sidebar-icon h-[20px] w-[20px] max-h-[20px] max-w-[20px]",
      isStepCompleted:
        !isMissionMode ||
        missionDetails.missionStatus === "active" ||
        (stepCompletion?.missionObjectives as boolean),
      statusDotColor:
        (missionDetails.missionStatus === "edit" &&
          (stepCompletion?.editDefineOrbit as boolean)) ||
        (stepCompletion?.editOrbit as boolean) ||
        (stepCompletion?.editGeofence as boolean)
          ? "bg-editDot"
          : "",
      isCompletionRequired: true,
      hoverLabel: "MISSION OBJECTIVES",
    },
  ];

  const buttons = [
    ...(isMissionMode ? missionButtons : []),
    ...(isSwarmMode ? swarmButtons : []),
    ...(shouldShowSwarmManagement
      ? [
          {
            className: `sidebar-button sidebar-button-spacing ${
              currentStep === "swarmManagement"
                ? "sidebar-button-active"
                : "sidebar-button-inactive"
            }`,
            onClick: () => {
              if (
                currentStep === "swarmManagement" &&
                store.getState().appData.appState.isSwarmManagementOpen === true
              )
                store.dispatch(setAppState({ isSwarmManagementOpen: false }));

              updateMissionDetailsState(
                "currentStep",
                currentStep === "swarmManagement" ? "" : "swarmManagement",
              );
            },
            icon: "/icons/swarm-status-icon.png",
            iconClassName: "sidebar-icon",
            hoverLabel: "SWARM MANAGEMENT",
          },
        ]
      : []),
  ];

  if (buttons.length === 0) {
    return null;
  }

  return (
    <>
      <ComponentFactory
        type="sidebar"
        props={{
          className: "sidebar-container",
          iconsSet: {
            box: { className: "sidebar-box" },
            buttons,
          },
        }}
      />
    </>
  );
};

export default MissionDataMenu;
