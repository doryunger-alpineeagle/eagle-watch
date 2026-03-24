import maplibregl from "maplibre-gl";
import { MapMarker } from "../../../../../store/mapMarkersSlice";
import { store } from "../../../../../store";
import { pinIcon, redXIcon, redXIconWithProgress } from "../../svgCreator";
import { createCirclePolygon } from "../../../../../utils/geometryUtils";
import { MARKER_COLORS, SCANNING_COLORS, LAYER_OPACITY } from "../constants";

const textUpdateThrottle = new Map<string, number>();
const TEXT_UPDATE_INTERVAL = 1000;

export const createMarkerIcon = async (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const scanningMarkerId = store.getState().mapMarkers.scanningMarker;
  const isScanning = scanningMarkerId === marker.id;

  const color = isScanning ? SCANNING_COLORS[0] : MARKER_COLORS[0];
  const svgString = pinIcon(color);
  const blob = new Blob([svgString], { type: "image/svg+xml" });
  const imageUrl = URL.createObjectURL(blob);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (mapRef) {
        const iconName = marker.layerId;
        if (mapRef.getImage(iconName)) {
          mapRef.removeImage(iconName);
        }
        mapRef.addImage(iconName, img);
        resolve();
      }
    };
    img.src = imageUrl;
  });
};

export const createDeleteIcon = async (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const deleteIconName = `delete-${marker.id}`;
  const deleteSvgString = redXIcon();
  const deleteBlob = new Blob([deleteSvgString], { type: "image/svg+xml" });
  const deleteImageUrl = URL.createObjectURL(deleteBlob);

  return new Promise((resolve) => {
    const deleteImg = new Image();
    deleteImg.onload = () => {
      if (mapRef && !mapRef.getImage(deleteIconName)) {
        mapRef.addImage(deleteIconName, deleteImg);
      }
      resolve();
    };
    deleteImg.src = deleteImageUrl;
  });
};

export const updateDeleteIconProgress = async (
  marker: MapMarker,
  progress: number,
  mapRef: maplibregl.Map | null,
): Promise<void> => {
  if (!mapRef) return;

  const deleteIconName = `delete-${marker.id}`;
  const deleteSvgString = redXIconWithProgress(progress);
  const deleteBlob = new Blob([deleteSvgString], { type: "image/svg+xml" });
  const deleteImageUrl = URL.createObjectURL(deleteBlob);

  return new Promise((resolve, reject) => {
    const deleteImg = new Image();
    deleteImg.onload = () => {
      try {
        if (mapRef.getImage(deleteIconName)) {
          mapRef.removeImage(deleteIconName);
        }
        mapRef.addImage(deleteIconName, deleteImg);
        mapRef.triggerRepaint();
        URL.revokeObjectURL(deleteImageUrl);
        resolve();
      } catch (error) {
        console.error("Error updating delete icon:", error);
        URL.revokeObjectURL(deleteImageUrl);
        reject(error);
      }
    };
    deleteImg.onerror = (error) => {
      console.error("Error loading delete icon image:", error);
      URL.revokeObjectURL(deleteImageUrl);
      reject(error);
    };
    deleteImg.src = deleteImageUrl;
  });
};

export const createMarkerSource = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  if (!mapRef.getSource(marker.layerId)) {
    mapRef.addSource(marker.layerId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: marker.position,
            },
            properties: {
              label: marker.label,
            },
          },
        ],
      },
    });
  }
};

export const createMarkerLayer = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const touchTargetId = `touch-target-${marker.id}`;
  if (!mapRef.getLayer(touchTargetId)) {
    mapRef.addLayer({
      id: touchTargetId,
      type: "circle",
      source: marker.layerId,
      paint: {
        "circle-radius": 20,
        "circle-color": "transparent",
        "circle-opacity": 0,
      },
      layout: {
        visibility: "visible",
      },
    });
  }

  if (!mapRef.getLayer(marker.layerId)) {
    mapRef.addLayer({
      id: marker.layerId,
      type: "symbol",
      source: marker.layerId,
      layout: {
        "icon-image": marker.layerId,
        "icon-size": 0.8,
        "icon-allow-overlap": true,
      },
      paint: {},
    });
  }
};

