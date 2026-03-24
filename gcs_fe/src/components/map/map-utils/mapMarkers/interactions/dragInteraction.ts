import { store } from "../../../../../store";
import {
  updateMapMarkers,
  setLatestEditedMarker,
} from "../../../../../store/mapMarkersSlice";
import { pulseManager } from "../../../../../utils/pulseManager";
import { updateMarkerDistanceLine } from "../services/distanceLineService";
import { DragState, DocumentEventHandlers } from "../types";
import { stateManager } from "../managers/stateManager";
import { cursorManager } from "../managers/cursorManager";
import { eventManager } from "../managers/eventManager";
import { overlayManager } from "../managers/overlayManager";

import maplibregl from "maplibre-gl";
import {
  convertScreenToMapCoordinates,
  createCirclePolygon,
} from "../../../../../utils/geometryUtils";
import { removeExtrusionLayer } from "../layers/mapMarkersLayers";

let mapRef: maplibregl.Map | null = null;

let pendingMarkerUpdate: {
  markerId: string;
  position: [number, number];
} | null = null;
let animationFrameId: number | null = null;

const hideAllContextMenus = () => {
  const hideEvent = new CustomEvent("hideAllContextMenus");
  window.dispatchEvent(hideEvent);
};

const hideMarkerLayers = (markerId: string) => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  if (!marker) return;

  const deleteLayerId = `delete-layer-${marker.layerId}`;
  const circleOutlineLayerId = `lookout-circle-layer-${markerId}-outline`;
  const circleBlackOutlineLayerId = `lookout-circle-layer-${markerId}-black-outline`;
  const distanceLineLayerId = `distance-line-layer-${markerId}`;
  const distanceLabelLayerId = `distance-label-layer-${markerId}`;

  if (mapRef.getLayer(deleteLayerId)) {
    mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 0);
  }
  if (mapRef.getLayer(circleOutlineLayerId)) {
    mapRef.setPaintProperty(circleOutlineLayerId, "line-opacity", 0);
  }
  if (mapRef.getLayer(circleBlackOutlineLayerId)) {
    mapRef.setPaintProperty(circleBlackOutlineLayerId, "line-opacity", 0);
  }
  if (mapRef.getLayer(distanceLineLayerId)) {
    mapRef.setPaintProperty(distanceLineLayerId, "line-opacity", 0);
  }
  if (mapRef.getLayer(distanceLabelLayerId)) {
    mapRef.setPaintProperty(distanceLabelLayerId, "text-opacity", 0);
  }
};

const showMarkerLayers = (markerId: string) => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  if (!marker) return;

  const deleteLayerId = `delete-layer-${marker.layerId}`;
  const circleOutlineLayerId = `lookout-circle-layer-${markerId}-outline`;
  const circleBlackOutlineLayerId = `lookout-circle-layer-${markerId}-black-outline`;
  const distanceLineLayerId = `distance-line-layer-${markerId}`;
  const distanceLabelLayerId = `distance-label-layer-${markerId}`;

  if (mapRef.getLayer(deleteLayerId)) {
    mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 1);
  }
  if (mapRef.getLayer(circleOutlineLayerId)) {
    mapRef.setPaintProperty(circleOutlineLayerId, "line-opacity", 1);
  }
  if (mapRef.getLayer(circleBlackOutlineLayerId)) {
    mapRef.setPaintProperty(circleBlackOutlineLayerId, "line-opacity", 1);
  }
  if (mapRef.getLayer(distanceLineLayerId)) {
    mapRef.setPaintProperty(distanceLineLayerId, "line-opacity", 1);
  }
  if (mapRef.getLayer(distanceLabelLayerId)) {
    mapRef.setPaintProperty(distanceLabelLayerId, "text-opacity", 1);
  }
};

const createDocumentEventHandlers = (
  markerId: string,
): DocumentEventHandlers => {
  return {
    mousemove: (e: MouseEvent) => handleDragMove(markerId, e),
    mouseup: (e: MouseEvent) => handleDragEnd(markerId, e),
  };
};

const addGlobalDragCleanupHandlers = (markerId: string) => {
  const handleWindowBlur = () => {
    const dragState = stateManager.getDragState(markerId);
    if (dragState?.isDragging) {
      endDrag(markerId);
    }
  };

  const handleMouseLeave = () => {
    const dragState = stateManager.getDragState(markerId);
    if (dragState?.isDragging) {
      endDrag(markerId);
    }
  };

  window.addEventListener("blur", handleWindowBlur);
  document.addEventListener("mouseleave", handleMouseLeave);

  stateManager.setGlobalDragCleanupHandlers(markerId, {
    windowBlur: handleWindowBlur,
    mouseLeave: handleMouseLeave,
  });
};

