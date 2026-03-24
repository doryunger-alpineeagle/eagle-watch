import { circle } from "@turf/circle";
import maplibregl from "maplibre-gl";

export const createCirclePolygon = (
  center: { lat: number; lon: number },
  radius: number,
) => {
  const circleCenter = [center.lon, center.lat];
  return circle(circleCenter, radius / 1000);
};

const pixelsToMeters = (
  pixels: number,
  zoom: number,
  latitude: number,
): number => {
  const metersPerPixel =
    (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / Math.pow(2, zoom);
  return pixels * metersPerPixel;
};

const createRectanglePolygon = (
  center: { lon: number; lat: number },
  widthMeters: number,
  heightMeters: number,
): GeoJSON.Feature<GeoJSON.Polygon> => {
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLon = 111320 * Math.cos((center.lat * Math.PI) / 180);

  const latOffset = heightMeters / metersPerDegreeLat / 2;
  const lonOffset = widthMeters / metersPerDegreeLon / 2;

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [center.lon - lonOffset, center.lat - latOffset],
          [center.lon + lonOffset, center.lat - latOffset],
          [center.lon + lonOffset, center.lat + latOffset],
          [center.lon - lonOffset, center.lat + latOffset],
          [center.lon - lonOffset, center.lat - latOffset],
        ],
      ],
    },
  };
};

interface LayerConfig {
  prefix: string;
  hasErrors?: boolean;
  isMapLoaded?: boolean;
  errorFillColor?: string;
  errorOutlineColor?: string;
  normalFillColor?: string;
  normalOutlineColor?: string;
  centerColor?: string;
  centerRadius?: number;
}

