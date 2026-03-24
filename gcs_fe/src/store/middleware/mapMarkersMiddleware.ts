import {
  Middleware,
  MiddlewareAPI,
  Dispatch,
  UnknownAction,
} from "@reduxjs/toolkit";
import {
  updateMapMarkers,
  addMapMarker,
  removeMapMarker,
  MapMarker,
} from "../mapMarkersSlice";
import { updateSwarmDetections } from "../swarmStoreSlice";
import { dataUtilityMessages } from "../../services/commands/updateData";
import { mapMarkersMessages } from "../../services/commands/mapMarkers";
import { detectionMessages } from "../../services/commands/detectionMessages";
import { DetectionData } from "../../types";

export const mapMarkersMiddleware: Middleware =
  (store) => (next) => (action) => {
    const previousState = store.getState();
    const previousMarkers = previousState.mapMarkers.markers;
    const previousScanningMarker = previousState.mapMarkers.scanningMarker;

    const result = next(action);
    const actionType = (action as { type: string }).type;

    if (actionType === "persist/REHYDRATE") {
      return result;
    }

    const currentState = store.getState();
    const currentScanningMarker = currentState.mapMarkers.scanningMarker;

    if (previousScanningMarker && !currentScanningMarker) {
      clearFollowedDetections(store);
    }

    if (
      actionType === updateMapMarkers.type ||
      actionType === addMapMarker.type ||
      actionType === removeMapMarker.type
    ) {
      const mapMarkers = currentState.mapMarkers.markers;

      if (mapMarkers && previousMarkers) {
        for (const currentMarker of mapMarkers) {
          if (currentMarker.isRemoved) continue;

          const previousMarker = previousMarkers.find(
            (m: MapMarker) => m.id === currentMarker.id,
          );

          if (previousMarker && previousMarker.orbiting) {
            const positionChanged =
              previousMarker.position[0] !== currentMarker.position[0] ||
              previousMarker.position[1] !== currentMarker.position[1];

            if (positionChanged) {
              mapMarkersMessages.orbitMarkerArea(currentMarker, false);
            }
          }
        }

        const markersWithoutRemoved = mapMarkers.filter(
          (m: MapMarker) => !m.isRemoved,
        );
        const agentId = "BE";
        dataUtilityMessages.updateMarkersData(agentId, markersWithoutRemoved);
      }
    }

    return result;
  };

function clearFollowedDetections(
  store: MiddlewareAPI<Dispatch<UnknownAction>>,
) {
  const state = store.getState();
  const swarmDetections = state.swarmData.swarmDetections;
  if (!swarmDetections) return;

  const agentsData = state.swarmData.agentsData || {};
  const uavNames = Object.keys(agentsData);
  const updatedDetections = { ...swarmDetections };
  let hasChanges = false;

  for (const detectionKey of Object.keys(swarmDetections)) {
    const detection = swarmDetections[detectionKey] as DetectionData;
    if (detection.is_follow && detection.source === "sentinel") {
      const agentId =
        uavNames.find((name) => detectionKey.startsWith(name)) || "";
      if (agentId && detection.track_id) {
        detectionMessages.updateTargetAction(
          agentId,
          detection.track_id,
          false,
          "sentinel",
          "follow",
        );
      }
      updatedDetections[detectionKey] = {
        ...detection,
        is_follow: false,
        follow_action_enabled: false,
      };
      hasChanges = true;
    }
  }

  if (hasChanges) {
    store.dispatch(updateSwarmDetections(updatedDetections));
  }
}
