import React, { useEffect, useRef, useState } from "react";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { PathLayer, PolygonLayer } from "@deck.gl/layers";
import type { Layer } from "@deck.gl/core";
import type { PickingInfo } from "@deck.gl/core";
import type { MjolnirEvent } from "mjolnir.js";
import { createAllDetectionLayers } from "./layers/detection/DetectionLayer";
import type { DetectionIconMapTransform } from "./layers/detection/detectionIconAngle";

import maplibregl from "maplibre-gl";
import { useSelector } from "react-redux";
import { RootState } from "../../../../store";
import type { SwarmAgentsDataType, AgentPathData } from "../../../../types";
import { store } from "../../../../store";
import * as turf from "@turf/turf";
import { setAppState } from "../../../../store/appDataSlice";
import { measureLatencyIfNew } from "./animation-test";
import { updateMarkerScanning } from "../../../../store/mapMarkersSlice";
import { moduleRegistry } from "../../../../utils/moduleRegistry";
import {
  layerManagerUtils,
  LAYER_TYPES,
} from "../../../../utils/layerManagerUtils";

import {
  updateCollisionStates,
  sortLayersByPriority,
  splitPathIntoSegments,
} from "./utils";
import {
  createAgentIconLayer,
  createAgentLabelLayer,
  createAgentAltitudeBackgroundLayer,
  createAgentAltitudeTextLayer,
  createVisnavIconLayer,
  createVisnavLabelLayer,
  createVisnavSubLabelLayer,
  createVisnavStatusLabelLayer,
} from "./layers/agent";
import { createRadarFovSemicircle } from "./layers/radar";
import { LAYER_CONSTANTS } from "./layerConstants";
import { processBeamsForFOV } from "../../../../utils/processBeamsForFOV";
import { updateProcessedFOVData } from "../../../../store/swarmStoreSlice";

const createCameraFovSemicircle = (
  center: [number, number],
  yawDegrees: number,
) => {
  const numPoints = 64;
  const totalAngle = process.env.REACT_APP_CAMERA_FOV_ANGLE
    ? parseInt(process.env.REACT_APP_CAMERA_FOV_ANGLE)
    : 30;
  const halfAngle = totalAngle / 2;
  const cameraYawOffset = process.env.REACT_APP_DEFAULT_CAMERA_FOV_OFFSET
    ? parseInt(process.env.REACT_APP_DEFAULT_CAMERA_FOV_OFFSET)
    : 0;
  const cameraFovRadius = process.env.REACT_APP_MAX_CAMERA_DISTANCE
    ? parseInt(process.env.REACT_APP_MAX_CAMERA_DISTANCE)
    : 1500;
  const safeYaw = isNaN(yawDegrees) ? 0 : yawDegrees;

  const normalizedYaw = ((safeYaw % 360) + 360) % 360;
  const cameraYaw = normalizedYaw + cameraYawOffset;
  const startAngle = cameraYaw - halfAngle;
  const endAngle = cameraYaw + halfAngle;

  const points: [number, number][] = [];
  points.push(center);

  for (let i = 0; i <= numPoints; i++) {
    const angle = startAngle + ((endAngle - startAngle) * i) / numPoints;
    const bearing = angle;
    const destination = turf.destination(
      turf.point(center),
      cameraFovRadius / 1000,
      bearing,
      { units: "kilometers" },
    );
    points.push(destination.geometry.coordinates as [number, number]);
  }

  points.push(center);

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [points],
        },
      },
    ],
  };
};

interface DeckGLLayerManagerProps {
  map: maplibregl.Map | null;
  animatedPositions: Record<string, [number, number]>;
  effectiveYaws: Record<string, number>;
  animatedDetectionPositions: Record<string, [number, number]>;
  detectionIconMapTransforms: Record<string, DetectionIconMapTransform>;
  detectionExtrapolationOpacity: Record<string, number>;
  animatedVisnavPositions?: Record<string, [number, number]>;
  effectiveVisnavYaws?: Record<string, number>;
}