export const createOrbitLayerWithPrefix = (
  orbitDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  config: LayerConfig,
) => {
  if (!mapObject || !orbitDetails || !config.isMapLoaded) {
    return;
  }

  const { prefix } = config;
  const sourceId = `${prefix}-source`;
  const centerSourceId = `${prefix}-center-source`;
  const layerId = `${prefix}-layer`;
  const outlineId = `${prefix}-outline`;
  const centerId = `${prefix}-center-layer`;
  const dataLabelId = `${prefix}-data-label`;
  const dataLabelSourceId = `${prefix}-data-label-source`;
  const dataLabelBackgroundId = `${prefix}-data-label-background`;
  const dataLabelBackgroundSourceId = `${prefix}-data-label-background-source`;

  const existingSource = mapObject.getSource(
    sourceId,
  ) as maplibregl.GeoJSONSource;
  const existingLabelSource = mapObject.getSource(
    dataLabelSourceId,
  ) as maplibregl.GeoJSONSource;

  let shouldUpdate = true;
  let shouldUpdateDataLabels = true;

  if (existingSource && existingSource._data) {
    const existingData = existingSource._data as GeoJSON.FeatureCollection;
    const newCirclePolygonData = createCirclePolygon(
      { lon: orbitDetails.lon, lat: orbitDetails.lat },
      orbitDetails.radius,
    );

    if (existingData.features.length > 0) {
      const existingGeometry = existingData.features[0].geometry;
      if (
        JSON.stringify(existingGeometry) ===
        JSON.stringify(newCirclePolygonData.geometry)
      ) {
        shouldUpdate = false;
      }
    }
  }

  if (
    orbitDetails.alt !== undefined &&
    orbitDetails.radius !== undefined &&
    existingLabelSource &&
    existingLabelSource._data
  ) {
    const existingLabelData =
      existingLabelSource._data as GeoJSON.FeatureCollection;
    if (existingLabelData.features.length > 0) {
      const existingText = existingLabelData.features[0].properties?.text as
        | string
        | undefined;
      const newLabelText = `ALTITUDE: ${Math.round(orbitDetails.alt)}m\nRADIUS: ${Math.round(Math.abs(orbitDetails.radius))}m`;
      if (existingText === newLabelText && !shouldUpdate) {
        shouldUpdateDataLabels = false;
      }
    }
  }

  if (shouldUpdate && existingSource) {
    if (mapObject.getLayer(layerId)) mapObject.removeLayer(layerId);
    if (mapObject.getLayer(outlineId)) mapObject.removeLayer(outlineId);
    if (mapObject.getLayer(centerId)) mapObject.removeLayer(centerId);
    if (mapObject.getLayer(dataLabelId)) mapObject.removeLayer(dataLabelId);
    if (mapObject.getLayer(dataLabelBackgroundId))
      mapObject.removeLayer(dataLabelBackgroundId);
    if (mapObject.getSource(sourceId)) mapObject.removeSource(sourceId);
    if (mapObject.getSource(centerSourceId))
      mapObject.removeSource(centerSourceId);
    if (mapObject.getSource(dataLabelSourceId))
      mapObject.removeSource(dataLabelSourceId);
    if (mapObject.getSource(dataLabelBackgroundSourceId))
      mapObject.removeSource(dataLabelBackgroundSourceId);
  } else if (!shouldUpdate && !shouldUpdateDataLabels) {
    return;
  }

  const circlePolygonData = createCirclePolygon(
    { lon: orbitDetails.lon, lat: orbitDetails.lat },
    orbitDetails.radius,
  );
  const circleGeometry = circlePolygonData.geometry;

  const orbitData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: circleGeometry,
      },
    ],
  };
  const orbitCenterData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Point",
          coordinates: [orbitDetails.lon, orbitDetails.lat],
        },
      },
    ],
  };

  const existingMainSource = mapObject.getSource(
    sourceId,
  ) as maplibregl.GeoJSONSource;
  const existingCenterSource = mapObject.getSource(
    centerSourceId,
  ) as maplibregl.GeoJSONSource;

  if (existingMainSource) {
    existingMainSource.setData(orbitData);
  } else {
    mapObject.addSource(sourceId, {
      type: "geojson",
      data: orbitData,
    });
  }

  if (existingCenterSource) {
    existingCenterSource.setData(orbitCenterData);
  } else {
    mapObject.addSource(centerSourceId, {
      type: "geojson",
      data: orbitCenterData,
    });
  }

  const fillColor = config.hasErrors
    ? config.errorFillColor || "#FF7FC44D"
    : config.normalFillColor || "#01A29D59";
  const lineColor = config.hasErrors
    ? config.errorOutlineColor || "#FF7FC4"
    : config.normalOutlineColor || "#1E7A76FF";
  const centerColor = config.centerColor || "#EB5D5D50";

  const style = mapObject.getStyle();
  const allLayers = style.layers || [];
  let firstMarkerLayerId: string | null = null;

  for (const layer of allLayers) {
    if (
      layer.id.startsWith("lookout-layer-") ||
      layer.id.startsWith("touch-target-") ||
      layer.id.startsWith("lookout-circle-layer-")
    ) {
      firstMarkerLayerId = layer.id;
      break;
    }
  }

  if (!mapObject.getLayer(layerId)) {
    if (firstMarkerLayerId) {
      mapObject.addLayer(
        {
          id: layerId,
          type: "fill",
          source: sourceId,
          paint: {
            "fill-color": fillColor,
          },
        },
        firstMarkerLayerId,
      );
    } else {
      mapObject.addLayer({
        id: layerId,
        type: "fill",
        source: sourceId,
        paint: {
          "fill-color": fillColor,
        },
      });
    }
  }

  if (!mapObject.getLayer(outlineId)) {
    if (firstMarkerLayerId) {
      mapObject.addLayer(
        {
          id: outlineId,
          type: "line",
          source: sourceId,
          paint: {
            "line-color": lineColor,
            "line-width": 4,
          },
        },
        firstMarkerLayerId,
      );
    } else {
      mapObject.addLayer({
        id: outlineId,
        type: "line",
        source: sourceId,
        paint: {
          "line-color": lineColor,
          "line-width": 4,
        },
      });
    }
  }

  if (!mapObject.getLayer(centerId)) {
    if (firstMarkerLayerId) {
      mapObject.addLayer(
        {
          id: centerId,
          type: "circle",
          source: centerSourceId,
          paint: {
            "circle-radius": config.centerRadius || 6,
            "circle-color": centerColor,
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2,
          },
        },
        firstMarkerLayerId,
      );
    } else {
      mapObject.addLayer({
        id: centerId,
        type: "circle",
        source: centerSourceId,
        paint: {
          "circle-radius": config.centerRadius || 6,
          "circle-color": centerColor,
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2,
        },
      });
    }
  }

  if (orbitDetails.alt !== undefined && orbitDetails.radius !== undefined) {
    const labelText = `ALTITUDE: ${Math.round(orbitDetails.alt)}m\nRADIUS: ${Math.round(Math.abs(orbitDetails.radius))}m`;

    const metersPerDegreeLat = 111320;
    const radiusInDegrees = Math.abs(orbitDetails.radius) / metersPerDegreeLat;
    const offsetMeters = 30;
    const offsetLat = offsetMeters / metersPerDegreeLat;
    const labelLat = orbitDetails.lat + radiusInDegrees + offsetLat;

    const currentZoom = mapObject.getZoom();
    const textWidthPixels = 50;
    const textHeightPixels = 15;
    const paddingPixels = 1;
    const rectangleWidthMeters = pixelsToMeters(
      textWidthPixels + paddingPixels * 2,
      currentZoom,
      labelLat,
    );
    const rectangleHeightMeters = pixelsToMeters(
      textHeightPixels + paddingPixels * 2,
      currentZoom,
      labelLat,
    );
    const rectangleCenterLat =
      labelLat + rectangleHeightMeters / 2 / metersPerDegreeLat;
    const rectanglePolygon = createRectanglePolygon(
      { lon: orbitDetails.lon, lat: rectangleCenterLat },
      rectangleWidthMeters,
      rectangleHeightMeters,
    );

    const rectangleData: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [rectanglePolygon],
    };

    const labelPointData: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            text: labelText,
          },
          geometry: {
            type: "Point",
            coordinates: [orbitDetails.lon, labelLat],
          },
        },
      ],
    };

    if (shouldUpdateDataLabels) {
      if (mapObject.getLayer(dataLabelId)) {
        mapObject.removeLayer(dataLabelId);
      }
      if (mapObject.getLayer(dataLabelBackgroundId)) {
        mapObject.removeLayer(dataLabelBackgroundId);
      }
      if (mapObject.getSource(dataLabelSourceId)) {
        mapObject.removeSource(dataLabelSourceId);
      }
      if (mapObject.getSource(dataLabelBackgroundSourceId)) {
        mapObject.removeSource(dataLabelBackgroundSourceId);
      }
    }

    const backgroundSource = mapObject.getSource(
      dataLabelBackgroundSourceId,
    ) as maplibregl.GeoJSONSource;
    const labelSource = mapObject.getSource(
      dataLabelSourceId,
    ) as maplibregl.GeoJSONSource;

    if (backgroundSource) {
      backgroundSource.setData(rectangleData);
    } else {
      mapObject.addSource(dataLabelBackgroundSourceId, {
        type: "geojson",
        data: rectangleData,
      });
    }

    if (labelSource) {
      labelSource.setData(labelPointData);
    } else {
      mapObject.addSource(dataLabelSourceId, {
        type: "geojson",
        data: labelPointData,
      });
    }

    const styleForLabels = mapObject.getStyle();
    const allLayersForLabels = styleForLabels.layers || [];
    let firstMarkerLayerIdForLabels: string | null = null;

    for (const layer of allLayersForLabels) {
      if (
        layer.id.startsWith("lookout-layer-") ||
        layer.id.startsWith("touch-target-") ||
        layer.id.startsWith("lookout-circle-layer-")
      ) {
        firstMarkerLayerIdForLabels = layer.id;
        break;
      }
    }

    if (!mapObject.getLayer(dataLabelBackgroundId)) {
      if (firstMarkerLayerIdForLabels) {
        mapObject.addLayer(
          {
            id: dataLabelBackgroundId,
            type: "fill",
            source: dataLabelBackgroundSourceId,
            minzoom: 14,
            maxzoom: 18,
            paint: {
              "fill-color": "#00F7CE6B",
              "fill-antialias": true,
            },
          },
          firstMarkerLayerIdForLabels,
        );
      } else {
        mapObject.addLayer({
          id: dataLabelBackgroundId,
          type: "fill",
          source: dataLabelBackgroundSourceId,
          minzoom: 14,
          maxzoom: 18,
          paint: {
            "fill-color": "#00F7CE6B",
            "fill-antialias": true,
          },
        });
      }
    }

    if (!mapObject.getLayer(dataLabelId)) {
      if (firstMarkerLayerIdForLabels) {
        mapObject.addLayer(
          {
            id: dataLabelId,
            type: "symbol",
            source: dataLabelSourceId,
            minzoom: 14,
            maxzoom: 18,
            layout: {
              "text-field": ["get", "text"],
              "text-font": ["Roboto Bold"],
              "text-size": 14,
              "text-anchor": "bottom",
              "text-allow-overlap": true,
              "text-justify": "center",
            },
            paint: {
              "text-color": "#FFFFFF",
              "text-halo-color": "#000000",
              "text-halo-width": 2,
            },
          },
          firstMarkerLayerIdForLabels,
        );
      } else {
        mapObject.addLayer({
          id: dataLabelId,
          type: "symbol",
          source: dataLabelSourceId,
          minzoom: 14,
          maxzoom: 18,
          layout: {
            "text-field": ["get", "text"],
            "text-font": ["Roboto Bold"],
            "text-size": 14,
            "text-anchor": "bottom",
            "text-allow-overlap": true,
            "text-justify": "center",
          },
          paint: {
            "text-color": "#FFFFFF",
            "text-halo-color": "#000000",
            "text-halo-width": 2,
          },
        });
      }
    }

    if (mapObject.getLayer(dataLabelBackgroundId)) {
      mapObject.moveLayer(dataLabelBackgroundId);
    }
    if (mapObject.getLayer(dataLabelId)) {
      mapObject.moveLayer(dataLabelId);
    }
  }
};

