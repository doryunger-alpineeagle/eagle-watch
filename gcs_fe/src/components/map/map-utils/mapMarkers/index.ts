export * from "./types";
export * from "./constants";

export { cursorManager } from "./managers/cursorManager";
export { overlayManager } from "./managers/overlayManager";
export { stateManager } from "./managers/stateManager";
export { eventManager } from "./managers/eventManager";

export { dragInteraction } from "./interactions/dragInteraction";
export { resizeInteraction } from "./interactions/resizeInteraction";
export { altitudeInteraction } from "./interactions/altitudeInteraction";
export { deleteInteraction } from "./interactions/deleteInteraction";

export { updateExtrusionLayerHeight } from "./layers/mapMarkersLayers";

export * from "../../../../utils/geometryUtils";
export {
  startMarkerDistanceService,
  stopMarkerDistanceService,
} from "./services/markerDistanceService";
export {
  setMapRef as setDistanceLineMapRef,
  addMarkerDistanceLine,
  removeMarkerDistanceLine,
  removeAllDistanceLines,
} from "./services/distanceLineService";

import { store } from "../../../../store";
import {
  updateMapMarkers,
  removeMapMarker,
  setLatestEditedMarker,
  updateMarkerScanning,
  MapMarker,
} from "../../../../store/mapMarkersSlice";
import { pulseManager } from "../../../../utils/pulseManager";
import { cursorManager } from "./managers/cursorManager";
import { overlayManager } from "./managers/overlayManager";
import { stateManager } from "./managers/stateManager";
import { eventManager } from "./managers/eventManager";
import { dragInteraction } from "./interactions/dragInteraction";
import { resizeInteraction } from "./interactions/resizeInteraction";
import { altitudeInteraction } from "./interactions/altitudeInteraction";
import { deleteInteraction } from "./interactions/deleteInteraction";
import {
  clearAllLookoutLayers,
  createMarkerIcon,
  createDeleteIcon,
  createMarkerSource,
  createMarkerLayer,
  createCircleSource,
  createCircleLayers,
  createDeleteSource,
  createDeleteLayer,
  reorderMarkerLayers,
  reorderAllMarkerLayers,
} from "./layers/mapMarkersLayers";
import { DEFAULT_MARKER_PROPERTIES } from "./constants";
import maplibregl from "maplibre-gl";
import {
  startMarkerDistanceService,
  stopMarkerDistanceService,
} from "./services/markerDistanceService";
import {
  setMapRef as setDistanceLineMapRef,
  addMarkerDistanceLine,
  removeMarkerDistanceLine,
  removeAllDistanceLines,
} from "./services/distanceLineService";
import { mapMarkersMessages } from "../../../../services/commands/mapMarkers";

export const setupMapReference = (mapRef: maplibregl.Map) => {
  cursorManager.setMapRef(mapRef);
  eventManager.setMapRef(mapRef);
  dragInteraction.setMapRef(mapRef);
  resizeInteraction.setMapRef(mapRef);
  altitudeInteraction.setMapRef(mapRef);
  deleteInteraction.setMapRef(mapRef);
  setDistanceLineMapRef(mapRef);
};

const checkAgentHasRadar = (agentId: string): boolean => {
  const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
  if (!radarPayload) return false;
  if (radarPayload === "*") return true;
  const allowedAgents = radarPayload.split(",").map((agent) => agent.trim());
  return allowedAgents.includes(agentId);
};

const getRadarPayloadDroneAltitude = (): number | null => {
  const swarmData = store.getState().swarmData;
  const activeNodes = swarmData.activeNodes || [];
  const agentsData = swarmData.agentsData || {};

  for (const agentId of activeNodes) {
    if (checkAgentHasRadar(agentId)) {
      const agentData = agentsData[agentId];
      if (
        agentData &&
        typeof agentData === "object" &&
        "global_position" in agentData
      ) {
        const globalPosition = agentData.global_position as {
          lat?: number;
          lon?: number;
          alt?: number;
          agl?: number;
        };

        if (globalPosition && typeof globalPosition.alt === "number") {
          return globalPosition.alt; // This is AMSL altitude
        }
      }
    }
  }

  return null;
};