export const createCircleSource = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const circleSourceId = `lookout-circle-source-${marker.id}`;
  if (!mapRef.getSource(circleSourceId)) {
    const circlePolygon = createCirclePolygon(
      { lat: marker.position[1], lon: marker.position[0] },
      marker.radius || 150,
    );

    mapRef.addSource(circleSourceId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: circlePolygon.geometry,
          },
        ],
      },
    });
  }
};

export const createCircleLayers = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const circleLayerId = `lookout-circle-layer-${marker.id}`;
  const circleOutlineLayerId = `${circleLayerId}-outline`;
  const circleBlackOutlineLayerId = `${circleLayerId}-black-outline`;
  const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
  const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;

  const scanningMarkerId = store.getState().mapMarkers.scanningMarker;
  const isScanning = scanningMarkerId === marker.id;

  const colorArray = isScanning ? SCANNING_COLORS : MARKER_COLORS;
  const markerColor = colorArray[marker.label - 1] || colorArray[0];

  if (!mapRef.getLayer(circleBlackOutlineLayerId)) {
    mapRef.addLayer({
      id: circleBlackOutlineLayerId,
      type: "line",
      source: `lookout-circle-source-${marker.id}`,
      paint: {
        "line-color": "#000000",
        "line-width": 7,
      },
      minzoom: 12,
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
    });
  }

  if (!mapRef.getLayer(circleOutlineLayerId)) {
    mapRef.addLayer({
      id: circleOutlineLayerId,
      type: "line",
      source: `lookout-circle-source-${marker.id}`,
      paint: {
        "line-color": markerColor,
        "line-width": 5,
      },
      minzoom: 12,
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
    });
  }

  if (!mapRef.getLayer(innerTransparentLayerId)) {
    mapRef.addLayer({
      id: innerTransparentLayerId,
      type: "fill",
      source: `lookout-circle-source-${marker.id}`,
      paint: {
        "fill-color": "transparent",
        "fill-opacity": 0,
      },
      minzoom: 12,
    });
  }

  if (!mapRef.getLayer(outerTransparentLayerId)) {
    mapRef.addLayer({
      id: outerTransparentLayerId,
      type: "line",
      source: `lookout-circle-source-${marker.id}`,
      paint: {
        "line-color": "transparent",
        "line-opacity": 0,
        "line-width": 50,
      },
      minzoom: 12,
      layout: {
        "line-cap": "round",
        "line-join": "round",
      },
    });
  }
};

export const createDistanceLineSource = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const distanceSourceId = `distance-line-source-${markerId}`;

  if (!mapRef.getSource(distanceSourceId)) {
    mapRef.addSource(distanceSourceId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [],
      },
    });
  }
};

export const createDistanceLineLayer = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const distanceSourceId = `distance-line-source-${markerId}`;
  const distanceLineLayerId = `distance-line-layer-${markerId}`;
  const distanceLabelLayerId = `distance-label-layer-${markerId}`;

  if (!mapRef.getLayer(distanceLineLayerId)) {
    mapRef.addLayer({
      id: distanceLineLayerId,
      type: "line",
      source: distanceSourceId,
      paint: {
        "line-color": "#FFD700",
        "line-width": 5,
        "line-opacity": 1,
      },
      layout: {
        "line-cap": "round",
        "line-join": "round",
        visibility: "visible",
      },
      minzoom: 10,
    });
  }

  if (!mapRef.getLayer(distanceLabelLayerId)) {
    mapRef.addLayer({
      id: distanceLabelLayerId,
      type: "symbol",
      source: distanceSourceId,
      layout: {
        "text-field": ["get", "distance"],
        "text-font": ["Roboto Bold"],
        "text-size": 14,
        "text-offset": [0, 0],
        "text-anchor": "center",
        "text-allow-overlap": false,
        "text-rotation-alignment": "map",
        visibility: "visible",
      },
      paint: {
        "text-color": "#FFFFFF",
        "text-halo-color": "#000000",
        "text-halo-width": 3,
      },
      minzoom: 10,
    });
  }
};

export const createDeleteSource = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const deleteSourceId = `delete-source-${marker.layerId}`;
  if (!mapRef.getSource(deleteSourceId)) {
    mapRef.addSource(deleteSourceId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: marker.position,
            },
            properties: {},
          },
        ],
      },
    });
  }
};

