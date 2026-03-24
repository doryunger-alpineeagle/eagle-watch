import { store } from "../../../store";
import { SwarmDataResponseType, DetectionData } from "../../../types";
import { updateSwarmDetections } from "../../../store/swarmStoreSlice";
import { updateMapMarkers } from "../../../store/mapMarkersSlice";
import { setAppState } from "../../../store/appDataSlice";

const DETECTION_PATH_COORD_THRESHOLD = 0.00001;
const DETECTION_PATH_ALT_THRESHOLD = 0.1;

const mergeDetectionPath = (
  detection: DetectionData,
  existingDetection?: DetectionData,
) => {
  if (Array.isArray(detection.path)) {
    return detection.path;
  }

  const existingPathSource = existingDetection?.path;
  const existingPath = Array.isArray(existingPathSource)
    ? [...existingPathSource]
    : [];

  if (
    typeof detection.latitude !== "number" ||
    typeof detection.longitude !== "number" ||
    typeof detection.altitude !== "number"
  ) {
    return existingPath;
  }

  const nextPoint = {
    latitude: detection.latitude,
    longitude: detection.longitude,
    altitude: detection.altitude,
  };

  const lastPoint =
    existingPath.length > 0 ? existingPath[existingPath.length - 1] : undefined;

  if (
    !lastPoint ||
    Math.abs(lastPoint.latitude - nextPoint.latitude) >
      DETECTION_PATH_COORD_THRESHOLD ||
    Math.abs(lastPoint.longitude - nextPoint.longitude) >
      DETECTION_PATH_COORD_THRESHOLD ||
    Math.abs(lastPoint.altitude - nextPoint.altitude) >
      DETECTION_PATH_ALT_THRESHOLD
  ) {
    existingPath.push(nextPoint);
  }

  return existingPath;
};

const handleApproachingTargetMarkerUpdate = (
  detection: DetectionData,
  detectionKey: string,
) => {
  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;

  if (!scanningMarkerId) {
    return;
  }

  const currentMarkers = currentState.mapMarkers.markers;
  const scanningMarker = currentMarkers.find(
    (marker) => marker.id === scanningMarkerId,
  );

  if (!scanningMarker) {
    return;
  }

  if (
    detection.longitude &&
    detection.latitude &&
    detection.altitude !== undefined
  ) {
    const newPosition: [number, number] = [
      detection.longitude,
      detection.latitude,
    ];
    const newAltitude = detection.altitude;

    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === scanningMarkerId
        ? {
            ...marker,
            position: newPosition,
            altitude: newAltitude,
            altitudeDisplay: newAltitude,
            isFollowing: true,
            followedDetectionKey: detectionKey,
          }
        : marker,
    );

    store.dispatch(updateMapMarkers(updatedMarkers));
  }
};

const handleFollowTargetMarkerUpdate = (
  detection: DetectionData,
  detectionKey: string,
) => {
  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;

  if (!scanningMarkerId) {
    return;
  }

  const currentMarkers = currentState.mapMarkers.markers;
  const scanningMarker = currentMarkers.find(
    (marker) => marker.id === scanningMarkerId,
  );

  if (!scanningMarker) {
    return;
  }

  if (
    detection.longitude &&
    detection.latitude &&
    detection.altitude !== undefined
  ) {
    const newPosition: [number, number] = [
      detection.longitude,
      detection.latitude,
    ];
    const newAltitude = detection.altitude;

    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === scanningMarkerId
        ? {
            ...marker,
            position: newPosition,
            altitude: newAltitude,
            altitudeDisplay: newAltitude,
            isFollowing: true,
            followedDetectionKey: detectionKey,
          }
        : marker,
    );

    store.dispatch(updateMapMarkers(updatedMarkers));
  }
};

