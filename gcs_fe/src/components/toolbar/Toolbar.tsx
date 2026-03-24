import React, { useEffect, useMemo, useCallback } from "react";
import {
  NestedStoreObject,
  setAppState,
  setSplitScreenEnabled,
  setVideoEnabled,
} from "../../store/appDataSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { ButtonProps } from "../../components-factory/buttons/Button";
import {
  initiateAndStartMission,
  clearAllMissionData,
  removeEditData,
  restartToPlanningMode,
} from "../../services/controller/helpers";
import store, { RootState } from "../../store";
import { swarmCommands } from "../../services/commands/swarmCommands";
import { useSelector } from "react-redux";
import {
  generatePushedMissionCommand,
  PushedMissionCommandProps,
} from "../../services/commands/commandFormatter";
import { alertsMenuIcon } from "../map/map-utils/svgCreator";
import classNames from "classnames";
import { setSideMenuExpanded } from "../../store/appDataSlice";
import AlertsMenu from "../alerts-menu/AlertsMenu";

const Toolbar: React.FC = () => {
  const sideMenuExpanded = useSelector(
    (state: RootState) => state.appData.appState.sideMenuExpanded,
  ) as boolean;
  const alerts = useSelector((state: RootState) => state.alerts.alerts);

  const modules = process.env.REACT_APP_EAGLEGCS_MODULES || "";
  const hasVideoFeeding = modules
    .split(",")
    .map((m) => m.trim())
    .includes("video_feeding");

  const useTimeTracking = useSelector(
    (state: RootState) => state.featureFlags.useTimeTracking,
  );

  const missionDetails = useSelector(
    (state: RootState) => state.appData.appState.missionDetails,
  ) as NestedStoreObject;

  const stepCompletion = useMemo(
    () => missionDetails?.stepCompletion as NestedStoreObject,
    [missionDetails?.stepCompletion],
  );

  const currentSwarm = useSelector(
    (state: RootState) => state.appData.appState.currentSwarm,
  );

  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );

  const missionStatus = useMemo(
    () => missionDetails?.missionStatus as string,
    [missionDetails?.missionStatus],
  );

  const isDemoMode = useSelector(
    (state: RootState) => state.appData.appState.isDemoMode,
  );

  const isMissionMode = useSelector(
    (state: RootState) => state.appData.appState.isMissionMode,
  );

  const isSwarmMode = useSelector(
    (state: RootState) => state.appData.appState.isSwarmMode,
  );

  const splitScreenEnabled = useSelector(
    (state: RootState) => state.appData.appState.splitScreenEnabled,
  );

  const pushedMissionsId = useSelector(
    (state: RootState) => state.appData.appState.pushedMissionsId,
  );

  const editOrbit = useSelector(
    (state: RootState) => state.appData.appState.editOrbit,
  );

  const editGeofence = useSelector(
    (state: RootState) => state.appData.appState.editGeofence,
  );

  const missionInitiated = useSelector(
    (state: RootState) => state.appData.appState.missionInitiated,
  );

  const videoTopics = useSelector(
    (state: RootState) => state.videoTopics.topics,
  );
  const videoTopicsError = useSelector(
    (state: RootState) => state.videoTopics.error,
  );
  const hasActiveVideoStreams = useMemo(
    () =>
      hasVideoFeeding &&
      videoTopics &&
      videoTopics.length > 0 &&
      !videoTopicsError,
    [hasVideoFeeding, videoTopics, videoTopicsError],
  );

  useEffect(() => {
    if (hasVideoFeeding) {
      if (!hasActiveVideoStreams && splitScreenEnabled) {
        store.dispatch(setSplitScreenEnabled(false));
        store.dispatch(setVideoEnabled(false));
      }
    }
  }, [hasActiveVideoStreams, splitScreenEnabled, hasVideoFeeding]);

  const handleEditPushedMission = useCallback(() => {
    if (currentSwarm && swarmAgents) {
      const commands = [];
      const currentPushedMissionsId = (pushedMissionsId as number) ?? 0;
      let updatedPushedMissionsId = currentPushedMissionsId;
      const gcsTypes = store.getState().gcsTypes;
      if (editOrbit && stepCompletion.editDefineOrbit) {
        commands.push({
          commandType: gcsTypes.CommandTypes.doOrbit,
          minimumWaypoint: 4,
          id: updatedPushedMissionsId++,
          payload: editOrbit,
          exceptionAgents: [],
        });
        store.dispatch(
          setAppState({ pushedMissionsId: updatedPushedMissionsId }),
        );
      }

      if (editGeofence && stepCompletion.editGeofence) {
        commands.push({
          commandType: gcsTypes.CommandTypes.createCircleGeofence,
          minimumWaypoint: 4,
          id: updatedPushedMissionsId++,
          payload: editGeofence,
          exceptionAgents: [],
        });
        store.dispatch(
          setAppState({ pushedMissionsId: updatedPushedMissionsId }),
        );
      }
      const pushedMissions = generatePushedMissionCommand(
        commands as PushedMissionCommandProps[],
      );
      const updatePushedMissionsCommand = swarmCommands.updatePushedMissions(
        currentSwarm as string,
        {
          pushedMission: pushedMissions,
        },
        swarmAgents,
      );

      store.dispatch(
        setAppState({
          missionDetails: {
            ...missionDetails,
            missionStatus: "active",
            currentStep: "",
          },
        }),
      );

      return updatePushedMissionsCommand;
    }
  }, [
    currentSwarm,
    swarmAgents,
    pushedMissionsId,
    editOrbit,
    stepCompletion,
    editGeofence,
    missionDetails,
  ]);

  const handleStopMission = useCallback((): void => {
    if (currentSwarm && swarmAgents) {
      const gcsTypes = store.getState().gcsTypes;

      store.dispatch(
        setAppState({
          missionDetails: { ...missionDetails, missionStatus: "stopped" },
        }),
      );
      const currentPushedMissionsId = (pushedMissionsId as number) ?? 0;
      let updatedPushedMissionsId = currentPushedMissionsId;
      swarmCommands.stopPushedMission(
        currentSwarm as string,
        {
          pushedMission: generatePushedMissionCommand([
            {
              commandType: gcsTypes.CommandTypes.stopPushedMission,
              minimumWaypoint: 1,
              id: updatedPushedMissionsId++,
              exceptionAgents: [],
            },
          ]),
        },
        swarmAgents,
      );
      store.dispatch(
        setAppState({ pushedMissionsId: updatedPushedMissionsId }),
      );
      restartToPlanningMode();
    }
  }, [currentSwarm, swarmAgents, missionDetails, pushedMissionsId]);

  const missionButtonsConfiguration = useMemo(
    () =>
      missionStatus === "active" ||
      missionStatus === "stopped" ||
      missionStatus === "edit" ||
      isDemoMode
        ? {
            box: {
              className: "toolbar-box",
            },
            buttons: [
              {
                className: "toolbar-button",
                onClick: () => {
                  removeEditData();
                  store.dispatch(
                    setAppState({
                      missionDetails: {
                        ...missionDetails,
                        missionStatus: "edit",
                        currentStep: "missionObjectives",
                      },
                    }),
                  );
                },
                icon: "/icons/edit-mission-icon.png",
                iconClassName: "w-[18px] h-[18px] max-w-[18px]",
                isExpandedMode: missionStatus === "edit",
                expandedModeProperties: {
                  isExpandedMode: missionStatus === "edit",
                  expandedElementClassName:
                    "bg-editModeBackground mt-[1px] w-[400px] h-[35px]  border-[1px] border-editModeBackgroundBorder rounded[15px]",
                  expandedModeTitle: "EDIT MODE ",
                  expandedModeButtonClassName:
                    "font-space inline-flex text-[16px]  gap-[7px] pr-[6px] pl-[6px] pb-[1px] font-extreabold leading-5 tracking-wider",
                  expandedModeButtonLabel: "update mission",
                  disabledExpandedButtonIcon:
                    "/icons/disabled-update-arrow.png",
                  enabledExpandedButtonIcon: "/icons/enabled-update-arrow.png",
                  expandedModeButtonOnClick: handleEditPushedMission,
                  expandedIconMode: "/icons/edit-mission-icon.png",
                  exitExpandedModeIcon: "/icons/green-x-icon.png",
                  isExpandedButtonReady:
                    (stepCompletion.editDefineOrbit as boolean) ||
                    (stepCompletion.editGeofence as boolean),
                  expandedIconModeClassName: "w-[18px] h-[18px] max-w-[18px]",
                  additionalClassNameAvailable:
                    "cursor-pointer text-buttonTextAvailable",
                  additionalClassNameUnavailable:
                    "cursor-not-allowed text-buttonTextUnavailable",
                  onCloseExpandedMode: () => {
                    removeEditData();
                    store.dispatch(
                      setAppState({
                        missionDetails: {
                          ...missionDetails,
                          missionStatus: "active",
                        },
                      }),
                    );
                  },
                },
              },
              {
                className: "toolbar-button",
                onClick: () => {},
                icon: "/icons/emergency-functions-icon.png",
                iconClassName: "w-[18px] h-[18px] max-w-[18px]",
              },
              {
                className: `toolbar-button ${(missionDetails?.missionStatus === "stopped" || missionDetails?.missionStatus === "inactive") && !isDemoMode && isMissionMode ? "opacity-50 disabled" : ""}`,
                onClick: () => handleStopMission(),
                icon: "/icons/end-mission-icon.png",
                iconClassName: "w-[18px] h-[18px] max-w-[18px] p-[3px]",
              },
            ],
          }
        : {
            box: {
              className: `toolbar-action-box  ${!missionInitiated || missionDetails.missionStatus === "stopped" ? "" : "disabled"}`,
            },
            buttons: [
              {
                className: "toolbar-action-button",
                onClick: () => {
                  if (
                    !missionInitiated ||
                    missionDetails.missionStatus === "stopped"
                  )
                    clearAllMissionData();
                },
                icon: "/icons/cancel-mission-icon.png",
                iconClassName: "w-[166px] h-[44px] max-w-[166px]",
              },
              {
                className: "toolbar-action-button mr-[5px]",
                onClick: () => {
                  if (
                    stepCompletion.missionObjectives &&
                    stepCompletion.missionData
                  )
                    initiateAndStartMission();
                },
                icon: `/icons/${stepCompletion.missionObjectives && stepCompletion.missionData && !missionInitiated && swarmAgents ? "start-mission-icon.png" : "disasbled-start-mission-icon.png"}`,
                iconClassName: "w-[166px] h-[44px] max-w-[166px]",
              },
            ],
          },
    [
      missionStatus,
      isDemoMode,
      missionInitiated,
      stepCompletion,
      swarmAgents,
      currentSwarm,
      missionDetails,
      pushedMissionsId,
      editOrbit,
      editGeofence,
    ],
  );

  const getServicesIconSet = (): ButtonProps<unknown>[] => {
    const servicesIcons: ButtonProps<unknown>[] = [];

    const alertsIconUrl = useMemo(() => {
      const alertsIconSvg = alertsMenuIcon("#FFFFFF");
      const alertsIconBlob = new Blob([alertsIconSvg], {
        type: "image/svg+xml",
      });
      return URL.createObjectURL(alertsIconBlob);
    }, []);

    const unreadAlertsCount = useMemo(
      () => alerts.filter((alert) => !alert.read).length,
      [alerts],
    );

    const showNotificationBadge = unreadAlertsCount > 0 && !sideMenuExpanded;

    servicesIcons.push({
      className: classNames(
        sideMenuExpanded
          ? "toolbar-icon-button-alerts-expanded"
          : "toolbar-icon-button-alerts",
        showNotificationBadge ? "has-unread-alerts" : "",
      ),
      onClick: () => {
        store.dispatch(setSideMenuExpanded(!sideMenuExpanded));
      },
      icon: alertsIconUrl,
      iconClassName: "w-[37px] h-[37px] max-w-[37px]",
      dataTutorial: "alerts-button",
    });

    return servicesIcons;
  };

  const centerContentConfig = useMemo(
    () => ({
      type: "multiNodeWrapper" as const,
      components: [
        {
          componentName: "TrackingTimer",
          componentProps: { isVisible: true },
          condition: Boolean(useTimeTracking),
        },
        {
          componentName: "EaglePilotToolbarCountdown",
          condition: Boolean(isSwarmMode),
        },
      ],
      wrapperClassName: "flex items-center gap-4",
    }),
    [useTimeTracking, isSwarmMode],
  );

  return (
    <>
      <ComponentFactory
        type="toolbar"
        props={{
          mainTitle: {
            text: (missionDetails?.missionName as string) ?? undefined,
            className: `toolbar-title ${splitScreenEnabled ? "text-[20px]" : ""}`,
          },
          subtitle: {
            text: (missionDetails?.missionType as string) ?? undefined,
            className: "toolbar-subtitle",
          },
          statusLabel: {
            text:
              !isMissionMode ||
              missionStatus === "active" ||
              missionStatus === "edit" ||
              isDemoMode
                ? "IN PROGRESS"
                : ("PLANNING" as string),
            className: `toolbar-status-label ${splitScreenEnabled ? "text-[16px]" : ""}`,
          },
          backButton: {
            className:
              "bg-buttonBg flex items-center text-textPrimary w-[44px] h-[44px] p-[13px] mr-[15px] rounded-[5px]",
            onClick: () => {},
            icon: "/icons/back-arrow.png",
          },
          centerContentConfig,
          iconSets: [
            {
              box: {
                className: "toolbar-icon-box-services",
              },
              buttons: getServicesIconSet(),
              showDividers: true,
              isExpanded: sideMenuExpanded,
            },
            ...(isMissionMode ? [missionButtonsConfiguration] : []),
          ],
        }}
      />
      {sideMenuExpanded && (
        <div className="absolute top-full right-0 w-[300px] h-[calc(100vh-var(--map-y-offset))] bg-sideMenuBackground border-l border-buttonOutline shadow-lg z-50">
          <AlertsMenu isVisible={true} />
        </div>
      )}
    </>
  );
};
export default Toolbar;