export const createDeleteLayer = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const deleteLayerId = `delete-layer-${marker.layerId}`;
  const deleteIconName = `delete-${marker.id}`;

  if (!mapRef.getLayer(deleteLayerId)) {
    mapRef.addLayer({
      id: deleteLayerId,
      type: "symbol",
      source: `delete-source-${marker.layerId}`,
      layout: {
        "icon-image": deleteIconName,
        "icon-size": 0.8,
        "icon-allow-overlap": true,
        "icon-offset": [0, -60],
      },
      paint: {
        "icon-opacity": LAYER_OPACITY.hidden,
      },
    });
  }
};

export const updateMarkerLayer = (
  markerId: string,
  newPosition: [number, number],
  newRadius: number,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const layerId = `lookout-layer-${markerId}`;
  const source = mapRef.getSource(layerId) as maplibregl.GeoJSONSource;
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
            label: markerId,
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
      newRadius,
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

  const deleteSourceId = `delete-source-${layerId}`;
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

export const removeMarkerLayer = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const layerId = `lookout-layer-${markerId}`;
  const touchTargetId = `touch-target-${markerId}`;
  const deleteLayerId = `delete-layer-${layerId}`;
  const circleLayerId = `lookout-circle-layer-${markerId}`;
  const circleOutlineLayerId = `${circleLayerId}-outline`;
  const circleBlackOutlineLayerId = `${circleLayerId}-black-outline`;
  const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
  const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;
  const ringSourceId = `scanning-ring-source-${markerId}`;
  const ringLayerId = `scanning-ring-layer-${markerId}`;

  if (mapRef.getLayer(ringLayerId)) {
    mapRef.removeLayer(ringLayerId);
  }
  if (mapRef.getSource(ringSourceId)) {
    mapRef.removeSource(ringSourceId);
  }

  if (mapRef.getLayer(circleBlackOutlineLayerId)) {
    mapRef.removeLayer(circleBlackOutlineLayerId);
  }
  if (mapRef.getLayer(circleOutlineLayerId)) {
    mapRef.removeLayer(circleOutlineLayerId);
  }
  if (mapRef.getLayer(innerTransparentLayerId)) {
    mapRef.removeLayer(innerTransparentLayerId);
  }
  if (mapRef.getLayer(outerTransparentLayerId)) {
    mapRef.removeLayer(outerTransparentLayerId);
  }
  if (mapRef.getLayer(circleLayerId)) {
    mapRef.removeLayer(circleLayerId);
  }

  if (mapRef.getLayer(layerId)) {
    mapRef.removeLayer(layerId);
  }
  if (mapRef.getLayer(touchTargetId)) {
    mapRef.removeLayer(touchTargetId);
  }
  if (mapRef.getLayer(deleteLayerId)) {
    mapRef.removeLayer(deleteLayerId);
  }

  const source = mapRef.getSource(layerId);
  if (source) {
    mapRef.removeSource(layerId);
  }
  const deleteSource = mapRef.getSource(`delete-source-${layerId}`);
  if (deleteSource) {
    mapRef.removeSource(`delete-source-${layerId}`);
  }
  const circleSourceId = `lookout-circle-source-${markerId}`;
  if (mapRef.getSource(circleSourceId)) {
    mapRef.removeSource(circleSourceId);
  }

  if (mapRef.getImage(layerId)) {
    mapRef.removeImage(layerId);
  }
  if (mapRef.getImage(`delete-${markerId}`)) {
    mapRef.removeImage(`delete-${markerId}`);
  }
};

export const clearAllLookoutLayers = (mapRef: maplibregl.Map | null): void => {
  try {
    if (!mapRef) {
      console.warn("Map reference not available for clearAllLookoutLayers");
      return;
    }

    const currentMarkers = store.getState().mapMarkers?.markers;
    if (!currentMarkers || !Array.isArray(currentMarkers)) {
      console.warn("No markers found for clearAllLookoutLayers");
      return;
    }

    currentMarkers.forEach((marker) => {
      try {
        if (marker && marker.id) {
          removeMarkerLayer(marker.id, mapRef);
        }
      } catch (error) {
        console.error("Error removing marker layer:", error, marker);
      }
    });
  } catch (error) {
    console.error("Error in clearAllLookoutLayers:", error);
  }
};

