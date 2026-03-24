import type { Map as MaplibreMap } from "maplibre-gl";
import maplibregl from "maplibre-gl";
import store from "../../../store";
import { setAppState } from "../../../store/appDataSlice";
import {
  updateOrbitLayer,
  updateGeofenceLayer,
  updateEditOrbitLayer,
  updateEditGeofenceLayer,
} from "./missionLayersUtils";
import {
  createOrbitLayerWithPrefix,
  createGeofenceLayerWithPrefix,
} from "./layers/missionLayers";
import { calculateDistance } from "../../../utils/geometryUtils";
import { reorderAllMarkerLayers } from "./mapMarkers";

export const removeFovLayers = (
  agentId: string,
  mapRef: MaplibreMap | null,
) => {
  if (!mapRef) return;

  const sourceId = `${agentId}-fov-source`;

  const existingLayers = mapRef.getStyle().layers || [];
  existingLayers.forEach((layer) => {
    const layerId = layer.id;
    if (layerId.startsWith(`${agentId}-fov-`)) {
      if (mapRef.getLayer(layerId)) {
        mapRef.removeLayer(layerId);
      }
    }
  });

  if (mapRef.getSource(sourceId)) {
    mapRef.removeSource(sourceId);
  }
};

export const removeCameraFovLayer = (
  agentId: string,
  mapObject: maplibregl.Map,
) => {
  if (!mapObject) return;

  const existingLayers = mapObject.getStyle().layers || [];
  const cameraFovLayers = existingLayers.filter(
    (layer) => layer.id && layer.id.includes(`camera-fov-${agentId}`),
  );

  cameraFovLayers.forEach((layer) => {
    if (mapObject.getLayer(layer.id)) {
      mapObject.removeLayer(layer.id);
    }
  });

  const allSources = Object.keys(mapObject.getStyle().sources || {});
  const cameraFovSources = allSources.filter((sourceId) =>
    sourceId.includes(`camera-fov-${agentId}`),
  );

  cameraFovSources.forEach((sourceId) => {
    if (mapObject.getSource(sourceId)) {
      mapObject.removeSource(sourceId);
    }
  });
};

export const initializeMapWithStyle = (
  container: HTMLElement,
  style: maplibregl.StyleSpecification | string,
  onLoad: (map: maplibregl.Map) => void,
) => {
  const map = new maplibregl.Map({
    container: container,
    style: style,
    center: [0, 0],
    zoom: 1,
  });

  map.touchZoomRotate.disableRotation();
  map.dragRotate.disable();
  map.keyboard.disable();

  map.on("load", () => {
    onLoad(map);
  });

  return map;
};

export const loadIcon = async (
  url: string,
  name: string,
  mapObject: maplibregl.Map,
) => {
  const image = await mapObject.loadImage(url);
  if (image.data) {
    mapObject.addImage(name, image.data);
  } else {
    console.error(`Failed to load icon: ${name}`);
  }
};

export const loadMapIcons = async (map: maplibregl.Map): Promise<void> => {
  await Promise.all([
    loadIcon("icons/agent-icon.png", "agent-uav-icon", map),
    loadIcon("icons/agent-mr-icon.png", "agent-mr-icon", map),
    loadIcon("icons/orbit-center-icon.png", "orbit-center", map),
    loadIcon("icons/c-unknown-uav-icon.png", "unknown-uav-icon", map),
    loadIcon(
      "icons/c-unknown-external-uav-icon.png",
      "unknown-external-uav-icon",
      map,
    ),
    loadIcon("icons/c-hostile-uav-icon.png", "hostile-uav-icon", map),
    loadIcon("icons/agent-offline-icon.png", "agent-uav-offline-icon", map),
    loadIcon("icons/agent-mr-offline-icon.png", "agent-mr-offline-icon", map),
    loadIcon(
      "icons/c-approached-detection-icon.png",
      "approached-detection-icon",
      map,
    ),
    loadIcon(
      "icons/selected-detection-icon.png",
      "selected-detection-icon",
      map,
    ),
  ]);
};

export const zoomToObject = (
  mapObject: maplibregl.Map | null,
  coordinates: [number, number],
  zoom: number = 12,
) => {
  if (!mapObject) return;

  mapObject.flyTo({
    center: coordinates,
    zoom: zoom,
    essential: true,
  });
};

