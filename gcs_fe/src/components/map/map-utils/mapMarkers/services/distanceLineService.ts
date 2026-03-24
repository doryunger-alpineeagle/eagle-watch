import { store } from "../../../../../store";
import {
  MapMarker,
  MarkerDistanceData,
} from "../../../../../store/mapMarkersSlice";
import {
  createDistanceLineSource,
  createDistanceLineLayer,
  updateDistanceLine,
  removeDistanceLineLayers,
  reorderMarkerLayers,
} from "../layers/mapMarkersLayers";
import maplibregl from "maplibre-gl";

let mapRef: maplibregl.Map | null = null;
let storeUnsubscribe: (() => void) | null = null;
let previousMarkerDistanceHashes: Record<string, string> = {};

const getMarkerDistanceHash = (
  markerDistance: MarkerDistanceData | undefined,
): string => {
  if (!markerDistance) return "";

  const nearest = markerDistance.nearestDronePosition;
  const nearestHash = Array.isArray(nearest)
    ? `${nearest[0].toFixed(7)},${nearest[1].toFixed(7)}`
    : "";
  const distanceHash =
    typeof markerDistance.distance === "number"
      ? markerDistance.distance.toFixed(3)
      : "";

  return `${nearestHash}|${distanceHash}`;
};

export const setMapRef = (newMapRef: maplibregl.Map) => {
  mapRef = newMapRef;
  setupStoreSubscription();
};

const setupStoreSubscription = () => {
  if (storeUnsubscribe) {
    storeUnsubscribe();
  }

  storeUnsubscribe = store.subscribe(() => {
    try {
      const state = store.getState();
      const markers = state.mapMarkers?.markers;
      const markerDistances = state.mapMarkers?.markerDistances;

      if (!markers || !Array.isArray(markers) || markers.length === 0) {
        return;
      }

      markers.forEach((marker) => {
        try {
          if (!marker || !marker.id) {
            return;
          }

          const currentDistance = markerDistances?.[marker.id];
          const currentHash = getMarkerDistanceHash(currentDistance);
          const previousHash = previousMarkerDistanceHashes[marker.id] || "";

          if (currentHash !== previousHash) {
            updateMarkerDistanceLineInternal(marker, currentDistance);
          }
        } catch {
          return;
        }
      });

      Object.keys(previousMarkerDistanceHashes).forEach((markerId) => {
        try {
          if (
            !markerDistances?.[markerId] &&
            !markers.find((m) => m && m.id === markerId)
          ) {
            removeDistanceLineLayers(markerId, mapRef);
          }
        } catch {
          return;
        }
      });

      previousMarkerDistanceHashes = {};
      for (const marker of markers) {
        if (!marker?.id) continue;
        previousMarkerDistanceHashes[marker.id] = getMarkerDistanceHash(
          markerDistances?.[marker.id],
        );
      }
    } catch {
      return;
    }
  });
};

const updateMarkerDistanceLineInternal = (
  marker: MapMarker,
  markerDistance: MarkerDistanceData | undefined,
) => {
  try {
    if (!mapRef || !marker || !marker.id) {
      return;
    }

    if (markerDistance) {
      const distanceSourceId = `distance-line-source-${marker.id}`;
      const distanceLineLayerId = `distance-line-layer-${marker.id}`;
      const distanceLabelLayerId = `distance-label-layer-${marker.id}`;

      if (!mapRef.getSource(distanceSourceId)) {
        createDistanceLineSource(marker.id, mapRef);
      }
      if (
        !mapRef.getLayer(distanceLineLayerId) ||
        !mapRef.getLayer(distanceLabelLayerId)
      ) {
        createDistanceLineLayer(marker.id, mapRef);
        reorderMarkerLayers(marker.id, mapRef);
      }

      updateDistanceLine(
        marker.id,
        marker.position,
        markerDistance.nearestDronePosition,
        markerDistance.distance,
        mapRef,
      );
    } else {
      removeDistanceLineLayers(marker.id, mapRef);
    }
  } catch {
    return;
  }
};

export const addMarkerDistanceLine = (marker: MapMarker) => {
  try {
    if (!mapRef || !marker || !marker.id) {
      return;
    }

    const distanceSourceId = `distance-line-source-${marker.id}`;
    const distanceLineLayerId = `distance-line-layer-${marker.id}`;
    const distanceLabelLayerId = `distance-label-layer-${marker.id}`;

    if (!mapRef.getSource(distanceSourceId)) {
      createDistanceLineSource(marker.id, mapRef);
    }
    if (
      !mapRef.getLayer(distanceLineLayerId) ||
      !mapRef.getLayer(distanceLabelLayerId)
    ) {
      createDistanceLineLayer(marker.id, mapRef);
      reorderMarkerLayers(marker.id, mapRef);
    }

    const markerDistances = store.getState().mapMarkers?.markerDistances;
    const markerDistance = markerDistances?.[marker.id];

    if (markerDistance) {
      updateDistanceLine(
        marker.id,
        marker.position,
        markerDistance.nearestDronePosition,
        markerDistance.distance,
        mapRef,
      );
    }
  } catch {
    return;
  }
};

export const updateMarkerDistanceLine = (
  markerId: string,
  newPosition: [number, number],
) => {
  try {
    if (!mapRef || !markerId || !newPosition || !Array.isArray(newPosition)) {
      return;
    }

    const markerDistances = store.getState().mapMarkers?.markerDistances;
    const markerDistance = markerDistances?.[markerId];

    if (markerDistance) {
      updateDistanceLine(
        markerId,
        newPosition,
        markerDistance.nearestDronePosition,
        markerDistance.distance,
        mapRef,
      );
    }
  } catch {
    return;
  }
};

export const removeMarkerDistanceLine = (markerId: string) => {
  try {
    if (!mapRef || !markerId) {
      return;
    }

    removeDistanceLineLayers(markerId, mapRef);
  } catch {
    return;
  }
};

export const removeAllDistanceLines = () => {
  try {
    if (!mapRef) {
      return;
    }

    const markers = store.getState().mapMarkers?.markers;
    if (!markers || !Array.isArray(markers)) {
      return;
    }

    markers.forEach((marker) => {
      try {
        if (marker && marker.id) {
          removeDistanceLineLayers(marker.id, mapRef);
        }
      } catch {
        return;
      }
    });
  } catch {
    return;
  }
};

export const cleanup = () => {
  if (storeUnsubscribe) {
    storeUnsubscribe();
    storeUnsubscribe = null;
  }
  previousMarkerDistanceHashes = {};
};