const calculateMarkerAltitude = (amslAltitude: number): number => {
  const calculatedAltitude = amslAltitude - 300;
  if (calculatedAltitude < 350) {
    return 50;
  }

  return calculatedAltitude;
};

export const addLookoutMarker = async (
  position: [number, number],
  mapRef: maplibregl.Map | null,
  mapMarkers: MapMarker[],
): Promise<void> => {
  if (!mapRef) return;

  const currentMarkers = [...(mapMarkers || [])];

  if (currentMarkers.length > 0) {
    removeAllMarkers(mapRef);
  }

  const uniqueId = `lookout-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  let markerAltitude = DEFAULT_MARKER_PROPERTIES.altitude;
  const radarDroneAltitude = getRadarPayloadDroneAltitude();
  if (radarDroneAltitude !== null) {
    markerAltitude = calculateMarkerAltitude(radarDroneAltitude);
  }

  const newMarker: MapMarker = {
    id: uniqueId,
    position,
    label: 1,
    layerId: `lookout-layer-${uniqueId}`,
    radius: DEFAULT_MARKER_PROPERTIES.radius,
    altitude: markerAltitude,
    altitudeDisplay: markerAltitude * 10,
  };

  store.dispatch(updateMapMarkers([newMarker]));
  store.dispatch(setLatestEditedMarker(newMarker.id));

  startMarkerDistanceService();

  await addMarkerToMap(newMarker, mapRef);
};
export const addMarkerToMap = async (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const useMapMarkers = store.getState().featureFlags.useMapMarkers;
  if (!useMapMarkers) return;

  try {
    await createMarkerIcon(marker, mapRef);
    await createDeleteIcon(marker, mapRef);

    createMarkerSource(marker, mapRef);
    createCircleSource(marker, mapRef);
    createDeleteSource(marker, mapRef);

    createCircleLayers(marker, mapRef);
    addMarkerDistanceLine(marker);
    createMarkerLayer(marker, mapRef);
    createDeleteLayer(marker, mapRef);

    reorderMarkerLayers(marker.id, mapRef);

    eventManager.registerMarkerEvents(marker);

    const circleLayerId = `lookout-circle-layer-${marker.id}`;
    const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
    const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;
    const deleteLayerId = `delete-layer-${marker.layerId}`;

    eventManager.registerInnerTransparentEvents(
      marker,
      innerTransparentLayerId,
    );
    eventManager.registerOuterTransparentEvents(
      marker,
      outerTransparentLayerId,
    );
    eventManager.registerResizeEvents(marker, circleLayerId);
    eventManager.registerDeleteEvents(marker, deleteLayerId);
  } catch (error) {
    console.error("Error adding marker to map:", error);
  }
};

export const updateMarkerScanningState = async (
  markerId: string,
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  const scanningMarkerId = store.getState().mapMarkers.scanningMarker;

  if (!marker) return;

  try {
    await createMarkerIcon(marker, mapRef);

    const circleLayerId = `lookout-circle-layer-${marker.id}`;
    const circleOutlineLayerId = `${circleLayerId}-outline`;
    const circleBlackOutlineLayerId = `${circleLayerId}-black-outline`;

    if (mapRef.getLayer(circleOutlineLayerId)) {
      mapRef.removeLayer(circleOutlineLayerId);
    }
    if (mapRef.getLayer(circleBlackOutlineLayerId)) {
      mapRef.removeLayer(circleBlackOutlineLayerId);
    }

    createCircleLayers(marker, mapRef);

    const markerLayerId = `lookout-layer-${marker.id}`;
    const deleteLayerId = `delete-layer-${marker.layerId}`;

    if (mapRef.getLayer(markerLayerId)) {
      mapRef.removeLayer(markerLayerId);
    }
    if (mapRef.getLayer(deleteLayerId)) {
      mapRef.removeLayer(deleteLayerId);
    }

    createMarkerLayer(marker, mapRef);
    createDeleteLayer(marker, mapRef);

    if (scanningMarkerId === markerId) {
      pulseManager.createPulseEffect(markerId, mapRef);
    } else {
      pulseManager.destroyPulseEffect(markerId, mapRef);
    }

    eventManager.unregisterMarkerEvents(marker);
    eventManager.registerMarkerEvents(marker);

    const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
    const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;

    eventManager.registerInnerTransparentEvents(
      marker,
      innerTransparentLayerId,
    );
    eventManager.registerOuterTransparentEvents(
      marker,
      outerTransparentLayerId,
    );
    eventManager.registerDeleteEvents(marker, deleteLayerId);
    eventManager.registerResizeEvents(marker, circleLayerId);
    const currentCursor = cursorManager.getCurrentCursor();

    if (currentCursor === "not-allowed") {
      if (stateManager.hasYAxisDragState(marker.id)) {
        cursorManager.setAltitudeCursor();
      } else {
        cursorManager.setDragCursor();
      }
    }
  } catch (error) {
    console.error("Error updating marker scanning state:", error);
  }
};

export const updateAllMarkerPulseStates = async (
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const scanningMarkerId = store.getState().mapMarkers.scanningMarker;

  try {
    for (const marker of currentMarkers) {
      await createMarkerIcon(marker, mapRef);

      if (scanningMarkerId === marker.id) {
        pulseManager.createPulseEffect(marker.id, mapRef);
      } else {
        pulseManager.destroyPulseEffect(marker.id, mapRef);
      }
    }
  } catch (error) {
    console.error("Error updating marker colors:", error);
  }
};

export const removeMarker = (
  markerId: string,
  mapRef: maplibregl.Map | null,
) => {
  if (!mapRef) return;

  eventManager.unregisterMarkerEvents({ id: markerId } as MapMarker);
  removeMarkerDistanceLine(markerId);
  store.dispatch(removeMapMarker(markerId));
};

export const resetScanningModeForAllMarkers = () => {
  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;
  const currentMarkers = currentState.mapMarkers.markers;

  const processedMarkerIds = new Set<string>();

  if (scanningMarkerId) {
    if (scanningMarkerId.startsWith("detection-")) {
      const detectionId = scanningMarkerId.replace("detection-", "");
      const swarmDetections = currentState.swarmData.swarmDetections;
      const detection = swarmDetections?.[detectionId];
      if (detection) {
        const detectionMarker = {
          id: scanningMarkerId,
          position: [detection.longitude, detection.latitude] as [
            number,
            number,
          ],
          label: 1,
          layerId: `detection-layer-${detectionId}`,
          radius: 300,
          altitude: detection.altitude,
          scanning: false,
        };
        mapMarkersMessages.scanMarkerArea(detectionMarker, false);
        store.dispatch(
          updateMarkerScanning({
            markerId: scanningMarkerId,
            scanning: false,
          }),
        );
        processedMarkerIds.add(scanningMarkerId);
      }
    } else {
      const scanningMarker = currentMarkers.find(
        (m) => m.id === scanningMarkerId,
      );
      if (scanningMarker) {
        mapMarkersMessages.scanMarkerArea(scanningMarker, false);
        store.dispatch(
          updateMarkerScanning({
            markerId: scanningMarkerId,
            scanning: false,
          }),
        );
        processedMarkerIds.add(scanningMarkerId);
      }
    }
  }

  currentMarkers.forEach((marker) => {
    if (marker.scanning && !processedMarkerIds.has(marker.id)) {
      store.dispatch(
        updateMarkerScanning({
          markerId: marker.id,
          scanning: false,
        }),
      );
      mapMarkersMessages.scanMarkerArea(marker, false);
    }
  });
};

export const resetScanningModeForAllMarkersWithMap = (
  mapRef: maplibregl.Map | null,
) => {
  if (!mapRef) return;

  resetScanningModeForAllMarkers();

  const currentState = store.getState();
  const currentMarkers = currentState.mapMarkers.markers;

  currentMarkers.forEach((marker) => {
    if (!marker.scanning) {
      updateMarkerScanningState(marker.id, mapRef);
    }
  });
};

export const removeAllMarkers = (mapRef: maplibregl.Map | null) => {
  if (!mapRef) return;

  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;
  const currentMarkers = currentState.mapMarkers.markers;

  if (scanningMarkerId) {
    if (scanningMarkerId.startsWith("detection-")) {
      const detectionId = scanningMarkerId.replace("detection-", "");
      const swarmDetections = currentState.swarmData.swarmDetections;
      const detection = swarmDetections?.[detectionId];
      if (detection) {
        const detectionMarker = {
          id: scanningMarkerId,
          position: [detection.longitude, detection.latitude] as [
            number,
            number,
          ],
          label: 1,
          layerId: `detection-layer-${detectionId}`,
          radius: 300,
          altitude: detection.altitude,
          scanning: false,
        };
        mapMarkersMessages.scanMarkerArea(detectionMarker, false);
      }
    } else {
      const scanningMarker = currentMarkers.find(
        (m) => m.id === scanningMarkerId,
      );
      if (scanningMarker) {
        mapMarkersMessages.scanMarkerArea(scanningMarker, false);
      }
    }
  }

  dragInteraction.cancelAllDrags();
  resizeInteraction.cancelAllResizes();

  eventManager.unregisterAllEvents();

  stateManager.cleanupAllStates();

  overlayManager.hideAllOverlays();

  pulseManager.destroyAllPulseEffects(mapRef);

  clearAllLookoutLayers(mapRef);
  removeAllDistanceLines();

  store.dispatch(updateMapMarkers([]));
  stopMarkerDistanceService();
};

export const regenerateMarkerLayers = async (
  markers: MapMarker[],
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const stateSnapshot = stateManager.getStateSnapshot();

  const currentMarkers = store.getState().mapMarkers?.markers;
  if (currentMarkers && Array.isArray(currentMarkers)) {
    currentMarkers.forEach((marker) => {
      try {
        if (!marker || !marker.id) {
          console.warn("Invalid marker found in removeAllMarkers:", marker);
          return;
        }

        eventManager.unregisterMarkerEvents(marker);

        const circleLayerId = `lookout-circle-layer-${marker.id}`;
        const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
        const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;

        eventManager.unregisterInnerTransparentEvents(
          marker,
          innerTransparentLayerId,
        );
        eventManager.unregisterOuterTransparentEvents(
          marker,
          outerTransparentLayerId,
        );
      } catch (error) {
        console.error("Error removing marker events:", error, marker);
      }
    });
  }

  clearAllLookoutLayers(mapRef);

  if (!markers || markers.length === 0) {
    stopMarkerDistanceService();
    stateManager.restoreStateSnapshot(stateSnapshot);
    return;
  }

  const limitedMarkers = markers.slice(0, 1);
  const markersWithCorrectLabels = limitedMarkers.map((marker) => ({
    ...marker,
    label: 1,
    layerId: `lookout-layer-${marker.id}`,
  }));

  for (let i = 0; i < markersWithCorrectLabels.length; i++) {
    const marker = markersWithCorrectLabels[i];
    await addMarkerToMap(marker, mapRef);
  }

  store.dispatch(updateMapMarkers(markersWithCorrectLabels));
  startMarkerDistanceService();

  stateManager.restoreStateSnapshot(stateSnapshot);
};

export const restoreMarkersFromRedux = async (
  mapMarkers: MapMarker[],
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef || !mapMarkers || mapMarkers.length === 0) return;

  clearAllLookoutLayers(mapRef);

  const markersWithCorrectLabels = mapMarkers.map((marker, index) => ({
    ...marker,
    label: index + 1,
    layerId: `lookout-layer-${marker.id}`,
  }));

  for (let i = 0; i < markersWithCorrectLabels.length; i++) {
    const marker = markersWithCorrectLabels[i];
    await addMarkerToMap(marker, mapRef);
  }

  store.dispatch(updateMapMarkers(markersWithCorrectLabels));
  startMarkerDistanceService();
};

export const getResizeState = (markerId: string) => {
  return stateManager.getResizeState(markerId);
};

export const getYAxisDragState = (markerId: string) => {
  return stateManager.getYAxisDragState(markerId);
};

export const getOverlayState = () => {
  return overlayManager.getFullState();
};

export const isAnyInteractionActive = () => {
  return stateManager.isAnyInteractionActive();
};

export const cancelAllInteractions = () => {
  dragInteraction.cancelAllDrags();
  resizeInteraction.cancelAllResizes();
  altitudeInteraction.cancelAllAltitudeChanges();
  overlayManager.hideAllOverlays();
  cursorManager.resetCursor();
};

export { reorderAllMarkerLayers };