export const createOnlineMapStyle = (): maplibregl.StyleSpecification => {
  const onlineGlyphs =
    "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=0Aqub9Z0C9UgiNKgHWHo";

  return {
    version: 8,
    sources: {
      basemap: {
        type: "raster",
        tiles: [
          "https://api.maptiler.com/tiles/satellite/{z}/{x}/{y}.jpg?key=0Aqub9Z0C9UgiNKgHWHo",
        ],
        tileSize: 256,
        minzoom: 0,
      },
    },
    layers: [
      {
        id: "basemap",
        type: "raster",
        source: "basemap",
        paint: {
          "raster-opacity": 1,
          "raster-brightness-min": 0,
          "raster-brightness-max": 1,
          "raster-contrast": 0,
        },
      },
    ],
    glyphs: onlineGlyphs,
  } as maplibregl.StyleSpecification;
};

export const createOfflineMapStyle = (): maplibregl.StyleSpecification => {
  const offlineGlyphs = "/glyphs/{fontstack}/{range}.pbf";

  return {
    version: 8,
    sources: {
      basemap: {
        type: "raster",
        tiles: ["http://localhost:3001/mbtiles/{z}/{x}/{y}.png"],
        tileSize: 256,
        minzoom: 0,
        maxzoom: process.env.REACT_APP_MAX_ZOOM
          ? parseInt(process.env.REACT_APP_MAX_ZOOM)
          : 14,
      },
    },
    layers: [
      {
        id: "basemap",
        type: "raster",
        source: "basemap",
        paint: {
          "raster-opacity": 1,
          "raster-brightness-min": 0.3,
          "raster-brightness-max": 1.0,
          "raster-contrast": 0.3,
        },
      },
    ],
    glyphs: offlineGlyphs,
  } as maplibregl.StyleSpecification;
};

export const checkTileServer = async (
  tileServerUrl: string,
): Promise<boolean> => {
  try {
    const response = await fetch(tileServerUrl);
    return response.ok;
  } catch {
    return false;
  }
};

export const setupCurrentLocationLayer = (map: maplibregl.Map): void => {
  const geojsonData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Point",
          coordinates: [0, 0],
        },
      },
    ],
  };

  if (!map.getSource("current-location")) {
    map.addSource("current-location", {
      type: "geojson",
      data: geojsonData,
    });
    map.addLayer({
      id: "circle-layer-2",
      type: "circle",
      source: "current-location",
      paint: {
        "circle-radius": 16,
        "circle-color": "transparent",
        "circle-stroke-width": 12,
        "circle-stroke-color": "#05B8FFFF",
        "circle-stroke-opacity": 0.4,
      },
    });
    map.addLayer({
      id: "circle-layer-1",
      type: "circle",
      source: "current-location",
      paint: {
        "circle-radius": 8,
        "circle-color": "#00F0FF",
        "circle-opacity": 0.7,
      },
    });
  }
};

export interface PositionData {
  latitude: number;
  longitude: number;
  altitude: number;
}

export const createPositionGeojson = (
  longitude: number,
  latitude: number,
): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Point",
        coordinates: [longitude, latitude],
      },
    },
  ],
});

export const updateCurrentLocation = (
  map: maplibregl.Map,
  position: PositionData,
  shouldZoom: boolean = false,
) => {
  const updatedGeojson = createPositionGeojson(
    position.longitude,
    position.latitude,
  );

  const source = map.getSource("current-location");
  if (source) {
    (source as maplibregl.GeoJSONSource).setData(updatedGeojson);
  }

  if (shouldZoom) {
    zoomToObject(map, [position.longitude, position.latitude]);
  }
};