export const updateOrbitDataLabelSize = (
  mapObject: maplibregl.Map,
  prefix: string,
) => {
  if (!mapObject) {
    return;
  }

  const dataLabelSourceId = `${prefix}-data-label-source`;
  const dataLabelBackgroundSourceId = `${prefix}-data-label-background-source`;
  const labelSource = mapObject.getSource(
    dataLabelSourceId,
  ) as maplibregl.GeoJSONSource;
  const backgroundSource = mapObject.getSource(
    dataLabelBackgroundSourceId,
  ) as maplibregl.GeoJSONSource;

  if (!labelSource || !backgroundSource) {
    return;
  }

  const labelData = labelSource._data as GeoJSON.FeatureCollection | undefined;
  if (!labelData || labelData.features.length === 0) {
    return;
  }

  const labelPoint = labelData.features[0].geometry as GeoJSON.Point;
  if (!labelPoint || !labelPoint.coordinates) {
    return;
  }

  const [lon, lat] = labelPoint.coordinates as [number, number];
  const currentZoom = mapObject.getZoom();
  const metersPerDegreeLat = 111320;

  const textWidthPixels = 50;
  const textHeightPixels = 15;
  const paddingPixels = 1;
  const rectangleWidthMeters = pixelsToMeters(
    textWidthPixels + paddingPixels * 2,
    currentZoom,
    lat,
  );
  const rectangleHeightMeters = pixelsToMeters(
    textHeightPixels + paddingPixels * 2,
    currentZoom,
    lat,
  );
  const rectangleCenterLat =
    lat + rectangleHeightMeters / 2 / metersPerDegreeLat;
  const rectanglePolygon = createRectanglePolygon(
    { lon, lat: rectangleCenterLat },
    rectangleWidthMeters,
    rectangleHeightMeters,
  );

  const rectangleData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [rectanglePolygon],
  };

  backgroundSource.setData(rectangleData);
};