const DeckGLLayerManager: React.FC<DeckGLLayerManagerProps> = ({
  map,
  animatedPositions,
  effectiveYaws,
  animatedDetectionPositions,
  detectionIconMapTransforms,
  detectionExtrapolationOpacity,
  animatedVisnavPositions = {},
  effectiveVisnavYaws = {},
}) => {
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [hoveredDetection, setHoveredDetection] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(0);
  const altitudeLayerInitialized = useRef<Set<string>>(new Set());

  const persistentAgents = useRef<
    Record<
      string,
      {
        position: [number, number];
        yaw: number;
        status: string;
        altitude: number;
        lastSeen: number;
        hasCurrentData: boolean;
      }
    >
  >({});

  const isTestMode = store.getState().appData.appState.isTestMode;

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );
  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );
  const offlineAgents = useSelector(
    (state: RootState) => state.swarmData.offlineAgents || [],
  );
  const activeNodes = useSelector(
    (state: RootState) => state.swarmData.activeNodes || [],
  );
  const lastUpdateSource = useSelector(
    (state: RootState) => state.swarmData.lastUpdateSource,
  );
  const selectedDetection = useSelector(
    (state: RootState) => state.appData.appState.selectedDetection,
  );
  const layerManagement = useSelector(
    (state: RootState) => state.layerManagement,
  );

  const checkAgentHasRadar = (agentId: string): boolean => {
    const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
    if (!radarPayload) return false;
    if (radarPayload === "*") return true;
    const allowedAgents = radarPayload.split(",").map((agent) => agent.trim());
    return allowedAgents.includes(agentId);
  };

  const getStoreData = () => {
    const state = store.getState();
    return {
      agentsData: state.swarmData.agentsData,
      swarmAgents: state.swarmData.swarmAgents,
      activeNodes: state.swarmData.activeNodes,
      swarmDetections: state.swarmData.swarmDetections,
      offlineAgents: state.swarmData.offlineAgents || [],
      lastUpdateSource: state.swarmData.lastUpdateSource,
    };
  };

  const createStaticLayers = (): Layer[] => {
    const layers: Layer[] = [];
    const storeData = getStoreData();
    const now = Date.now();

    if (
      storeData.activeNodes &&
      storeData.agentsData &&
      storeData.activeNodes.length > 1
    ) {
      updateCollisionStates(storeData.agentsData, map);
    }

    if (storeData.activeNodes && storeData.agentsData) {
      storeData.activeNodes.forEach((agentId) => {
        const agentData = storeData.agentsData[agentId] as SwarmAgentsDataType;

        if (agentData && typeof agentData === "object") {
          const globalPosition = agentData.global_position as {
            lat: number;
            lon: number;
            agl?: number;
            alt?: number;
          };

          if (isTestMode && agentData.global_position_ref) {
            const refPosition = agentData.global_position_ref as {
              lat: number;
              lon: number;
              alt?: number;
              timestamp?: number;
            };

            const currentAnimatedPos = animatedPositions[agentId];
            if (currentAnimatedPos && refPosition.lat && refPosition.lon) {
              measureLatencyIfNew(
                agentId,
                refPosition,
                currentAnimatedPos,
                isTestMode as boolean,
              );
            }
          }

          if (globalPosition && globalPosition.lat && globalPosition.lon) {
            persistentAgents.current[agentId] = {
              position: [globalPosition.lon, globalPosition.lat],
              yaw: effectiveYaws[agentId] || 0,
              status: "active",
              altitude: globalPosition.alt || 0,
              lastSeen: now,
              hasCurrentData: true,
            };
          }
        }
      });
    }

    Object.keys(persistentAgents.current).forEach((agentId) => {
      if (
        !storeData.activeNodes?.includes(agentId) ||
        !storeData.agentsData?.[agentId]
      ) {
        persistentAgents.current[agentId].hasCurrentData = false;
      }
    });

    Object.entries(persistentAgents.current).forEach(
      ([agentId, agentState]) => {
        const position: [number, number] =
          animatedPositions[agentId] || agentState.position;
        const effectiveYaw = effectiveYaws[agentId] || agentState.yaw;
        const isOffline =
          storeData.offlineAgents.includes(agentId) ||
          !agentState.hasCurrentData;

        const agentData = storeData.agentsData[agentId] as SwarmAgentsDataType;
        let visnavIconWillRender = false;
        let isVisnavTracking = false;

        if (agentData && agentData.visnav_position) {
          const visnavPosData = agentData.visnav_position as {
            lat: number;
            lon: number;
            alt: number;
            timestamp: number;
          };

          const visnavStatusData = agentData.visnav_status as
            | {
                status: string;
                timestamp: number;
              }
            | string
            | undefined;

          let visnavStatus: string | null = null;
          if (visnavStatusData) {
            if (typeof visnavStatusData === "string") {
              visnavStatus = visnavStatusData;
            } else if (typeof visnavStatusData === "object") {
              visnavStatus = visnavStatusData.status;
            }
          }

          let statusColor: "green" | "yellow" | "red" | "grey" | null = null;
          if (visnavStatus === "tracking") {
            statusColor = "green";
          } else if (
            visnavStatus &&
            ["unstable", "relocalization", "uninitialized"].includes(
              visnavStatus,
            )
          ) {
            statusColor = "yellow";
          } else if (
            visnavStatus &&
            ["no image", "too low", "fail"].includes(visnavStatus)
          ) {
            statusColor = "red";
          } else if (visnavStatus === "stale" || !visnavStatus) {
            statusColor = "grey";
          }

          const visnavPosition: [number, number] = [
            visnavPosData.lon,
            visnavPosData.lat,
          ];

          const effectiveVisnavPosition =
            animatedVisnavPositions[agentId] || visnavPosition;
          const effectiveVisnavYaw =
            effectiveVisnavYaws[agentId] !== undefined
              ? effectiveVisnavYaws[agentId]
              : effectiveYaw;

          const visnavLayer = createVisnavIconLayer({
            agentId,
            position: effectiveVisnavPosition,
            yaw: effectiveVisnavYaw,
            status: statusColor,
            hasPosition: true,
          });

          if (visnavLayer) {
            layers.push(visnavLayer);
            visnavIconWillRender = true;
            isVisnavTracking = statusColor === "green";
          }

          const visnavLabelLayer = createVisnavLabelLayer({
            agentId,
            position: effectiveVisnavPosition,
            hasPosition: true,
            isTracking: statusColor === "green",
          });

          if (visnavLabelLayer) {
            layers.push(visnavLabelLayer);
          }

          const visnavSubLabelLayer = createVisnavSubLabelLayer({
            agentId,
            position: effectiveVisnavPosition,
            hasPosition: true,
            isTracking: statusColor === "green",
          });

          if (visnavSubLabelLayer) {
            layers.push(visnavSubLabelLayer);
          }

          const visnavStatusLabelLayer = createVisnavStatusLabelLayer({
            agentId,
            position: effectiveVisnavPosition,
            status: statusColor,
            statusText: visnavStatus,
            hasPosition: true,
          });

          if (visnavStatusLabelLayer) {
            layers.push(visnavStatusLabelLayer);
          }
        }

        layers.push(
          createAgentIconLayer({
            agentId,
            position,
            yaw: effectiveYaw,
            isOffline,
            hasCurrentData: agentState.hasCurrentData,
            hasVisnavPosition: visnavIconWillRender,
            isVisnavTracking,
          }),
        );

        layers.push(
          createAgentLabelLayer({
            agentId,
            position,
            isOffline,
            hasCurrentData: agentState.hasCurrentData,
            hasVisnavPosition: visnavIconWillRender,
            isVisnavTracking,
          }),
        );

        if (agentState.hasCurrentData) {
          const fovOpacityMultiplier =
            layerManagerUtils.getAgentsWithLayer(LAYER_TYPES.BEAMS).length > 0
              ? LAYER_CONSTANTS.FOV.OPACITY_MULTIPLIER_WITH_BEAMS
              : LAYER_CONSTANTS.FOV.OPACITY_MULTIPLIER;

          const agentData = storeData.agentsData[
            agentId
          ] as SwarmAgentsDataType & {
            beams_endpoints?: {
              timestamp?: number;
              features: Array<{
                geometry: {
                  coordinates: [number, number][];
                };
                properties?: {
                  azimuth?: number;
                  elevation?: number;
                  planned_range_km?: number;
                };
              }>;
              properties?: {
                timestamp?: number;
                fov_config?: {
                  min_azimuth_deg: number;
                  max_azimuth_deg: number;
                  min_elevation_deg?: number;
                  max_elevation_deg?: number;
                  max_range_km?: number;
                };
              };
            };
          };

          const hasDynamicFovLayer = layerManagerUtils.hasLayer(
            agentId,
            LAYER_TYPES.DYNAMIC_FOV,
          );
          const hasBeamsLayer = layerManagerUtils.hasLayer(
            agentId,
            LAYER_TYPES.BEAMS,
          );

          const hasRadarPayload = checkAgentHasRadar(agentId);
          const shouldShowFov = hasDynamicFovLayer || !hasBeamsLayer;

          if (hasRadarPayload) {
            let radarFovData;
            if (hasDynamicFovLayer || hasBeamsLayer) {
              radarFovData = createRadarFovSemicircle(
                position,
                effectiveYaw,
                agentData?.beams_endpoints?.features,
                hasDynamicFovLayer || hasBeamsLayer,
                false,
                hasDynamicFovLayer
                  ? agentData?.beams_endpoints?.properties?.fov_config
                  : undefined,
              );

              if (
                (hasDynamicFovLayer || hasBeamsLayer) &&
                agentData?.beams_endpoints?.features
              ) {
                const processedFOV = processBeamsForFOV(
                  agentData.beams_endpoints.features as Parameters<
                    typeof processBeamsForFOV
                  >[0],
                  position,
                );
                if (processedFOV) {
                  store.dispatch(
                    updateProcessedFOVData({
                      agentId,
                      data: processedFOV,
                    }),
                  );
                } else {
                  store.dispatch(
                    updateProcessedFOVData({
                      agentId,
                      data: null,
                    }),
                  );
                }
              }
            } else {
              radarFovData = createRadarFovSemicircle(
                position,
                effectiveYaw,
                undefined,
                false,
                false,
                undefined,
              );
              store.dispatch(
                updateProcessedFOVData({
                  agentId,
                  data: null,
                }),
              );
            }

            if (radarFovData && shouldShowFov) {
              radarFovData.features.forEach((feature, index) => {
                layers.push(
                  new PolygonLayer({
                    id: `deckgl-agent-radar-fov-${agentId}-${index}`,
                    data: [
                      {
                        polygon: feature.geometry.coordinates[0],
                        agentId,
                        section: index,
                        opacity: feature.properties.opacity,
                      },
                    ],
                    getPolygon: (d: Record<string, unknown>) =>
                      d.polygon as [number, number][],
                    getFillColor: [
                      61,
                      185,
                      255,
                      Math.floor((feature.properties.opacity as number) * 255),
                    ],
                    filled: true,
                    stroked: false,
                  }),
                );
              });
            }

            if (shouldShowFov) {
              const fovEnvelope = (agentData as Record<string, unknown>)
                ?.fov_envelope as
                | {
                    type?: string;
                    coordinates?: [number, number][][];
                  }
                | undefined;

              if (
                fovEnvelope &&
                fovEnvelope.type === "Polygon" &&
                fovEnvelope.coordinates
              ) {
                layers.push(
                  new PolygonLayer({
                    id: `deckgl-agent-radar-fov-outline-${agentId}`,
                    data: [
                      {
                        polygon: fovEnvelope.coordinates[0],
                        agentId,
                      },
                    ],
                    getPolygon: (d: Record<string, unknown>) =>
                      d.polygon as [number, number][],
                    getLineColor: [61, 185, 255, 255],
                    getLineWidth: 2,
                    filled: false,
                    stroked: true,
                    lineWidthUnits: "pixels",
                  }),
                );
              }
            }
          }

          const cameraFovData = createCameraFovSemicircle(
            position,
            effectiveYaw,
          );
          cameraFovData.features.forEach((feature) => {
            layers.push(
              new PolygonLayer({
                id: `deckgl-agent-camera-fov-${agentId}`,
                data: [
                  {
                    polygon: feature.geometry.coordinates[0],
                    agentId,
                  },
                ],
                getPolygon: (d: Record<string, unknown>) =>
                  d.polygon as [number, number][],
                getFillColor: [
                  255,
                  255,
                  255,
                  Math.floor(102 * fovOpacityMultiplier),
                ],
                filled: true,
                stroked: false,
              }),
            );
          });

          if (
            layerManagerUtils.hasLayer(agentId, LAYER_TYPES.BEAMS) &&
            agentData?.beams_endpoints?.features
          ) {
            layers.push(
              new PathLayer({
                id: `deckgl-agent-radar-beams-${agentId}`,
                data: agentData.beams_endpoints.features,
                getPath: (d: {
                  geometry: { coordinates: [number, number][] };
                }) => d.geometry.coordinates,
                getColor: [255, 255, 0, 200],
                getWidth: 3,
                widthScale: 1,
                widthMinPixels: 1,
                widthMaxPixels: 3,
                pickable: false,
              }),
            );
          }
        }
      },
    );

    if (storeData.activeNodes && storeData.agentsData) {
      storeData.activeNodes.forEach((agentId) => {
        const agentData = storeData.agentsData[agentId] as SwarmAgentsDataType;

        if (agentData && typeof agentData === "object") {
          const agentPathData = agentData.agent_path;
          const agentPath = Array.isArray(agentPathData)
            ? (agentPathData as AgentPathData)
            : [];

          const isPathVisible = layerManagerUtils.hasLayer(
            agentId,
            LAYER_TYPES.PATHS,
          );

          if (
            isPathVisible &&
            agentPath &&
            Array.isArray(agentPath) &&
            agentPath.length > 1
          ) {
            const totalPoints = agentPath.length;
            const waypointsThreshold = 25;
            const recentThreshold = Math.max(
              0,
              totalPoints - waypointsThreshold,
            );

            const olderSegment = agentPath.slice(0, recentThreshold);
            const olderPathSegments = splitPathIntoSegments(olderSegment);

            const recentSegment = agentPath.slice(
              Math.max(0, recentThreshold - 1),
            );
            const recentPathSegments = splitPathIntoSegments(recentSegment);

            if (olderPathSegments.length > 0) {
              olderPathSegments.forEach((segment, segmentIndex) => {
                if (segment.length > 1) {
                  layers.push(
                    new PathLayer({
                      id: `deckgl-agent-path-${agentId}-outline-older-${segmentIndex}`,
                      data: [
                        {
                          path: segment,
                          agentId,
                          segmentIndex,
                        },
                      ],
                      getPath: (d: Record<string, unknown>) =>
                        d.path as [number, number][],
                      getColor: [20, 20, 20, 200],
                      getWidth: 13,
                      widthMinPixels: 4,
                      widthMaxPixels: 10,
                      minZoom: 10,
                    }),
                  );

                  layers.push(
                    new PathLayer({
                      id: `deckgl-agent-path-${agentId}-older-${segmentIndex}`,
                      data: [
                        {
                          path: segment,
                          agentId,
                          segmentIndex,
                        },
                      ],
                      getPath: (d: Record<string, unknown>) =>
                        d.path as [number, number][],
                      getColor: [1, 162, 157, 255],
                      getWidth: 7,
                      widthMinPixels: 3,
                      widthMaxPixels: 8,
                      minZoom: 10,
                    }),
                  );
                }
              });
            }

            if (recentPathSegments.length > 0) {
              recentPathSegments.forEach((segment, segmentIndex) => {
                if (segment.length > 1) {
                  layers.push(
                    new PathLayer({
                      id: `deckgl-agent-path-${agentId}-outline-recent-${segmentIndex}`,
                      data: [
                        {
                          path: segment,
                          agentId,
                          segmentIndex,
                        },
                      ],
                      getPath: (d: Record<string, unknown>) =>
                        d.path as [number, number][],
                      getColor: [20, 20, 20, 200],
                      getWidth: 13,
                      widthMinPixels: 4,
                      widthMaxPixels: 10,
                      minZoom: 10,
                    }),
                  );

                  layers.push(
                    new PathLayer({
                      id: `deckgl-agent-path-${agentId}-recent-${segmentIndex}`,
                      data: [
                        {
                          path: segment,
                          agentId,
                          segmentIndex,
                        },
                      ],
                      getPath: (d: Record<string, unknown>) =>
                        d.path as [number, number][],
                      getColor: [0, 255, 255, 180],
                      getWidth: 7,
                      widthMinPixels: 3,
                      widthMaxPixels: 8,
                      minZoom: 10,
                    }),
                  );
                }
              });
            }
          }

          const isAltitudeVisible = layerManagerUtils.hasLayer(
            agentId,
            LAYER_TYPES.ALTITUDE,
          );
          const useCollisionDetection =
            store.getState().featureFlags.useCollisionDetection;

          if (
            isAltitudeVisible &&
            useCollisionDetection &&
            agentPath &&
            Array.isArray(agentPath) &&
            agentPath.length > 0
          ) {
            const agentData = storeData.agentsData[
              agentId
            ] as SwarmAgentsDataType;
            const globalPosition = agentData?.global_position as {
              lat: number;
              lon: number;
              agl?: number;
              alt?: number;
            };
            const homePosition = agentData?.home_position as {
              latitude: number;
              longitude: number;
              altitude: number;
            };
            const totalPoints = agentPath.length;
            const waypointsThreshold = 100;
            const recentThreshold = Math.max(
              0,
              totalPoints - waypointsThreshold,
            );

            const recentSegment = agentPath.slice(
              Math.max(0, recentThreshold - 1),
            );
            const recentPathSegments = splitPathIntoSegments(recentSegment);

            if (globalPosition && globalPosition.alt !== undefined) {
              const currentZoom = map?.getZoom() || 12;

              const zoomLevelDiff = 20 - currentZoom;
              const sizeMultiplier = Math.pow(1.7, zoomLevelDiff);

              const rectangleWidthMeters =
                LAYER_CONSTANTS.ALTITUDE.BASE_DIMENSIONS.WIDTH_METERS *
                sizeMultiplier;
              const rectangleHeightMeters =
                LAYER_CONSTANTS.ALTITUDE.BASE_DIMENSIONS.HEIGHT_METERS *
                sizeMultiplier;

              const negativeIndex: number = (() => {
                if (currentZoom >= 20) {
                  return -2;
                } else {
                  const zoomLevelDiff = 20 - currentZoom;
                  return -(2 + zoomLevelDiff);
                }
              })();

              let altitudePosition: [number, number];

              if (recentPathSegments && recentPathSegments.length > 0) {
                const mostRecentSegment =
                  recentPathSegments[recentPathSegments.length - 1];

                if (
                  mostRecentSegment &&
                  Array.isArray(mostRecentSegment) &&
                  mostRecentSegment.length > 0
                ) {
                  const baseWaypointPosition = mostRecentSegment[negativeIndex];

                  if (baseWaypointPosition) {
                    const agentYaw = effectiveYaws[agentId] || 0;

                    if (agentYaw >= 211 || agentYaw <= 29) {
                      altitudePosition = baseWaypointPosition;
                    } else {
                      const sePosition = turf.destination(
                        turf.point(baseWaypointPosition),
                        rectangleHeightMeters,
                        180,
                        { units: "meters" },
                      ).geometry.coordinates as [number, number];
                      altitudePosition = sePosition;
                    }
                  } else {
                    altitudePosition =
                      mostRecentSegment[mostRecentSegment.length - 1];
                  }
                } else {
                  altitudePosition = [globalPosition.lon, globalPosition.lat];
                }
              } else {
                altitudePosition = [globalPosition.lon, globalPosition.lat];
              }

              if (!altitudePosition || altitudePosition.length !== 2) {
                altitudePosition = [globalPosition.lon, globalPosition.lat];
              }
              const amslAltitude = globalPosition.alt;
              let aglAltitude: number | null = null;

              if (globalPosition.agl !== undefined) {
                aglAltitude = globalPosition.agl;
              } else if (
                amslAltitude !== undefined &&
                homePosition &&
                homePosition.altitude !== 0 &&
                homePosition.latitude !== 0 &&
                homePosition.longitude !== 0
              ) {
                aglAltitude = amslAltitude - homePosition.altitude;
              }

              if (
                currentZoom >= 12 &&
                altitudePosition &&
                altitudePosition.length === 2 &&
                amslAltitude !== undefined
              ) {
                const agentYaw = effectiveYaws[agentId] || 0;

                const upperLeftCorner: [number, number] = [
                  altitudePosition[0] ?? 0,
                  altitudePosition[1] ?? 0,
                ];

                let upperRightCorner: [number, number];
                let lowerLeftCorner: [number, number];
                let lowerRightCorner: [number, number];
                let seCorner: [number, number];

                if (agentYaw >= 211 || agentYaw <= 29) {
                  upperRightCorner = turf.destination(
                    turf.point(upperLeftCorner),
                    rectangleWidthMeters,
                    90,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];

                  lowerLeftCorner = turf.destination(
                    turf.point(upperLeftCorner),
                    rectangleHeightMeters,
                    180,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];

                  lowerRightCorner = turf.destination(
                    turf.point(upperRightCorner),
                    rectangleHeightMeters,
                    180,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];

                  seCorner = lowerRightCorner;
                } else {
                  seCorner = upperLeftCorner;

                  upperRightCorner = turf.destination(
                    turf.point(seCorner),
                    rectangleWidthMeters,
                    270,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];

                  lowerLeftCorner = turf.destination(
                    turf.point(seCorner),
                    rectangleHeightMeters,
                    0,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];

                  lowerRightCorner = turf.destination(
                    turf.point(upperRightCorner),
                    rectangleHeightMeters,
                    0,
                    { units: "meters" },
                  ).geometry.coordinates as [number, number];
                }

                let rectangleCoordinates: [number, number][];

                if (agentYaw >= 211 || agentYaw <= 29) {
                  rectangleCoordinates = [
                    upperLeftCorner,
                    upperRightCorner,
                    lowerRightCorner,
                    lowerLeftCorner,
                    upperLeftCorner,
                  ];
                } else {
                  rectangleCoordinates = [
                    seCorner,
                    upperRightCorner,
                    lowerRightCorner,
                    lowerLeftCorner,
                    seCorner,
                  ];
                }

                layers.push(
                  createAgentAltitudeBackgroundLayer({
                    agentId,
                    rectangleCoordinates,
                    amslAltitude,
                    aglAltitude,
                    collisionStates:
                      (store.getState().appData.appState
                        .agentCollisionStates as Record<string, string>) || {},
                    sizeMultiplier,
                    textPosition: [0, 0],
                  }),
                );

                let textPosition: [number, number];
                if (agentYaw >= 211 || agentYaw <= 29) {
                  textPosition = [
                    lowerLeftCorner[0] +
                      (upperRightCorner[0] - lowerLeftCorner[0]) * 0.15,
                    lowerLeftCorner[1] +
                      (upperLeftCorner[1] - lowerLeftCorner[1]) * 0.5,
                  ];
                } else {
                  textPosition = [
                    upperRightCorner[0] +
                      (seCorner[0] - upperRightCorner[0]) * 0.15,
                    upperRightCorner[1] +
                      (lowerLeftCorner[1] - seCorner[1]) * 0.5,
                  ];
                }

                layers.push(
                  createAgentAltitudeTextLayer({
                    agentId,
                    rectangleCoordinates,
                    amslAltitude,
                    aglAltitude,
                    collisionStates:
                      (store.getState().appData.appState
                        .agentCollisionStates as Record<string, string>) || {},
                    sizeMultiplier,
                    textPosition,
                  }),
                );
              }
            }
          }
        }
      });
    }

    if (
      storeData.swarmDetections &&
      Object.keys(storeData.swarmDetections).length > 0
    ) {
      Object.entries(storeData.swarmDetections)
        .sort(([, a], [, b]) => {
          const tsA = a?.first_detected ?? a?.creation_timestamp ?? 0;
          const tsB = b?.first_detected ?? b?.creation_timestamp ?? 0;
          return tsA - tsB;
        })
        .forEach(([detectionId, detection]) => {
          if (
            !detection ||
            typeof detection.longitude !== "number" ||
            typeof detection.latitude !== "number" ||
            isNaN(detection.longitude) ||
            isNaN(detection.latitude)
          ) {
            return;
          }

          const position: [number, number] = animatedDetectionPositions[
            detectionId
          ] || [detection.longitude, detection.latitude];
          const isSelected = selectedDetection === detectionId;
          const isStale = detection.potentially_stale || false;
          const staleOpacity = isStale ? 0.4 : 1.0;
          const extrapolationOpacity =
            detectionExtrapolationOpacity[detectionId] || 1.0;
          const finalOpacity = Math.min(extrapolationOpacity, staleOpacity);

          const detectionIconMapTransform = detectionIconMapTransforms[
            detectionId
          ] ?? {
            angleDeg: 0,
            flipHorizontal: false,
          };

          const detectionLayers = createAllDetectionLayers({
            detectionId,
            detection,
            position,
            animatedPositions: animatedDetectionPositions,
            onHover: (info: { object?: Record<string, unknown> }) => {
              if (map && map.getCanvas) {
                if (info.object) {
                  const detectionId = info.object.detectionId;
                  setHoveredDetection(detectionId as string);
                  map.getCanvas().style.cursor = "pointer";
                } else {
                  setHoveredDetection(null);
                  map.getCanvas().style.cursor = "";
                }
              }
            },
            onClick: (
              info: PickingInfo<Record<string, unknown>>,
              event: MjolnirEvent,
            ) => {
              const isRightClick =
                (event?.srcEvent as MouseEvent)?.button === 2;
              if (info.object && !isRightClick) {
                if (event?.srcEvent) {
                  event.srcEvent.stopPropagation();
                }
                const detectionId = info.object.detectionId;
                const currentSelectedDetection =
                  store.getState().appData.appState.selectedDetection;

                if (currentSelectedDetection === detectionId) {
                  store.dispatch(
                    setAppState({
                      selectedDetection: null,
                      isOpenPopUp: false,
                    }),
                  );
                } else {
                  store.dispatch(
                    setAppState({
                      selectedDetection: detectionId,
                      isOpenPopUp: true,
                    }),
                  );
                }
              } else if (info.object && isRightClick) {
                if (event?.srcEvent) {
                  event.srcEvent.stopPropagation();
                }
                const detectionId = info.object.detectionId;
                if (store.getState().featureFlags.useTargetBubble) {
                  const syntheticEvent = new MouseEvent("contextmenu", {
                    bubbles: true,
                    cancelable: true,
                    clientX: (event?.srcEvent as MouseEvent)?.clientX || 0,
                    clientY: (event?.srcEvent as MouseEvent)?.clientY || 0,
                  });
                  moduleRegistry.callContextMenuHandler(
                    syntheticEvent,
                    `detection-${detectionId}`,
                  );
                }
              }
            },
            onRightClick: (
              info: { object?: Record<string, unknown> },
              event?: MjolnirEvent,
            ) => {
              if (info.object && event?.srcEvent) {
                event.srcEvent.stopPropagation();
                const detectionId = info.object.detectionId;
                if (store.getState().featureFlags.useTargetBubble) {
                  const syntheticEvent = new MouseEvent("contextmenu", {
                    bubbles: true,
                    cancelable: true,
                    clientX: (event?.srcEvent as MouseEvent)?.clientX || 0,
                    clientY: (event?.srcEvent as MouseEvent)?.clientY || 0,
                  });
                  moduleRegistry.callContextMenuHandler(
                    syntheticEvent,
                    `detection-${detectionId}`,
                  );
                }
              }
            },
            hoveredDetection,
            isStale,
            staleOpacity: finalOpacity,
            detectionIconMapTransform,
            isSelected,
          });

          layers.push(...detectionLayers);
        });
    }

    return layers;
  };

  useEffect(() => {
    if (!map) return;

    overlayRef.current = new MapboxOverlay({
      interleaved: true,
      layers: [],
    });

    map.addControl(overlayRef.current);

    setCurrentZoom(map.getZoom());

    const handleZoom = () => {
      setCurrentZoom(map.getZoom());
    };

    map.on("zoom", handleZoom);

    return () => {
      if (overlayRef.current && map) {
        map.removeControl(overlayRef.current);
        map.off("zoom", handleZoom);
      }
    };
  }, [map]);

  const lastLayerUpdateRef = useRef<number>(0);
  const LAYER_UPDATE_THROTTLE = 100;

  useEffect(() => {
    if (!overlayRef.current) return;

    const now = Date.now();
    if (now - lastLayerUpdateRef.current < LAYER_UPDATE_THROTTLE) {
      return;
    }
    lastLayerUpdateRef.current = now;

    const layers = createStaticLayers();
    const sortedLayers = sortLayersByPriority(layers);
    overlayRef.current.setProps({ layers: sortedLayers });
  }, [
    agentsData,
    swarmDetections,
    swarmAgents,
    offlineAgents,
    lastUpdateSource,
    selectedDetection,
    animatedPositions,
    effectiveYaws,
    animatedDetectionPositions,
    detectionIconMapTransforms,
    animatedVisnavPositions,
    effectiveVisnavYaws,
    hoveredDetection,
    layerManagement,
  ]);

  useEffect(() => {
    const scanningMarker = store.getState().mapMarkers.scanningMarker;
    if (scanningMarker && scanningMarker.startsWith("detection-")) {
      const detectionId = scanningMarker.replace("detection-", "");
      if (!swarmDetections[detectionId]) {
        store.dispatch(
          updateMarkerScanning({
            markerId: scanningMarker,
            scanning: false,
          }),
        );
      }
    }
  }, [swarmDetections]);

  useEffect(() => {
    const useAltitudeLayer =
      store.getState().featureFlags.useCollisionDetection;

    if (!useAltitudeLayer || !swarmAgents || swarmAgents.length === 0) {
      return;
    }

    swarmAgents.forEach((agentId: string) => {
      const isActive = activeNodes.includes(agentId);
      const hasAltitudeLayer = layerManagerUtils.hasLayer(
        agentId,
        LAYER_TYPES.ALTITUDE,
      );
      const wasInitialized = altitudeLayerInitialized.current.has(agentId);

      if (!isActive) {
        return;
      }

      if (!wasInitialized && hasAltitudeLayer) {
        altitudeLayerInitialized.current.add(agentId);
      }

      if (wasInitialized && currentZoom < 12 && hasAltitudeLayer) {
        layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.ALTITUDE);
      }
    });
  }, [swarmAgents, currentZoom, activeNodes]);

  return null;
};

export default DeckGLLayerManager;
