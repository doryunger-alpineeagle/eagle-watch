import { store } from "../../../../../store";
import {
  updateMapMarkers,
  updateMarkerScanning,
} from "../../../../../store/mapMarkersSlice";
import { MapMarker } from "../../../../../store/mapMarkersSlice";
import { stateManager } from "../managers/stateManager";
import { eventManager } from "../managers/eventManager";
import { overlayManager } from "../managers/overlayManager";
import {
  clearAllLookoutLayers,
  removeMarkerLayer,
} from "../layers/mapMarkersLayers";
import {
  removeMarkerDistanceLine,
  removeAllDistanceLines,
} from "../services/distanceLineService";
import {
  addMarkerToMap,
  startMarkerDistanceService,
  stopMarkerDistanceService,
} from "../index";
import { mapMarkersMessages } from "../../../../../services/commands/mapMarkers";
import maplibregl from "maplibre-gl";

let mapRef: maplibregl.Map | null = null;

const handleDeleteClick = async (marker: MapMarker) => {
  if (!mapRef) {
    return;
  }

  const isResizeActive = stateManager.hasResizeState(marker.id);
  const isAltitudeActive = stateManager.hasYAxisDragState(marker.id);
  const dragState = stateManager.getDragState(marker.id);
  const isDragActive = dragState?.isDragging || false;

  if (isResizeActive || isAltitudeActive || isDragActive) {
    return;
  }

  const isMarkerVisible =
    mapRef.getLayer(marker.layerId) &&
    mapRef.getPaintProperty(marker.layerId, "icon-opacity") !== 0;

  if (!isMarkerVisible) {
    return;
  }

  const currentState = store.getState();
  const scanningMarkerId = currentState.mapMarkers.scanningMarker;
  const currentMarkers = currentState.mapMarkers.markers;
  const isScanningMarker = scanningMarkerId === marker.id;

  if (isScanningMarker) {
    mapMarkersMessages.scanMarkerArea(marker, false);
    store.dispatch(
      updateMarkerScanning({
        markerId: marker.id,
        scanning: false,
      }),
    );
  }

  const markerWithRemovedFlag: MapMarker = {
    ...marker,
    isRemoved: true,
  };

  const markersWithRemovedFlag = currentMarkers.map((m) =>
    m.id === marker.id ? markerWithRemovedFlag : m,
  );

  store.dispatch(updateMapMarkers(markersWithRemovedFlag));

  removeMarkerDistanceLine(marker.id);
  stateManager.deleteResizeState(marker.id);
  stateManager.deleteYAxisDragState(marker.id);
  stateManager.deleteDragState(marker.id);

  const remainingMarkers = currentMarkers.filter((m) => m.id !== marker.id);
  const markersWithUpdatedLabels = remainingMarkers.map((m, index) => ({
    ...m,
    label: index + 1,
    layerId: `lookout-layer-${m.id}`,
  }));

  const stateSnapshot = stateManager.getStateSnapshot();

  currentMarkers.forEach((m) => {
    eventManager.unregisterMarkerEvents(m);
    const circleLayerId = `lookout-circle-layer-${m.id}`;
    const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
    const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;
    eventManager.unregisterInnerTransparentEvents(m, innerTransparentLayerId);
    eventManager.unregisterOuterTransparentEvents(m, outerTransparentLayerId);
  });

  clearAllLookoutLayers(mapRef);
  removeAllDistanceLines();

  overlayManager.hideAllOverlays();

  store.dispatch(updateMapMarkers(markersWithUpdatedLabels));

  if (markersWithUpdatedLabels.length === 0) {
    stopMarkerDistanceService();
    stateManager.restoreStateSnapshot(stateSnapshot);
    return;
  }

  for (let i = 0; i < markersWithUpdatedLabels.length; i++) {
    const m = markersWithUpdatedLabels[i];
    await addMarkerToMap(m, mapRef);
  }

  startMarkerDistanceService();
  stateManager.restoreStateSnapshot(stateSnapshot);
};

export const deleteInteraction = {
  setMapRef: (ref: maplibregl.Map) => {
    mapRef = ref;
  },

  handleDeleteClick,

  deleteAllMarkers: () => {
    if (!mapRef) return;

    const currentState = store.getState();
    const scanningMarkerId = currentState.mapMarkers.scanningMarker;
    const currentMarkers = currentState.mapMarkers.markers;

    if (scanningMarkerId) {
      store.dispatch(
        updateMarkerScanning({
          markerId: scanningMarkerId,
          scanning: false,
        }),
      );
    }

    currentMarkers.forEach((marker) => {
      removeMarkerLayer(marker.id, mapRef);
    });

    stateManager.cleanupAllStates();

    eventManager.unregisterAllEvents();

    overlayManager.hideAllOverlays();

    store.dispatch(updateMapMarkers([]));
  },
};