const processFlatDetections = (
  flatDetections: Record<string, DetectionData>,
  agentId: string,
  agentConfirmedTargets: string[],
  allApproachingTargets: string[],
  allFollowingTargets: string[],
  existingDetections: Record<string, DetectionData>,
  updatedDetections: Record<string, DetectionData>,
) => {
  Object.entries(flatDetections).forEach(([detectionId, detection]) => {
    const detectionKey = `${agentId}_${detectionId}`;

    const state = store.getState();
    if (state.swarmData.detectionBlacklist.includes(detectionKey)) {
      return;
    }

    const existingDetection = existingDetections[detectionKey];
    const isConfirmed = agentConfirmedTargets.includes(detectionId);
    const isApproaching = allApproachingTargets.includes(detectionId);
    const isFollow = allFollowingTargets.includes(detectionId);

    const existingFollowActionEnabled =
      existingDetection?.follow_action_enabled;
    const followActionEnabled =
      existingFollowActionEnabled !== undefined
        ? isFollow === existingFollowActionEnabled
          ? undefined
          : existingFollowActionEnabled
        : detection.follow_action_enabled;

    const existingActionEnabled = existingDetection?.action_enabled;
    const detectionSource = existingDetection?.source || detection.source;
    const backendConfirmedState =
      detectionSource === "sentinel" ? isConfirmed : isApproaching;
    const actionEnabled =
      existingActionEnabled !== undefined &&
      existingActionEnabled === backendConfirmedState
        ? undefined
        : (existingActionEnabled ?? detection.action_enabled);

    updatedDetections[detectionKey] = {
      ...detection,
      track_id: detectionId,
      path: mergeDetectionPath(detection, existingDetection),
      is_confirmed: isConfirmed,
      is_approaching: isApproaching,
      is_follow: isFollow,
      action_enabled: actionEnabled,
      follow_action_enabled: followActionEnabled,
      first_detected:
        existingDetection?.first_detected ??
        detection.first_detected ??
        Date.now(),
    };

    if (isApproaching) {
      handleApproachingTargetMarkerUpdate(detection, detectionKey);
    }
    if (isFollow) {
      handleFollowTargetMarkerUpdate(detection, detectionKey);
    }
  });
};

const processNestedDetections = (
  nestedDetections: Record<string, Record<string, DetectionData>>,
  confirmedTargetsByAgent: Record<string, string[]>,
  allApproachingTargets: string[],
  allFollowingTargets: string[],
  existingDetections: Record<string, DetectionData>,
  updatedDetections: Record<string, DetectionData>,
) => {
  Object.entries(nestedDetections).forEach(
    ([nestedAgentId, agentDetections]) => {
      const nestedAgentConfirmedTargets =
        confirmedTargetsByAgent[nestedAgentId] || [];

      if (!agentDetections || typeof agentDetections !== "object") {
        return;
      }

      if (Array.isArray(agentDetections)) {
        return;
      }

      const agentDetectionsRecord = agentDetections as Record<
        string,
        DetectionData
      >;

      Object.entries(agentDetectionsRecord).forEach(
        ([detectionId, detection]) => {
          const detectionKey = `${nestedAgentId}_${detectionId}`;

          const state = store.getState();
          if (state.swarmData.detectionBlacklist.includes(detectionKey)) {
            return;
          }

          const existingDetection = existingDetections[detectionKey];
          const isConfirmed = nestedAgentConfirmedTargets.includes(detectionId);
          const isApproaching = allApproachingTargets.includes(detectionId);
          const isFollow = allFollowingTargets.includes(detectionId);

          const existingFollowActionEnabled =
            existingDetection?.follow_action_enabled;
          const followActionEnabled =
            existingFollowActionEnabled !== undefined
              ? isFollow === existingFollowActionEnabled
                ? undefined
                : existingFollowActionEnabled
              : detection.follow_action_enabled;

          const nestedExistingActionEnabled = existingDetection?.action_enabled;
          const nestedSource = existingDetection?.source || detection.source;
          const nestedBackendConfirmedState =
            nestedSource === "sentinel" ? isConfirmed : isApproaching;
          const nestedActionEnabled =
            nestedExistingActionEnabled !== undefined &&
            nestedExistingActionEnabled === nestedBackendConfirmedState
              ? undefined
              : (nestedExistingActionEnabled ?? detection.action_enabled);

          updatedDetections[detectionKey] = {
            ...detection,
            track_id: detectionId,
            path: mergeDetectionPath(detection, existingDetection),
            is_confirmed: isConfirmed,
            is_approaching: isApproaching,
            is_follow: isFollow,
            action_enabled: nestedActionEnabled,
            follow_action_enabled: followActionEnabled,
            first_detected:
              existingDetection?.first_detected ??
              detection.first_detected ??
              Date.now(),
          };

          if (isApproaching) {
            handleApproachingTargetMarkerUpdate(detection, detectionKey);
          }
          if (isFollow) {
            handleFollowTargetMarkerUpdate(detection, detectionKey);
          }
        },
      );
    },
  );
};