export const hideAllLabels = (mapRef: maplibregl.Map | null): void => {
  try {
    if (!mapRef) {
      console.warn("Map reference not available for hideAllLabels");
      return;
    }

    const currentMarkers = store.getState().mapMarkers?.markers;
    if (!currentMarkers || !Array.isArray(currentMarkers)) {
      console.warn("No markers found for hideAllLabels");
      return;
    }

    currentMarkers.forEach((marker) => {
      try {
        if (marker && marker.layerId && mapRef.getLayer(marker.layerId)) {
          mapRef.setLayoutProperty(marker.layerId, "text-field", "");
        }
      } catch (error) {
        console.error("Error hiding label for marker:", error, marker);
      }
    });
  } catch (error) {
    console.error("Error in hideAllLabels:", error);
  }
};

export const showAllLabels = (mapRef: maplibregl.Map | null): void => {
  try {
    if (!mapRef) {
      console.warn("Map reference not available for showAllLabels");
      return;
    }

    const currentMarkers = store.getState().mapMarkers?.markers;
    if (!currentMarkers || !Array.isArray(currentMarkers)) {
      console.warn("No markers found for showAllLabels");
      return;
    }

    currentMarkers.forEach((marker) => {
      try {
        if (marker && marker.layerId && mapRef.getLayer(marker.layerId)) {
          mapRef.setLayoutProperty(marker.layerId, "text-field", "");
        }
      } catch (error) {
        console.error("Error showing label for marker:", error, marker);
      }
    });
  } catch (error) {
    console.error("Error in showAllLabels:", error);
  }
};

const getExtrusionTranslation = (): number => {
  return 0;
};

const getExtrusionOffset = (zoomLevel: number): number => {
  if (zoomLevel <= 11) return 250;
  return Math.max(50, 250 - (zoomLevel - 11) * 50);
};

const calculateExtrusionCoordinates = (
  markerPosition: [number, number],
  altitudeInMeters: number,
  zoomLevel: number = 13,
  anchorPosition?: [number, number],
): [number, number][] => {
  const [lng, lat] = markerPosition;

  const widthInDegrees = 150 / 111320;
  const bufferInDegrees = getExtrusionOffset(zoomLevel) / 111320;

  const maxAltitude = 500;
  const clampedAltitude = Math.min(altitudeInMeters, maxAltitude);
  const altitudeOffsetInDegrees = clampedAltitude / 111320;

  let northernLat: number;
  let southernLat: number;

  if (anchorPosition) {
    southernLat = anchorPosition[1];
    northernLat = southernLat + altitudeOffsetInDegrees;
  } else {
    northernLat = lat - bufferInDegrees;
    southernLat = northernLat - altitudeOffsetInDegrees;
  }

  const ne: [number, number] = [lng + widthInDegrees / 2, northernLat];
  const nw: [number, number] = [lng - widthInDegrees / 2, northernLat];
  const se: [number, number] = [lng + widthInDegrees / 2, southernLat];
  const sw: [number, number] = [lng - widthInDegrees / 2, southernLat];

  return [ne, nw, sw, se, ne];
};

export const createExtrusionSource = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const extrusionSourceId = `extrusion-source-${marker.id}`;
  const zoomLevel = mapRef.getZoom();
  const coordinates = calculateExtrusionCoordinates(
    marker.position,
    marker.altitude || 200,
    zoomLevel,
  );

  if (!mapRef.getSource(extrusionSourceId)) {
    mapRef.addSource(extrusionSourceId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: {
              type: "Polygon",
              coordinates: [coordinates],
            },
          },
        ],
      },
    });
  }
};

export const createExtrusionLayer = (
  marker: MapMarker,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const extrusionLayerId = `extrusion-layer-${marker.id}`;
  const extrusionSourceId = `extrusion-source-${marker.id}`;

  if (!mapRef.getLayer(extrusionLayerId)) {
    mapRef.addLayer(
      {
        id: extrusionLayerId,
        type: "fill-extrusion",
        source: extrusionSourceId,
        paint: {
          "fill-extrusion-color": "#41FDFE",
          "fill-extrusion-height": 50,
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.8,
          "fill-extrusion-translate-anchor": "map",
          "fill-extrusion-vertical-gradient": false,
        },
      },
      marker.layerId,
    );
  }
};