export const setupGeolocationWatcher = (
  map: maplibregl.Map,
  onSuccess: (position: PositionData) => void,
  onError: () => void,
) => {
  const isUsingNavigatorPosition = process.env.REACT_APP_IS_SIM !== "true";

  let lastKnownPosition: PositionData | null = null;
  const POSITION_THRESHOLD_METERS = 50;

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number => {
    const R = 6371e3;
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  };

  const shouldFlyToPosition = (newPosition: PositionData): boolean => {
    if (!lastKnownPosition) {
      return true;
    }

    const distance = calculateDistance(
      lastKnownPosition.latitude,
      lastKnownPosition.longitude,
      newPosition.latitude,
      newPosition.longitude,
    );

    return distance > POSITION_THRESHOLD_METERS;
  };

  if (navigator.geolocation) {
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const defaultPosition = store.getState().appData.appState
          .defaultPosition as unknown as PositionData;

        const { latitude, longitude, altitude } = isUsingNavigatorPosition
          ? {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              altitude: position.coords.altitude ?? 0,
            }
          : defaultPosition;

        const updatedGeojson = createPositionGeojson(longitude, latitude);

        const source = map.getSource("current-location");
        if (source) {
          (source as maplibregl.GeoJSONSource).setData(updatedGeojson);
        }

        store.dispatch(
          setAppState({
            currentPosition: { latitude, longitude, altitude },
          }),
        );

        const activeAgents = store.getState().swarmData.activeNodes;
        const zoomedToSwarm = store.getState().appData.appState.zoomedToSwarm;

        if (
          (!activeAgents || activeAgents.length === 0) &&
          !zoomedToSwarm &&
          shouldFlyToPosition({ latitude, longitude, altitude })
        ) {
          zoomToObject(map, [longitude, latitude]);
        }

        lastKnownPosition = { latitude, longitude, altitude };

        onSuccess({ latitude, longitude, altitude });
      },
      () => {
        const activeAgents = store.getState().swarmData.activeNodes;

        if (!activeAgents || activeAgents.length === 0) {
          const currentPosition = store.getState().appData.appState
            .defaultPosition as unknown as PositionData;
          if (currentPosition) {
            const updatedGeojson = createPositionGeojson(
              currentPosition.longitude,
              currentPosition.latitude,
            );

            const source = map.getSource("current-location");
            if (source) {
              (source as maplibregl.GeoJSONSource).setData(updatedGeojson);
            }

            store.dispatch(
              setAppState({
                currentPosition: {
                  latitude: currentPosition.latitude,
                  longitude: currentPosition.longitude,
                  altitude: currentPosition.altitude || 0,
                },
              }),
            );

            zoomToObject(map, [
              currentPosition.longitude,
              currentPosition.latitude,
            ]);
          }
        }
        onError();
      },
      {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 0,
      },
    );

    return () => {
      if (watchId) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  } else {
    const defaultPosition = store.getState().appData.appState
      .defaultPosition as unknown as PositionData;
    if (defaultPosition) {
      const updatedGeojson = createPositionGeojson(
        defaultPosition.longitude,
        defaultPosition.latitude,
      );

      const source = map.getSource("current-location");
      if (source) {
        (source as maplibregl.GeoJSONSource).setData(updatedGeojson);
      }

      store.dispatch(
        setAppState({
          currentPosition: {
            latitude: defaultPosition.latitude,
            longitude: defaultPosition.longitude,
            altitude: defaultPosition.altitude || 0,
          },
        }),
      );

      zoomToObject(map, [defaultPosition.longitude, defaultPosition.latitude]);
    }
  }
};

export interface MissionLayerData {
  orbitLayer?: {
    lat: number;
    lon: number;
    radius: number;
    alt: number;
  };
  geofenceLayer?: {
    lat: number;
    lon: number;
    radius: number;
    alt: number;
  };
  editOrbit?: {
    lat: number;
    lon: number;
    radius: number;
    alt: number;
  };
  editGeofence?: {
    lat: number;
    lon: number;
    radius: number;
    alt: number;
  };
}

export const safeUpdateOrbitLayer = (
  mapObject: maplibregl.Map,
  orbitLayer: MissionLayerData["orbitLayer"],
  geofenceLayer: MissionLayerData["geofenceLayer"],
) => {
  if (
    orbitLayer &&
    orbitLayer.lat &&
    orbitLayer.lon &&
    orbitLayer.radius &&
    orbitLayer.alt
  ) {
    updateOrbitLayer(mapObject, orbitLayer, geofenceLayer || null, true);
  }
  if (
    geofenceLayer &&
    geofenceLayer.lat &&
    geofenceLayer.lon &&
    geofenceLayer.radius &&
    geofenceLayer.alt
  ) {
    updateGeofenceLayer(mapObject);
  }
};

export const removeOrbitLayers = (mapObject: maplibregl.Map | null) => {
  if (!mapObject) {
    return;
  }

  const orbitLayers = [
    "orbit-layer",
    "orbit-outline",
    "orbit-center-layer",
    "orbit-data-label",
    "orbit-data-label-background",
  ];
  const orbitSources = [
    "orbit-source",
    "orbit-center-source",
    "orbit-data-label-source",
    "orbit-data-label-background-source",
  ];

  orbitLayers.forEach((layerId) => {
    if (mapObject.getLayer(layerId)) {
      try {
        mapObject.removeLayer(layerId);
      } catch (error) {
        console.warn(`Error removing layer ${layerId}:`, error);
      }
    }
  });

  orbitSources.forEach((sourceId) => {
    if (mapObject.getSource(sourceId)) {
      try {
        mapObject.removeSource(sourceId);
      } catch (error) {
        console.warn(`Error removing source ${sourceId}:`, error);
      }
    }
  });
};