const removeGlobalDragCleanupHandlers = (markerId: string) => {
  const handlers = stateManager.getGlobalDragCleanupHandlers(markerId);
  if (handlers) {
    window.removeEventListener("blur", handlers.windowBlur);
    document.removeEventListener("mouseleave", handlers.mouseLeave);
    stateManager.deleteGlobalDragCleanupHandlers(markerId);
  }
};

interface TouchDragHandlers {
  touchmove: EventListener;
  touchend: EventListener;
  touchcancel: EventListener;
}

const createTouchEventHandlers = (markerId: string): TouchDragHandlers => {
  return {
    touchmove: (e: Event) => handleTouchDragMove(markerId, e as TouchEvent),
    touchend: (e: Event) => handleTouchDragEnd(markerId, e as TouchEvent),
    touchcancel: (e: Event) => handleTouchDragEnd(markerId, e as TouchEvent),
  };
};

const handleDragMove = (markerId: string, event: MouseEvent) => {
  const dragState = stateManager.getDragState(markerId);
  if (!dragState?.isDragging) return;

  const newPosition = mapRef
    ? convertScreenToMapCoordinates(event, mapRef)
    : null;
  if (!newPosition) return;

  updateMarkerPosition(markerId, newPosition);
  dragState.lastUpdateTime = Date.now();
};

const handleDragEnd = (markerId: string, event: MouseEvent) => {
  const dragState = stateManager.getDragState(markerId);

  if (!dragState?.isDragging) {
    endDrag(markerId);
    return;
  }

  const newPosition = mapRef
    ? convertScreenToMapCoordinates(event, mapRef)
    : null;
  if (newPosition) {
    updateMarkerPosition(markerId, newPosition);
  }

  endDrag(markerId);
};

const handleTouchDragMove = (markerId: string, event: TouchEvent) => {
  const dragState = stateManager.getDragState(markerId);
  if (!dragState?.isDragging) return;

  event.preventDefault();
  const touch = event.touches[0];

  if (!mapRef || !touch) return;

  const rect = mapRef.getContainer().getBoundingClientRect();
  const point = new maplibregl.Point(
    touch.clientX - rect.left,
    touch.clientY - rect.top,
  );
  const lngLat = mapRef.unproject(point);

  updateMarkerPosition(markerId, [lngLat.lng, lngLat.lat]);
};

const handleTouchDragEnd = (markerId: string, event: TouchEvent) => {
  const dragState = stateManager.getDragState(markerId);
  if (!dragState?.isDragging) return;

  const touch = event.changedTouches[0];
  if (!mapRef || !touch) {
    endDrag(markerId);
    return;
  }

  const rect = mapRef.getContainer().getBoundingClientRect();
  const point = new maplibregl.Point(
    touch.clientX - rect.left,
    touch.clientY - rect.top,
  );
  const lngLat = mapRef.unproject(point);

  updateMarkerPosition(markerId, [lngLat.lng, lngLat.lat]);

  const extendedDoc = document as Document & {
    _touchDragHandlers?: Record<string, TouchDragHandlers>;
  };
  const touchHandlers = extendedDoc._touchDragHandlers?.[markerId];
  if (touchHandlers) {
    document.removeEventListener("touchmove", touchHandlers.touchmove);
    document.removeEventListener("touchend", touchHandlers.touchend);
    document.removeEventListener("touchcancel", touchHandlers.touchcancel);
    delete extendedDoc._touchDragHandlers![markerId];
  }

  eventManager.disableGlobalClickPrevention();

  endDrag(markerId);
};

const endDrag = (markerId: string) => {
  const dragState = stateManager.getDragState(markerId);

  if (!dragState) {
    cursorManager.resetCursor();
    eventManager.unregisterDocumentEvents(markerId);
    removeGlobalDragCleanupHandlers(markerId);
    eventManager.disableGlobalClickPrevention();
    showMarkerLayers(markerId);
    if (mapRef) {
      mapRef.dragPan.enable();
    }
    overlayManager.enableOverlays();
    return;
  }

  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }

  if (pendingMarkerUpdate && pendingMarkerUpdate.markerId === markerId) {
    updateMarkerLayers(markerId, pendingMarkerUpdate.position);
    const currentMarkers = store.getState().mapMarkers.markers;
    const updatedMarkers = currentMarkers.map((m) =>
      m.id === markerId ? { ...m, position: pendingMarkerUpdate!.position } : m,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));
    pendingMarkerUpdate = null;
  }

  store.dispatch(setLatestEditedMarker(markerId));

  dragState.isDragging = false;
  stateManager.setDragState(markerId, dragState);

  cursorManager.resetCursor();
  eventManager.unregisterDocumentEvents(markerId);

  removeGlobalDragCleanupHandlers(markerId);

  eventManager.disableGlobalClickPrevention();

  showMarkerLayers(markerId);

  pulseManager.resumePulseEffect(markerId);
  if (mapRef) {
    mapRef.dragPan.enable();
  }

  overlayManager.enableOverlays();

  eventManager.refreshHoverText(markerId);

  setTimeout(() => {
    stateManager.deleteDragState(markerId);
  }, 100);
};