export const updateExtrusionLayer = (
  markerId: string,
  newPosition: [number, number],
  newAltitude: number,
  mapRef: maplibregl.Map | null,
  anchorPosition?: [number, number],
): void => {
  if (!mapRef) return;

  const extrusionSourceId = `extrusion-source-${markerId}`;
  const extrusionSource = mapRef.getSource(
    extrusionSourceId,
  ) as maplibregl.GeoJSONSource;
  if (extrusionSource) {
    const zoomLevel = mapRef.getZoom();
    const coordinates = calculateExtrusionCoordinates(
      newPosition,
      newAltitude,
      zoomLevel,
      anchorPosition,
    );
    extrusionSource.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [coordinates],
          },
        },
      ],
    });
  }
};

export const updateExtrusionLayerTranslation = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const extrusionLayerId = `extrusion-layer-${markerId}`;
  if (mapRef.getLayer(extrusionLayerId)) {
    mapRef.setPaintProperty(extrusionLayerId, "fill-extrusion-translate", [
      getExtrusionTranslation(),
      0,
    ]);
  }
};

export const updateExtrusionLayerHeight = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const extrusionLayerId = `extrusion-layer-${markerId}`;
  if (mapRef.getLayer(extrusionLayerId)) {
    mapRef.setPaintProperty(extrusionLayerId, "fill-extrusion-height", 50);
  }
};

export const removeExtrusionLayer = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const extrusionLayerId = `extrusion-layer-${markerId}`;
  const extrusionSourceId = `extrusion-source-${markerId}`;

  if (mapRef.getLayer(extrusionLayerId)) {
    mapRef.removeLayer(extrusionLayerId);
  }
  if (mapRef.getSource(extrusionSourceId)) {
    mapRef.removeSource(extrusionSourceId);
  }
};

export const updateDistanceLine = (
  markerId: string,
  markerPosition: [number, number],
  nearestDronePosition: [number, number] | null,
  distance: number | null,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const distanceSourceId = `distance-line-source-${markerId}`;
  const distanceSource = mapRef.getSource(
    distanceSourceId,
  ) as maplibregl.GeoJSONSource;

  if (!distanceSource) {
    return;
  }

  if (nearestDronePosition && distance !== null && distance <= 10000) {
    const midPoint: [number, number] = [
      (markerPosition[0] + nearestDronePosition[0]) / 2,
      (markerPosition[1] + nearestDronePosition[1]) / 2,
    ];

    const now = Date.now();
    const lastTextUpdate = textUpdateThrottle.get(markerId) || 0;
    const shouldUpdateText = now - lastTextUpdate >= TEXT_UPDATE_INTERVAL;

    let distanceText = "";
    if (shouldUpdateText) {
      distanceText = `${Math.round(distance)}m`;
      textUpdateThrottle.set(markerId, now);
    } else {
      const currentData = (distanceSource as unknown as { _data?: unknown })
        ._data as GeoJSON.FeatureCollection | undefined;
      if (currentData && currentData.features.length > 1) {
        const textFeature = currentData.features[1];
        distanceText =
          textFeature.properties?.distance || `${Math.round(distance)}m`;
      } else {
        distanceText = `${Math.round(distance)}m`;
      }
    }

    const data: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [markerPosition, nearestDronePosition],
          },
        },
        {
          type: "Feature",
          properties: {
            distance: distanceText,
          },
          geometry: {
            type: "Point",
            coordinates: midPoint,
          },
        },
      ],
    };

    const currentData = (distanceSource as unknown as { _data?: unknown })
      ._data as GeoJSON.FeatureCollection | undefined;
    const currentLine = currentData?.features?.[0];
    const currentText = currentData?.features?.[1];
    const currentCoords =
      currentLine?.geometry?.type === "LineString"
        ? (currentLine.geometry.coordinates as unknown as [number, number][])
        : null;
    const currentMid =
      currentText?.geometry?.type === "Point"
        ? (currentText.geometry.coordinates as unknown as [number, number])
        : null;
    const currentDistanceText =
      typeof currentText?.properties?.distance === "string"
        ? (currentText.properties.distance as string)
        : "";

    const geometryUnchanged =
      Array.isArray(currentCoords) &&
      currentCoords.length === 2 &&
      currentCoords[0][0] === markerPosition[0] &&
      currentCoords[0][1] === markerPosition[1] &&
      currentCoords[1][0] === nearestDronePosition[0] &&
      currentCoords[1][1] === nearestDronePosition[1] &&
      Array.isArray(currentMid) &&
      currentMid[0] === midPoint[0] &&
      currentMid[1] === midPoint[1];

    if (
      geometryUnchanged &&
      (!shouldUpdateText || currentDistanceText === distanceText)
    ) {
      return;
    }

    distanceSource.setData(data);
  } else {
    const currentData = (distanceSource as unknown as { _data?: unknown })
      ._data as GeoJSON.FeatureCollection | undefined;
    if (
      !currentData ||
      (Array.isArray(currentData.features) && currentData.features.length === 0)
    ) {
      textUpdateThrottle.delete(markerId);
      return;
    }

    distanceSource.setData({
      type: "FeatureCollection",
      features: [],
    });
    textUpdateThrottle.delete(markerId);
  }
};