export const createGeofenceLayerWithPrefix = (
  geofenceDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  config: LayerConfig,
) => {
  if (!mapObject || !geofenceDetails || !config.isMapLoaded) {
    return;
  }

  const { prefix } = config;
  const sourceId = `${prefix}-source`;
  const centerSourceId = `${prefix}-center-source`;
  const layerId = `${prefix}-layer`;
  const outlineId = `${prefix}-outline`;
  const centerId = `${prefix}-center-layer`;

  const existingSource = mapObject.getSource(
    sourceId,
  ) as maplibregl.GeoJSONSource;
  const existingCenterSource = mapObject.getSource(
    centerSourceId,
  ) as maplibregl.GeoJSONSource;

  const circlePolygonData = createCirclePolygon(
    { lon: geofenceDetails.lon, lat: geofenceDetails.lat },
    geofenceDetails.radius,
  );
  const circleGeometry = circlePolygonData.geometry;

  const geofenceData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: circleGeometry,
      },
    ],
  };
  const geofenceCenterData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Point",
          coordinates: [geofenceDetails.lon, geofenceDetails.lat],
        },
      },
    ],
  };

  if (existingSource) {
    existingSource.setData(geofenceData);
  } else {
    mapObject.addSource(sourceId, {
      type: "geojson",
      data: geofenceData,
    });
  }

  if (existingCenterSource) {
    existingCenterSource.setData(geofenceCenterData);
  } else {
    mapObject.addSource(centerSourceId, {
      type: "geojson",
      data: geofenceCenterData,
    });
  }

  const fillColor = config.hasErrors
    ? config.errorFillColor || "#FF7FC44D"
    : config.normalFillColor || "#FF6B6B59";
  const lineColor = config.hasErrors
    ? config.errorOutlineColor || "#FF7FC4"
    : config.normalOutlineColor || "#FF6B6B";

  if (!mapObject.getLayer(layerId)) {
    mapObject.addLayer({
      id: layerId,
      type: "fill",
      source: sourceId,
      paint: {
        "fill-color": fillColor,
      },
    });
  }

  if (!mapObject.getLayer(outlineId)) {
    mapObject.addLayer({
      id: outlineId,
      type: "line",
      source: sourceId,
      paint: {
        "line-color": lineColor,
        "line-width": 2,
      },
    });
  }

  if (!mapObject.getLayer(centerId)) {
    mapObject.addLayer({
      id: centerId,
      type: "circle",
      source: centerSourceId,
      paint: {
        "circle-radius": config.centerRadius || 4,
        "circle-color": lineColor,
        "circle-stroke-color": "#FFFFFF",
        "circle-stroke-width": 2,
      },
    });
  }
};

