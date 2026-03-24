import React, { useEffect } from "react";
import Box from "../../components-factory/layout/Box";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import * as turf from "@turf/turf";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";
import {
  updateTargetAction,
  updateFollowTargetAction,
} from "../../services/controller/helpers";

interface AgentData {
  global_position: {
    lon: number;
    lat: number;
    alt: number;
  };
  state?: { [key: string]: unknown };
  errors?: string[];
  mission_loaded?: boolean;
}

export const ThreadsPopUp: React.FC = () => {
  const selectedDetectionKey = useSelector(
    (state: RootState) => state.appData.appState.selectedDetection,
  ) as string | null;

  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );
  const homePosition = useSelector(
    (state: RootState) => state.appData.appState.currentPosition,
  ) as {
    longitude: number;
    latitude: number;
    altitude: number;
  };
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  ) as unknown as Record<string, AgentData>;
  const scanningMarker = useSelector(
    (state: RootState) => state.mapMarkers.scanningMarker,
  );
  useEffect(() => {
    if (selectedDetectionKey && !swarmDetections[selectedDetectionKey]) {
      store.dispatch(setAppState({ selectedDetection: null }));
    }
  }, [selectedDetectionKey, swarmDetections]);

  if (!selectedDetectionKey || !swarmDetections[selectedDetectionKey]) {
    return null;
  }

  const detection = swarmDetections[selectedDetectionKey];
  if (!detection) {
    store.dispatch(setAppState({ selectedDetection: null }));
    return null;
  }

  const uavNames = Object.keys(agentsData);
  const detectionSource = detection.source || "sentinel";
  const detectedAgent =
    detectionSource === "sentinel"
      ? uavNames.find((name) => selectedDetectionKey.startsWith(name)) || ""
      : "external";

  const agentData = detectedAgent ? agentsData[detectedAgent] : null;

  const currentPosition =
    detectionSource === "sentinel"
      ? {
          longitude: agentData?.global_position?.lon,
          latitude: agentData?.global_position?.lat,
          altitude: agentData?.global_position?.alt,
        }
      : {
          longitude: homePosition.longitude,
          latitude: homePosition.latitude,
          altitude: homePosition.altitude,
        };

  const calculateDistance = (): string => {
    if (
      !detection.longitude ||
      !detection.latitude ||
      !currentPosition.longitude ||
      !currentPosition.latitude
    ) {
      return "N/A";
    }

    const fromLon = Number(currentPosition.longitude);
    const fromLat = Number(currentPosition.latitude);
    const toLon = Number(detection.longitude);
    const toLat = Number(detection.latitude);

    if (isNaN(fromLon) || isNaN(fromLat) || isNaN(toLon) || isNaN(toLat)) {
      return "N/A";
    }

    const from = turf.point([fromLon, fromLat]);
    const to = turf.point([toLon, toLat]);
    const groundDistance =
      turf.distance(from, to, { units: "kilometers" }) * 1000;
    const altDiff = Math.abs(
      Number(detection.altitude) - (currentPosition?.altitude || 0),
    );
    const totalDistance = Math.sqrt(
      Math.pow(groundDistance, 2) + Math.pow(altDiff, 2),
    );
    return `${Math.round(totalDistance)} m`;
  };

  const isConfirmed = detection.is_confirmed;
  const isApproaching = detection.is_approaching;
  const isFollow = detection.is_follow;
  const isActionPending = detection.action_enabled !== undefined;
  const isFollowPending = detection.follow_action_enabled !== undefined;

  const popupData = {
    "Detection ID": detection.track_id || "N/A",
    "Velocity (2D)": `${Math.round(Number(detection.horizontal_velocity) || 0)} m/s`,
    "Altitude (AMSL)": `${Math.round(Number(detection.altitude))} m`,
    Distance: calculateDistance(),
  };

  const popupButtonText =
    detectionSource === "sentinel"
      ? isConfirmed
        ? "STOP BROADCAST"
        : "BROADCAST DETECTION"
      : isApproaching
        ? "CLEAR APPROACH"
        : "APPROACH TARGET";

  const popupButton = {
    text: popupButtonText,
    className: `${
      isConfirmed
        ? "bg-hostileDetection text-textPrimary"
        : detectionSource === "sentinel"
          ? "bg-yellowStatusDot text-secondary"
          : isApproaching
            ? "bg-approachingTarget text-secondary"
            : "bg-externalDetection text-secondary"
    }`,
    popupId: detection.track_id,
    popupAction: (popupId: string) => {
      const shouldEnable =
        detectionSource === "sentinel" ? !isConfirmed : !isApproaching;

      updateTargetAction(detectedAgent, popupId, shouldEnable, detectionSource);
    },
    disabled: isActionPending,
    useSpinner: isActionPending,
    dataTutorial: "threats-broadcast-button",
  };

  const followButtonText = isFollow ? "CLEAR FOLLOW" : "FOLLOW TARGET";
  const hasNoScanningMarker = !scanningMarker;
  const isFollowDisabled = isFollowPending || hasNoScanningMarker;

  const followButton =
    detectionSource === "sentinel"
      ? {
          text: followButtonText,
          className: `${
            isFollow
              ? "bg-hostileDetection text-textPrimary"
              : hasNoScanningMarker
                ? "bg-gray-500 text-gray-300 opacity-50"
                : "bg-yellowStatusDot text-secondary"
          }`,
          popupId: detection.track_id,
          popupAction: (popupId: string) => {
            const shouldEnable = !isFollow;
            updateFollowTargetAction(
              detectedAgent,
              popupId,
              shouldEnable,
              detectionSource,
            );
          },
          disabled: isFollowDisabled,
          useSpinner: isFollowPending,
          dataTutorial: "threats-follow-button",
        }
      : undefined;

  const symbol =
    isConfirmed || isFollow
      ? "/icons/hostile-threats-icon.png"
      : detectionSource === "sentinel"
        ? "/icons/threats-unknown-icon.png"
        : isApproaching
          ? "/icons/approached-threats-icon.png"
          : "/icons/threats-external-icon.png";

  const handleClose = () => {
    store.dispatch(setAppState({ selectedDetection: null }));
  };

  return (
    <Box
      data-tutorial="threats-popup"
      className={
        "font-space bg-background flex flex-col start absolute z-10 p-[20px] top-[110px] left-[120px] tracking-widest"
      }
    >
      <div className="flex items-center justify-between mb-[22px]">
        <div className="relative left-[6px] text-[20px] font-roboto font-bold text-textPrimary">
          {"THREATS"}
        </div>
        <button
          onClick={handleClose}
          className="ml-2 flex items-center justify-center rounded-[5px] group"
          aria-label="Close"
        >
          <span className="font-roboto font-extrabold text-[40px] leading-none text-redCross transition-all duration-150 group-hover:text-[#FF5C5C] group-hover:scale-110">
            ×
          </span>
        </button>
      </div>
      <ComponentFactory
        type="popUp"
        props={{
          title: isConfirmed
            ? "HOSTILE UAV"
            : detectionSource === "sentinel"
              ? "UNKNOWN UAV"
              : isApproaching
                ? "APPROACH UAV"
                : "UNKNOWN UAV",
          additionalData:
            detectionSource !== "sentinel" ? "EXTERNAL DETECTION" : undefined,
          additionalDataClassName: `${
            isApproaching ? "text-approachingTarget" : "text-externalDetection"
          } w=[75px] ml-[15px] `,
          data: popupData,
          popupButtons: (() => {
            const buttons = [];
            if (detectionSource === "sentinel") {
              buttons.push(popupButton);
            }
            if (followButton) {
              buttons.push(followButton);
            }
            return buttons.length > 0 ? buttons : undefined;
          })(),
          symbol: symbol,
          className: `w-[320px] rounded-[8px] bg-popUpBackground border-[3px] p-[12px] gap-[8px] flex flex-col align-start tracking-widest ${
            isConfirmed
              ? "border-hostileDetection"
              : detectionSource === "sentinel"
                ? "border-yellowStatusDot"
                : isApproaching
                  ? "border-approachingTarget"
                  : "border-externalDetection"
          }`,
        }}
      />
    </Box>
  );
};

export default ThreadsPopUp;