const updateExistingDetections = (
  existingDetections: Record<string, DetectionData>,
  confirmedTargetsByAgent: Record<string, string[]>,
  allApproachingTargets: string[],
  allFollowingTargets: string[],
  updatedDetections: Record<string, DetectionData>,
) => {
  Object.keys(existingDetections).forEach((detectionKey) => {
    const existingDetection = existingDetections[detectionKey];
    if (!existingDetection) {
      return;
    }

    const trackId = existingDetection.track_id;
    const detectionKeyParts = detectionKey.split("_");
    const agentId = detectionKeyParts[0];
    const agentConfirmedTargets = confirmedTargetsByAgent[agentId] || [];

    const isConfirmed = agentConfirmedTargets.includes(trackId);
    const isApproaching = allApproachingTargets.includes(trackId);
    const isFollow = allFollowingTargets.includes(trackId);

    const existingFollowActionEnabled = existingDetection.follow_action_enabled;
    const shouldClearFollowPending =
      existingFollowActionEnabled !== undefined &&
      isFollow === existingFollowActionEnabled;

    const existingActionEnabled = existingDetection.action_enabled;
    const detectionSource = existingDetection.source;
    const backendConfirmedState =
      detectionSource === "sentinel" ? isConfirmed : isApproaching;
    const shouldClearActionPending =
      existingActionEnabled !== undefined &&
      existingActionEnabled === backendConfirmedState;

    if (!updatedDetections[detectionKey]) {
      const shouldUpdate =
        existingDetection.is_confirmed !== isConfirmed ||
        existingDetection.is_approaching !== isApproaching ||
        existingDetection.is_follow !== isFollow ||
        shouldClearFollowPending ||
        shouldClearActionPending;

      if (shouldUpdate) {
        updatedDetections[detectionKey] = {
          ...existingDetection,
          is_confirmed: isConfirmed,
          is_approaching: isApproaching,
          is_follow: isFollow,
          follow_action_enabled: shouldClearFollowPending
            ? undefined
            : existingFollowActionEnabled,
          action_enabled: shouldClearActionPending
            ? undefined
            : existingActionEnabled,
        };

        if (isApproaching) {
          handleApproachingTargetMarkerUpdate(existingDetection, detectionKey);
        }
        if (isFollow) {
          handleFollowTargetMarkerUpdate(existingDetection, detectionKey);
        }
      }
    } else {
      const updatedDetection = updatedDetections[detectionKey];
      const updatedFollowActionEnabled = updatedDetection.follow_action_enabled;
      const shouldClearUpdatedFollowPending =
        updatedFollowActionEnabled !== undefined &&
        isFollow === updatedFollowActionEnabled;
      const updatedActionEnabled = updatedDetection.action_enabled;
      const updatedSource = updatedDetection.source;
      const updatedBackendConfirmedState =
        updatedSource === "sentinel" ? isConfirmed : isApproaching;
      const shouldClearUpdatedActionPending =
        updatedActionEnabled !== undefined &&
        updatedActionEnabled === updatedBackendConfirmedState;
      const needsUpdate =
        updatedDetection.is_confirmed !== isConfirmed ||
        updatedDetection.is_approaching !== isApproaching ||
        updatedDetection.is_follow !== isFollow ||
        shouldClearUpdatedFollowPending ||
        shouldClearUpdatedActionPending;

      if (needsUpdate) {
        updatedDetections[detectionKey] = {
          ...updatedDetection,
          is_confirmed: isConfirmed,
          is_approaching: isApproaching,
          is_follow: isFollow,
          follow_action_enabled: shouldClearUpdatedFollowPending
            ? undefined
            : updatedFollowActionEnabled,
          action_enabled: shouldClearUpdatedActionPending
            ? undefined
            : updatedActionEnabled,
        };

        if (isApproaching && !updatedDetection.is_approaching) {
          handleApproachingTargetMarkerUpdate(updatedDetection, detectionKey);
        }
        if (isFollow && !updatedDetection.is_follow) {
          handleFollowTargetMarkerUpdate(updatedDetection, detectionKey);
        }
      }
    }
  });
};