export const createOrbitLayer = (
  orbitDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  hasErrors?: boolean,
  isMapLoaded?: boolean,
  errorFillColor?: string,
  errorOutlineColor?: string,
  normalFillColor?: string,
  normalOutlineColor?: string,
) => {
  createOrbitLayerWithPrefix(orbitDetails, mapObject, {
    prefix: "orbit",
    hasErrors,
    isMapLoaded,
    errorFillColor,
    errorOutlineColor,
    normalFillColor,
    normalOutlineColor,
    centerColor: "#EB5D5D50",
    centerRadius: 6,
  });
};

export const createEditOrbitLayer = (
  orbitDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  hasErrors?: boolean,
) => {
  createOrbitLayerWithPrefix(orbitDetails, mapObject, {
    prefix: "edit-orbit",
    hasErrors,
    isMapLoaded: true,
    errorFillColor: "#FF7FC44D",
    errorOutlineColor: "#FF7FC4",
    normalFillColor: "#01A29D59",
    normalOutlineColor: "#1E7A76FF",
    centerColor: "#EB5D5D50",
    centerRadius: 6,
  });
};

export const createGeofenceLayer = (
  geofenceDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  hasErrors?: boolean,
  isMapLoaded?: boolean,
  errorFillColor?: string,
  errorOutlineColor?: string,
  normalFillColor?: string,
  normalOutlineColor?: string,
) => {
  createGeofenceLayerWithPrefix(geofenceDetails, mapObject, {
    prefix: "geofence",
    hasErrors,
    isMapLoaded,
    errorFillColor,
    errorOutlineColor,
    normalFillColor,
    normalOutlineColor,
    centerRadius: 4,
  });
};

export const createEditGeofenceLayer = (
  geofenceDetails: { [key: string]: number },
  mapObject: maplibregl.Map,
  hasErrors?: boolean,
) => {
  createGeofenceLayerWithPrefix(geofenceDetails, mapObject, {
    prefix: "edit-geofence",
    hasErrors,
    isMapLoaded: true,
    errorFillColor: "#FF7FC44D",
    errorOutlineColor: "#FF7FC4",
    normalFillColor: "#FF6B6B59",
    normalOutlineColor: "#FF6B6B",
    centerRadius: 4,
  });
};

export const removeEditLayers = (
  mapRef: maplibregl.Map,
  featureType?: "orbit" | "geofence",
) => {
  if (!mapRef) return;

  if (!featureType || featureType === "orbit") {
    if (mapRef.getLayer("edit-orbit-layer"))
      mapRef.removeLayer("edit-orbit-layer");
    if (mapRef.getLayer("edit-orbit-outline"))
      mapRef.removeLayer("edit-orbit-outline");
    if (mapRef.getLayer("edit-orbit-center-layer"))
      mapRef.removeLayer("edit-orbit-center-layer");
    if (mapRef.getLayer("edit-orbit-data-label"))
      mapRef.removeLayer("edit-orbit-data-label");
    if (mapRef.getLayer("edit-orbit-data-label-background"))
      mapRef.removeLayer("edit-orbit-data-label-background");
    if (mapRef.getSource("edit-orbit-source"))
      mapRef.removeSource("edit-orbit-source");
    if (mapRef.getSource("edit-orbit-center-source"))
      mapRef.removeSource("edit-orbit-center-source");
    if (mapRef.getSource("edit-orbit-data-label-source"))
      mapRef.removeSource("edit-orbit-data-label-source");
    if (mapRef.getSource("edit-orbit-data-label-background-source"))
      mapRef.removeSource("edit-orbit-data-label-background-source");
  }

  if (!featureType || featureType === "geofence") {
    if (mapRef.getLayer("edit-geofence-layer"))
      mapRef.removeLayer("edit-geofence-layer");
    if (mapRef.getLayer("edit-geofence-outline"))
      mapRef.removeLayer("edit-geofence-outline");
    if (mapRef.getLayer("edit-geofence-center-layer"))
      mapRef.removeLayer("edit-geofence-center-layer");
    if (mapRef.getSource("edit-geofence-source"))
      mapRef.removeSource("edit-geofence-source");
    if (mapRef.getSource("edit-geofence-center-source"))
      mapRef.removeSource("edit-geofence-center-source");
  }
};