const updateMarkerPositionOnly = (
  markerId: string,
  newPosition: [number, number],
) => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  if (!marker) return;

  const source = mapRef.getSource(marker.layerId) as maplibregl.GeoJSONSource;
  if (source) {
    source.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: newPosition,
          },
          properties: {
            label: marker.label,
          },
        },
      ],
    });
  }

  const deleteSourceId = `delete-source-${marker.layerId}`;
  const deleteSource = mapRef.getSource(
    deleteSourceId,
  ) as maplibregl.GeoJSONSource;
  if (deleteSource) {
    deleteSource.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: newPosition,
          },
          properties: {},
        },
      ],
    });
  }
};

const updateMarkerPosition = (
  markerId: string,
  newPosition: [number, number],
) => {
  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  if (!marker) return;

  pendingMarkerUpdate = { markerId, position: newPosition };

  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
  }

  animationFrameId = requestAnimationFrame(() => {
    if (pendingMarkerUpdate && pendingMarkerUpdate.markerId === markerId) {
      updateMarkerPositionOnly(markerId, pendingMarkerUpdate.position);
    }
  });
};

const updateMarkerLayers = async (
  markerId: string,
  newPosition: [number, number],
) => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers.markers;
  const marker = currentMarkers.find((m) => m.id === markerId);
  if (!marker) return;

  const source = mapRef.getSource(marker.layerId) as maplibregl.GeoJSONSource;
  if (source) {
    source.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: newPosition,
          },
          properties: {
            label: marker.label,
          },
        },
      ],
    });
  }

  const circleSourceId = `lookout-circle-source-${markerId}`;
  const circleSource = mapRef.getSource(
    circleSourceId,
  ) as maplibregl.GeoJSONSource;
  if (circleSource) {
    const circlePolygon = createCirclePolygon(
      { lat: newPosition[1], lon: newPosition[0] },
      marker.radius || 150,
    );
    circleSource.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: circlePolygon.geometry,
        },
      ],
    });
  }

  const deleteSourceId = `delete-source-${marker.layerId}`;
  const deleteSource = mapRef.getSource(
    deleteSourceId,
  ) as maplibregl.GeoJSONSource;
  if (deleteSource) {
    deleteSource.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: newPosition,
          },
          properties: {},
        },
      ],
    });
  }

  updateMarkerDistanceLine(markerId, newPosition);
};

export const dragInteraction = {
  setMapRef: (ref: maplibregl.Map) => {
    mapRef = ref;
  },

  startDrag: (markerId: string) => {
    if (!mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const dragState: DragState = {
      isDragging: true,
      isUpdatingSource: false,
      lastUpdateTime: Date.now(),
    };

    stateManager.setDragState(markerId, dragState);
    cursorManager.setDraggingCursor();

    hideMarkerLayers(markerId);

    pulseManager.pausePulseEffect(markerId, mapRef);

    overlayManager.hideAllOverlays();

    hideAllContextMenus();

    mapRef.dragPan.disable();

    const handlers = createDocumentEventHandlers(markerId);
    eventManager.registerDocumentEvents(markerId, handlers);

    addGlobalDragCleanupHandlers(markerId);

    eventManager.enableGlobalClickPrevention();

    removeExtrusionLayer(markerId, mapRef);
  },

  endDrag,

  cancelAllDrags: () => {
    const currentMarkers = store.getState().mapMarkers.markers;
    currentMarkers.forEach((marker) => {
      const dragState = stateManager.getDragState(marker.id);
      if (dragState?.isDragging) {
        endDrag(marker.id);
      }
    });
  },

  startTouchDrag: (markerId: string) => {
    if (!mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const dragState: DragState = {
      isDragging: true,
      isUpdatingSource: false,
      lastUpdateTime: Date.now(),
    };

    stateManager.setDragState(markerId, dragState);
    cursorManager.setDraggingCursor();

    hideMarkerLayers(markerId);

    if (mapRef) {
      pulseManager.pausePulseEffect(markerId, mapRef);
      mapRef.dragPan.disable();
    }

    overlayManager.disableOverlays();

    hideAllContextMenus();

    const touchHandlers = createTouchEventHandlers(markerId);

    const extendedDoc = document as Document & {
      _touchDragHandlers?: Record<string, TouchDragHandlers>;
    };
    if (!extendedDoc._touchDragHandlers) {
      extendedDoc._touchDragHandlers = {};
    }
    extendedDoc._touchDragHandlers[markerId] = touchHandlers;

    document.addEventListener("touchmove", touchHandlers.touchmove, {
      passive: false,
    } as AddEventListenerOptions);
    document.addEventListener("touchend", touchHandlers.touchend);
    document.addEventListener("touchcancel", touchHandlers.touchcancel);

    eventManager.enableGlobalClickPrevention();
  },

  updateMarkerLayers,
};