const deduplicateTargets = (
  updatedDetections: Record<string, DetectionData>,
  allApproachingTargets: string[],
  allFollowingTargets: string[],
) => {
  const approachingDetections = Object.values(updatedDetections).filter(
    (d) => d.is_approaching,
  );
  if (approachingDetections.length > 1) {
    const validApproachingTrackId = allApproachingTargets[0];
    Object.keys(updatedDetections).forEach((detectionKey) => {
      const detection = updatedDetections[detectionKey];
      if (
        detection.is_approaching &&
        detection.track_id !== validApproachingTrackId
      ) {
        updatedDetections[detectionKey] = {
          ...detection,
          is_approaching: false,
        };
      }
    });
  }

  const followingDetections = Object.values(updatedDetections).filter(
    (d) => d.is_follow,
  );
  if (followingDetections.length > 1) {
    const validFollowingTrackId = allFollowingTargets[0];
    Object.keys(updatedDetections).forEach((detectionKey) => {
      const detection = updatedDetections[detectionKey];
      if (detection.is_follow && detection.track_id !== validFollowingTrackId) {
        updatedDetections[detectionKey] = {
          ...detection,
          is_follow: false,
        };
      }
    });
  }
};

const findNewestNewDetectionKey = (
  updatedDetections: Record<string, DetectionData>,
  existingDetections: Record<string, DetectionData>,
): string | null => {
  const newDetectionKeys = Object.keys(updatedDetections).filter(
    (key) => !existingDetections[key],
  );

  if (newDetectionKeys.length === 0) {
    return null;
  }

  let newestKey: string | null = null;
  let newestTimestamp = 0;

  newDetectionKeys.forEach((key) => {
    const detection = updatedDetections[key];
    const timestamp =
      detection.first_detected ?? detection.creation_timestamp ?? 0;
    if (timestamp > newestTimestamp) {
      newestTimestamp = timestamp;
      newestKey = key;
    }
  });

  return newestKey ?? newDetectionKeys[0];
};

const handlePopupState = (
  updatedDetections: Record<string, DetectionData>,
  existingDetections: Record<string, DetectionData>,
) => {
  const currentState = store.getState();
  const appState = currentState.appData.appState;
  const currentSelectedDetection = appState.selectedDetection;

  if (
    currentSelectedDetection &&
    typeof currentSelectedDetection === "string" &&
    !updatedDetections[currentSelectedDetection]
  ) {
    store.dispatch(
      setAppState({
        selectedDetection: null,
        isOpenPopUp: false,
      }),
    );
    return;
  }

  const hasNewDetections = Object.keys(updatedDetections).some(
    (key) => !existingDetections[key],
  );

  if (!hasNewDetections) {
    return;
  }

  const newestNewDetectionKey = findNewestNewDetectionKey(
    updatedDetections,
    existingDetections,
  );

  if (newestNewDetectionKey) {
    store.dispatch(
      setAppState({
        selectedDetection: newestNewDetectionKey,
        isOpenPopUp: true,
      }),
    );
  }
};

const handleScanningMarkerCleanup = (
  updatedDetections: Record<string, DetectionData>,
) => {
  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;

  if (scanningMarkerId) {
    const currentMarkers = currentState.mapMarkers.markers;
    const scanningMarker = currentMarkers.find(
      (marker) => marker.id === scanningMarkerId,
    );

    if (
      scanningMarker &&
      scanningMarker.isFollowing &&
      scanningMarker.followedDetectionKey
    ) {
      const detectionKey = scanningMarker.followedDetectionKey;
      const detection = updatedDetections[detectionKey];

      if (!detection || !detection.is_follow) {
        const updatedMarkers = currentMarkers.map((marker) => {
          if (marker.id === scanningMarkerId) {
            let altitude = marker.altitude;
            const altitudeDisplay = marker.altitudeDisplay;

            if (
              marker.isFollowing &&
              altitudeDisplay !== undefined &&
              altitude !== undefined &&
              Math.abs(altitudeDisplay - altitude) < 0.01
            ) {
              altitude = altitudeDisplay / 10;
            }

            return {
              ...marker,
              altitude,
              altitudeDisplay:
                altitude !== undefined ? altitude * 10 : altitudeDisplay,
              isFollowing: false,
              followedDetectionKey: undefined,
            };
          }
          return marker;
        });
        store.dispatch(updateMapMarkers(updatedMarkers));
      }
    }
  }
};