export const removeGeofenceLayers = (mapObject: maplibregl.Map | null) => {
  if (!mapObject) {
    return;
  }

  const geofenceLayers = ["geofence-layer", "geofence-outline"];
  const geofenceSources = ["geofence-source"];

  geofenceLayers.forEach((layerId) => {
    if (mapObject.getLayer(layerId)) {
      try {
        mapObject.removeLayer(layerId);
      } catch (error) {
        console.warn(`Error removing layer ${layerId}:`, error);
      }
    }
  });

  geofenceSources.forEach((sourceId) => {
    if (mapObject.getSource(sourceId)) {
      try {
        mapObject.removeSource(sourceId);
      } catch (error) {
        console.warn(`Error removing source ${sourceId}:`, error);
      }
    }
  });
};

export const handleMissionLayerUpdates = (
  mapObject: maplibregl.Map,
  missionData: MissionLayerData,
  missionStatus: string,
  isMapLoaded: boolean,
) => {
  if (!isMapLoaded || !mapObject) return;

  const { orbitLayer, geofenceLayer, editOrbit, editGeofence } = missionData;
  const isMissionMode = store.getState().appData.appState.isMissionMode;
  const isSwarmMode = store.getState().appData.appState.isSwarmMode;

  if (!isSwarmMode && !isMissionMode) {
    handleIndividualAgentMissionLayers(mapObject, isMapLoaded);
    return;
  }

  if (isSwarmMode && !isMissionMode) {
    if (
      orbitLayer &&
      orbitLayer.lat &&
      orbitLayer.lon &&
      orbitLayer.radius &&
      orbitLayer.alt
    ) {
      updateOrbitLayer(
        mapObject,
        orbitLayer,
        geofenceLayer || null,
        isMapLoaded,
      );
    }

    if (
      geofenceLayer &&
      geofenceLayer.lat &&
      geofenceLayer.lon &&
      geofenceLayer.radius &&
      geofenceLayer.alt
    ) {
      updateGeofenceLayer(mapObject);
    }
    return;
  }

  if (isMissionMode) {
    if (missionStatus === "edit") {
      if (
        editOrbit &&
        editOrbit.lat &&
        editOrbit.lon &&
        editOrbit.radius &&
        editOrbit.alt
      ) {
        updateEditOrbitLayer(mapObject);
      }
      if (
        editGeofence &&
        editGeofence.lat &&
        editGeofence.lon &&
        editGeofence.radius &&
        editGeofence.alt
      ) {
        updateEditGeofenceLayer(mapObject);
      }
    } else {
      if (
        orbitLayer &&
        orbitLayer.lat &&
        orbitLayer.lon &&
        orbitLayer.radius &&
        orbitLayer.alt
      ) {
        updateOrbitLayer(
          mapObject,
          orbitLayer,
          geofenceLayer || null,
          isMapLoaded,
        );
      }

      if (
        geofenceLayer &&
        geofenceLayer.lat &&
        geofenceLayer.lon &&
        geofenceLayer.radius &&
        geofenceLayer.alt
      ) {
        updateGeofenceLayer(mapObject);
      }
    }

    if (missionStatus === "inactive" || !missionStatus) {
      if (mapObject.getLayer("orbit-layer") && !orbitLayer) {
        removeOrbitLayers(mapObject);
      }
      if (mapObject.getLayer("geofence-layer") && !geofenceLayer) {
        removeGeofenceLayers(mapObject);
      }
    }
  }
};