export const removeDistanceLineLayers = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const distanceLineLayerId = `distance-line-layer-${markerId}`;
  const distanceLabelLayerId = `distance-label-layer-${markerId}`;
  const distanceSourceId = `distance-line-source-${markerId}`;

  if (mapRef.getLayer(distanceLineLayerId)) {
    mapRef.removeLayer(distanceLineLayerId);
  }
  if (mapRef.getLayer(distanceLabelLayerId)) {
    mapRef.removeLayer(distanceLabelLayerId);
  }
  if (mapRef.getSource(distanceSourceId)) {
    mapRef.removeSource(distanceSourceId);
  }
};

export const reorderMarkerLayers = (
  markerId: string,
  mapRef: maplibregl.Map | null,
): void => {
  if (!mapRef) return;

  const layerId = `lookout-layer-${markerId}`;
  const touchTargetId = `touch-target-${markerId}`;
  const deleteLayerId = `delete-layer-lookout-layer-${markerId}`;
  const distanceLineLayerId = `distance-line-layer-${markerId}`;
  const distanceLabelLayerId = `distance-label-layer-${markerId}`;
  const circleLayerId = `lookout-circle-layer-${markerId}`;
  const circleOutlineLayerId = `${circleLayerId}-outline`;
  const circleBlackOutlineLayerId = `${circleLayerId}-black-outline`;
  const innerTransparentLayerId = `${circleLayerId}-inner-transparent`;
  const outerTransparentLayerId = `${circleLayerId}-outer-transparent`;

  const layersToReorder = [
    distanceLineLayerId,
    circleBlackOutlineLayerId,
    circleOutlineLayerId,
    innerTransparentLayerId,
    outerTransparentLayerId,
    layerId,
    touchTargetId,
    deleteLayerId,
    distanceLabelLayerId,
  ];

  const style = mapRef.getStyle();
  const allLayers = style.layers || [];

  let lastOrbitLayerIndex = -1;
  let layerAfterOrbit: string | null = null;

  for (let i = 0; i < allLayers.length; i++) {
    const layer = allLayers[i];
    if (
      layer.id === "orbit-layer" ||
      layer.id === "orbit-outline" ||
      layer.id === "orbit-center-layer" ||
      layer.id === "orbit-data-label" ||
      layer.id === "orbit-data-label-background" ||
      layer.id.includes("-orbit-layer") ||
      layer.id.includes("-orbit-outline") ||
      layer.id.includes("-orbit-center-layer") ||
      layer.id.includes("-orbit-data-label")
    ) {
      lastOrbitLayerIndex = i;
    }
  }

  if (lastOrbitLayerIndex >= 0 && lastOrbitLayerIndex < allLayers.length - 1) {
    layerAfterOrbit = allLayers[lastOrbitLayerIndex + 1].id;
  }

  let nextReference: string | null = layerAfterOrbit;
  for (let i = layersToReorder.length - 1; i >= 0; i--) {
    const layerIdToMove = layersToReorder[i];
    if (mapRef.getLayer(layerIdToMove)) {
      if (nextReference) {
        mapRef.moveLayer(layerIdToMove, nextReference);
      } else {
        mapRef.moveLayer(layerIdToMove);
      }
      nextReference = layerIdToMove;
    }
  }
};

export const reorderAllMarkerLayers = (mapRef: maplibregl.Map | null): void => {
  if (!mapRef) return;

  const currentMarkers = store.getState().mapMarkers?.markers;
  if (!currentMarkers || !Array.isArray(currentMarkers)) {
    return;
  }

  currentMarkers.forEach((marker) => {
    if (marker && marker.id) {
      reorderMarkerLayers(marker.id, mapRef);
    }
  });
};