export const processAgentDetections = (agentsData: SwarmDataResponseType) => {
  const lastUpdateSource = store.getState().swarmData.lastUpdateSource;
  if (lastUpdateSource !== "highRate") {
    return;
  }

  const existingDetections = store.getState().swarmData.swarmDetections || {};
  const updatedDetections: Record<string, DetectionData> = {};

  const allApproachingTargets: string[] = [];
  const allFollowingTargets: string[] = [];
  const confirmedTargetsByAgent: Record<string, string[]> = {};

  Object.entries(agentsData).forEach(([agentId, agentData]) => {
    let confirmedTargets: string[] = [];
    let approachingTargets: string[] = [];
    let followingTargets: string[] = [];

    if (
      agentData &&
      typeof agentData === "object" &&
      "confirmed_targets" in agentData
    ) {
      const confirmedTargetsData = agentData.confirmed_targets;
      if (confirmedTargetsData && Array.isArray(confirmedTargetsData)) {
        confirmedTargets = confirmedTargetsData;
        confirmedTargetsByAgent[agentId] = confirmedTargets;
      }
    }

    if (
      agentData &&
      typeof agentData === "object" &&
      "approaching_targets" in agentData
    ) {
      const approachingTargetsData = agentData.approaching_targets;
      if (approachingTargetsData && Array.isArray(approachingTargetsData)) {
        approachingTargets = approachingTargetsData;
        allApproachingTargets.push(...approachingTargets);
      }
    }
    if (
      agentData &&
      typeof agentData === "object" &&
      "following_targets" in agentData
    ) {
      const followingTargetsData = agentData.following_targets;
      if (followingTargetsData && Array.isArray(followingTargetsData)) {
        followingTargets = followingTargetsData;
        allFollowingTargets.push(...followingTargets);
      }
    }

    if (
      agentData &&
      typeof agentData === "object" &&
      "detections" in agentData
    ) {
      const detections = agentData.detections as unknown;

      if (
        !detections ||
        typeof detections !== "object" ||
        Array.isArray(detections)
      ) {
        return;
      }

      const detectionsObj = detections as Record<string, unknown>;
      const firstKey = Object.keys(detectionsObj)[0];
      const firstValue = firstKey ? detectionsObj[firstKey] : null;

      const isFlatStructure =
        firstValue &&
        typeof firstValue === "object" &&
        !Array.isArray(firstValue) &&
        ("latitude" in firstValue ||
          "longitude" in firstValue ||
          "track_id" in firstValue);

      if (isFlatStructure) {
        const flatDetections = detections as Record<string, DetectionData>;
        const agentConfirmedTargets = confirmedTargetsByAgent[agentId] || [];

        processFlatDetections(
          flatDetections,
          agentId,
          agentConfirmedTargets,
          allApproachingTargets,
          allFollowingTargets,
          existingDetections,
          updatedDetections,
        );
      } else {
        const nestedDetections = detections as Record<
          string,
          Record<string, DetectionData>
        >;

        processNestedDetections(
          nestedDetections,
          confirmedTargetsByAgent,
          allApproachingTargets,
          allFollowingTargets,
          existingDetections,
          updatedDetections,
        );
      }
    }
  });

  updateExistingDetections(
    existingDetections,
    confirmedTargetsByAgent,
    allApproachingTargets,
    allFollowingTargets,
    updatedDetections,
  );

  deduplicateTargets(
    updatedDetections,
    allApproachingTargets,
    allFollowingTargets,
  );

  store.dispatch(updateSwarmDetections(updatedDetections));

  handlePopupState(updatedDetections, existingDetections);
  handleScanningMarkerCleanup(updatedDetections);
};