export const handleAgentPositionUpdates = (
  mapRef: maplibregl.Map | null,
  agentsData: Record<string, unknown>,
  isMapLoaded: boolean,
) => {
  if (!isMapLoaded || !mapRef) return;

  const activeAgents = store.getState().swarmData.activeNodes;
  const zoomedToSwarm = store.getState().appData.appState.zoomedToSwarm;
  const currentPosition = store.getState().appData.appState.currentPosition;

  if (activeAgents && activeAgents.length > 0 && !zoomedToSwarm) {
    for (const agentId of activeAgents) {
      const agentData = agentsData[agentId];
      if (
        agentData &&
        typeof agentData === "object" &&
        "global_position" in agentData
      ) {
        const position = agentData.global_position as {
          lat: number;
          lon: number;
          alt?: number;
        };

        if (position && position.lat && position.lon) {
          const latitude = position.lat;
          const longitude = position.lon;
          const altitude = position.alt || 0;

          const hasValidCurrentPosition =
            currentPosition &&
            typeof currentPosition === "object" &&
            "latitude" in currentPosition &&
            "longitude" in currentPosition &&
            (currentPosition as unknown as PositionData).latitude !== 0 &&
            (currentPosition as unknown as PositionData).longitude !== 0;

          let shouldUpdatePosition = false;

          if (hasValidCurrentPosition) {
            const currentPos = currentPosition as unknown as PositionData;
            const distance = calculateDistance(
              [currentPos.longitude, currentPos.latitude],
              [longitude, latitude],
            );

            shouldUpdatePosition = distance > 10000;
          } else {
            shouldUpdatePosition = true;
          }

          if (shouldUpdatePosition) {
            store.dispatch(
              setAppState({
                currentPosition: { latitude, longitude, altitude },
              }),
            );

            if (mapRef) {
              const updatedGeojson: GeoJSON.FeatureCollection = {
                type: "FeatureCollection",
                features: [
                  {
                    type: "Feature",
                    properties: {},
                    geometry: {
                      type: "Point",
                      coordinates: [longitude, latitude],
                    },
                  },
                ],
              };

              const source = mapRef.getSource("current-location");
              if (source && mapRef.loaded()) {
                (source as maplibregl.GeoJSONSource).setData(updatedGeojson);
                zoomToObject(mapRef, [longitude, latitude]);
              }
            }
          }
          break;
        }
      }
    }
  }
};

export const handleIndividualAgentMissionLayers = (
  mapObject: maplibregl.Map,
  isMapLoaded: boolean,
) => {
  const { swarmData } = store.getState();
  const { activeNodes } = store.getState().swarmData;

  if (!activeNodes || activeNodes.length === 0) {
    return;
  }

  const currentOrbitLayers = new Set<string>();
  const currentGeofenceLayers = new Set<string>();

  for (const agentId of activeNodes) {
    const agentData = swarmData.agentsData[agentId];

    if (
      !agentData ||
      typeof agentData !== "object" ||
      Array.isArray(agentData)
    ) {
      continue;
    }

    const additionalFeatures =
      (
        agentData as {
          additional_features?: {
            orbit?: { lat: number; lon: number; radius: number; alt: number };
            geofence?: {
              lat: number;
              lon: number;
              radius: number;
              alt: number;
            };
          };
        }
      ).additional_features || {};

    const agentOrbitData = additionalFeatures.orbit as
      | {
          lat: number;
          lon: number;
          radius: number;
          alt: number;
        }
      | null
      | undefined;

    const agentGeofenceData = additionalFeatures.geofence as
      | {
          lat: number;
          lon: number;
          radius: number;
          alt: number;
        }
      | null
      | undefined;

    if (
      agentOrbitData &&
      agentOrbitData.lat &&
      agentOrbitData.lon &&
      agentOrbitData.radius &&
      agentOrbitData.alt
    ) {
      currentOrbitLayers.add(agentId);
      createIndividualAgentOrbitLayer(
        mapObject,
        agentId,
        agentOrbitData,
        isMapLoaded,
      );
    }

    if (
      agentGeofenceData &&
      agentGeofenceData.lat &&
      agentGeofenceData.lon &&
      agentGeofenceData.radius &&
      agentGeofenceData.alt
    ) {
      currentGeofenceLayers.add(agentId);
      createIndividualAgentGeofenceLayer(
        mapObject,
        agentId,
        agentGeofenceData,
        isMapLoaded,
      );
    }
  }

  const allAgentsWithLayers = new Set([
    ...currentOrbitLayers,
    ...currentGeofenceLayers,
    ...activeNodes.filter(
      (agentId) =>
        mapObject.getLayer(`${agentId}-orbit-layer`) ||
        mapObject.getLayer(`${agentId}-geofence-layer`),
    ),
  ]);

  for (const agentId of allAgentsWithLayers) {
    const hasOrbitData = currentOrbitLayers.has(agentId);
    const hasGeofenceData = currentGeofenceLayers.has(agentId);
    const hasOrbitLayer = mapObject.getLayer(`${agentId}-orbit-layer`);
    const hasGeofenceLayer = mapObject.getLayer(`${agentId}-geofence-layer`);

    if (!hasOrbitData && !hasGeofenceData) {
      clearIndividualAgentLayersForAgent(mapObject, agentId);
    } else if (!hasOrbitData && hasOrbitLayer) {
      clearIndividualAgentOrbitLayersForAgent(mapObject, agentId);
    } else if (!hasGeofenceData && hasGeofenceLayer) {
      clearIndividualAgentGeofenceLayersForAgent(mapObject, agentId);
    }
  }

  reorderAllMarkerLayers(mapObject);
};

export const clearIndividualAgentLayers = (mapObject: maplibregl.Map) => {
  /**
   */
  const { activeNodes } = store.getState().swarmData;

  if (!activeNodes || activeNodes.length === 0) {
    return;
  }

  for (const agentId of activeNodes) {
    clearIndividualAgentLayersForAgent(mapObject, agentId);
  }
};

export const clearIndividualAgentLayersForAgent = (
  mapObject: maplibregl.Map,
  agentId: string,
) => {
  clearIndividualAgentOrbitLayersForAgent(mapObject, agentId);
  clearIndividualAgentGeofenceLayersForAgent(mapObject, agentId);
};

export const clearIndividualAgentOrbitLayersForAgent = (
  mapObject: maplibregl.Map,
  agentId: string,
) => {
  const orbitLayers = [
    `${agentId}-orbit-layer`,
    `${agentId}-orbit-outline`,
    `${agentId}-orbit-center-layer`,
    `${agentId}-orbit-data-label`,
    `${agentId}-orbit-data-label-background`,
  ];
  const orbitSources = [
    `${agentId}-orbit-source`,
    `${agentId}-orbit-center-source`,
    `${agentId}-orbit-data-label-source`,
    `${agentId}-orbit-data-label-background-source`,
  ];

  orbitLayers.forEach((layerId) => {
    if (mapObject.getLayer(layerId)) {
      try {
        mapObject.removeLayer(layerId);
      } catch (error) {
        console.warn(`Error removing layer ${layerId}:`, error);
      }
    }
  });

  orbitSources.forEach((sourceId) => {
    if (mapObject.getSource(sourceId)) {
      try {
        mapObject.removeSource(sourceId);
      } catch (error) {
        console.warn(`Error removing source ${sourceId}:`, error);
      }
    }
  });
};

export const clearIndividualAgentGeofenceLayersForAgent = (
  mapObject: maplibregl.Map,
  agentId: string,
) => {
  const geofenceLayers = [
    `${agentId}-geofence-layer`,
    `${agentId}-geofence-outline`,
  ];
  const geofenceSources = [`${agentId}-geofence-source`];

  geofenceLayers.forEach((layerId) => {
    if (mapObject.getLayer(layerId)) {
      try {
        mapObject.removeLayer(layerId);
      } catch (error) {
        console.warn(`Error removing layer ${layerId}:`, error);
      }
    }
  });

  geofenceSources.forEach((sourceId) => {
    if (mapObject.getSource(sourceId)) {
      try {
        mapObject.removeSource(sourceId);
      } catch (error) {
        console.warn(`Error removing source ${sourceId}:`, error);
      }
    }
  });
};

export const createIndividualAgentOrbitLayer = (
  mapObject: maplibregl.Map,
  agentId: string,
  orbitDetails: { lat: number; lon: number; radius: number; alt: number },
  isMapLoaded: boolean,
) => {
  createOrbitLayerWithPrefix(orbitDetails, mapObject, {
    prefix: `${agentId}-orbit`,
    hasErrors: false,
    isMapLoaded,
    normalFillColor: "#01A29D59",
    normalOutlineColor: "#00F7CDFF",
    centerColor: "#E95B1AFF",
    centerRadius: 4,
  });
};

export const createIndividualAgentGeofenceLayer = (
  mapObject: maplibregl.Map,
  agentId: string,
  geofenceDetails: { lat: number; lon: number; radius: number; alt: number },
  isMapLoaded: boolean,
) => {
  createGeofenceLayerWithPrefix(geofenceDetails, mapObject, {
    prefix: `${agentId}-geofence`,
    hasErrors: false,
    isMapLoaded,
    normalFillColor: "#FF6B6B59",
    normalOutlineColor: "#FF6B6B",
    centerRadius: 4,
  });
};
