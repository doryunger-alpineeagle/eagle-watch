import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSelector } from "react-redux";
import { circle } from "@turf/circle";
import { bbox } from "@turf/bbox";
import * as turf from "@turf/turf";
import { useMap } from "../contexts/MapContext";
import { RootState } from "../store";
import { NestedStoreObject } from "../store/appDataSlice";
import { ProcessedFOVData } from "../types/types";

const ANCHOR_SIZE = 80;
const MAP_INSET = 6;
const MAP_TOP_OFFSET = 60;

interface AnchorPosition {
  x: number;
  y: number;
  visible: boolean;
}

interface OrbitBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

const TutorialMapAnchors: React.FC = () => {
  const { map } = useMap();
  const [renderTick, setRenderTick] = useState(0);

  const isTutorialMode = useSelector(
    (state: RootState) => state.featureFlags.isTutorialMode,
  );

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );

  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );

  const processedFOVData = useSelector(
    (state: RootState) => state.swarmData.processedFOVData,
  ) as Record<string, ProcessedFOVData>;

  const orbitData = useSelector((state: RootState) => {
    const appOrbit = state.appData.appState.orbit as NestedStoreObject | null;
    if (appOrbit && typeof appOrbit.lat === "number" && appOrbit.lat !== 0)
      return appOrbit;
    const agents = state.swarmData.agentsData as Record<string, unknown>;
    for (const key of Object.keys(agents)) {
      const agent = agents[key];
      if (agent && typeof agent === "object") {
        const features = (agent as Record<string, unknown>)
          .additional_features as Record<string, unknown> | undefined;
        if (features?.orbit) {
          const o = features.orbit as NestedStoreObject;
          if (typeof o.lat === "number" && o.lat !== 0) return o;
        }
      }
    }
    return null;
  }) as NestedStoreObject | null;

  useEffect(() => {
    if (!map || !isTutorialMode) return;

    const onMapChange = () => setRenderTick((t) => t + 1);
    map.on("move", onMapChange);
    map.on("zoom", onMapChange);

    return () => {
      map.off("move", onMapChange);
      map.off("zoom", onMapChange);
    };
  }, [map, isTutorialMode]);

  const projectToScreen = useCallback(
    (lon: number, lat: number): AnchorPosition => {
      if (!map) return { x: 0, y: 0, visible: false };
      try {
        const projected = map.project([lon, lat]);
        return { x: projected.x, y: projected.y, visible: true };
      } catch {
        return { x: 0, y: 0, visible: false };
      }
    },
    [map, renderTick],
  );

  const firstAgentPosition = useMemo((): AnchorPosition | null => {
    if (!agentsData || !map) return null;

    const agentIds = Object.keys(agentsData);
    for (const id of agentIds) {
      const agent = agentsData[id] as Record<string, unknown> | undefined;
      if (!agent || !agent.global_position) continue;
      const pos = agent.global_position as { lat?: number; lon?: number };
      if (
        typeof pos.lat === "number" &&
        typeof pos.lon === "number" &&
        pos.lat !== 0 &&
        pos.lon !== 0
      ) {
        return projectToScreen(pos.lon, pos.lat);
      }
    }
    return null;
  }, [agentsData, map, projectToScreen]);

  const detectionBounds = useMemo((): OrbitBounds | null => {
    if (!swarmDetections || !map) return null;

    const detections = swarmDetections as Record<string, unknown>;
    let detLat: number | undefined;
    let detLon: number | undefined;
    for (const key of Object.keys(detections)) {
      const d = detections[key] as Record<string, unknown> | undefined;
      if (!d) continue;
      const lat = d.latitude as number | undefined;
      const lon = d.longitude as number | undefined;
      if (typeof lat === "number" && typeof lon === "number" && lat !== 0) {
        detLat = lat;
        detLon = lon;
        break;
      }
    }
    if (detLat === undefined || detLon === undefined) return null;

    try {
      const ringRadiusKm = 0.15;
      const padding = 1.2;
      const circleGeoJson = circle([detLon, detLat], ringRadiusKm * padding);
      const [minLon, minLat, maxLon, maxLat] = bbox(circleGeoJson);

      const topLeft = map.project([minLon, maxLat]);
      const bottomRight = map.project([maxLon, minLat]);

      return {
        left: topLeft.x,
        top: topLeft.y,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y,
        visible: true,
      };
    } catch {
      return null;
    }
  }, [swarmDetections, map, renderTick]);

  const orbitBounds = useMemo((): OrbitBounds | null => {
    if (!orbitData || !map) return null;

    const lat = orbitData.lat as number | undefined;
    const lon = orbitData.lon as number | undefined;
    const radius = orbitData.radius as number | undefined;

    if (
      typeof lat !== "number" ||
      typeof lon !== "number" ||
      typeof radius !== "number" ||
      lat === 0 ||
      lon === 0
    ) {
      return null;
    }

    try {
      const METERS_PER_DEG_LAT = 111320;
      const LABEL_OFFSET_M = 30;
      const LABEL_TOP_PADDING_PX = 30;
      const ORBIT_PADDING = 1.3;

      const circleGeoJson = circle([lon, lat], (radius / 1000) * ORBIT_PADDING);
      const [minLon, minLat, maxLon, maxLat] = bbox(circleGeoJson);

      const labelLat = maxLat + LABEL_OFFSET_M / METERS_PER_DEG_LAT;

      const topLeft = map.project([minLon, labelLat]);
      const bottomRight = map.project([maxLon, minLat]);

      return {
        left: topLeft.x,
        top: topLeft.y - LABEL_TOP_PADDING_PX,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y + LABEL_TOP_PADDING_PX,
        visible: true,
      };
    } catch {
      return null;
    }
  }, [orbitData, map, renderTick]);

  const radarFovBounds = useMemo((): OrbitBounds | null => {
    if (!processedFOVData || !map) return null;

    const agentId = Object.keys(processedFOVData)[0];
    if (!agentId) return null;

    const fovData = processedFOVData[agentId];
    if (!fovData?.radarOrigin || fovData.maxDistance <= 0) return null;

    try {
      const [originLon, originLat] = fovData.radarOrigin;
      const distKm = fovData.maxDistance / 1000;
      const numPoints = 32;

      const startBearing = fovData.startAngle;
      const endBearing = fovData.endAngle;

      const wedgeCoords: [number, number][] = [[originLon, originLat]];
      const angleDiff = (endBearing - startBearing + 360) % 360 || 360;

      for (let i = 0; i <= numPoints; i++) {
        const bearing = startBearing + (angleDiff * i) / numPoints;
        const pt = turf.destination([originLon, originLat], distKm, bearing);
        wedgeCoords.push(pt.geometry.coordinates as [number, number]);
      }
      wedgeCoords.push([originLon, originLat]);

      const wedge = turf.polygon([wedgeCoords]);
      const [minLon, minLat, maxLon, maxLat] = bbox(wedge);

      const topLeft = map.project([minLon, maxLat]);
      const bottomRight = map.project([maxLon, minLat]);

      return {
        left: topLeft.x,
        top: topLeft.y,
        width: bottomRight.x - topLeft.x,
        height: bottomRight.y - topLeft.y,
        visible: true,
      };
    } catch {
      return null;
    }
  }, [processedFOVData, map, renderTick]);

  if (!isTutorialMode || !map) return null;

  const anchorStyle = (pos: AnchorPosition): React.CSSProperties => ({
    position: "fixed",
    left: pos.x - ANCHOR_SIZE / 2,
    top: pos.y - ANCHOR_SIZE / 2,
    width: ANCHOR_SIZE,
    height: ANCHOR_SIZE,
    pointerEvents: "none",
    zIndex: -1,
  });

  const mapSpotlightStyle: React.CSSProperties = {
    position: "fixed",
    top: MAP_TOP_OFFSET,
    left: MAP_INSET,
    width: `calc(100vw - ${MAP_INSET * 2}px)`,
    height: `calc(100vh - ${MAP_TOP_OFFSET + MAP_INSET}px)`,
    pointerEvents: "none",
    zIndex: -1,
  };

  const orbitAnchorStyle = (bounds: OrbitBounds): React.CSSProperties => ({
    position: "fixed",
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
    pointerEvents: "none",
    zIndex: -1,
  });

  return (
    <>
      <div data-tutorial="map-spotlight" style={mapSpotlightStyle} />
      {firstAgentPosition?.visible && (
        <div
          data-tutorial="uav-marker"
          style={anchorStyle(firstAgentPosition)}
        />
      )}
      {detectionBounds?.visible && (
        <div
          data-tutorial="detection-marker"
          style={orbitAnchorStyle(detectionBounds)}
        />
      )}
      {orbitBounds?.visible && (
        <div
          data-tutorial="orbit-anchor"
          style={orbitAnchorStyle(orbitBounds)}
        />
      )}
      {radarFovBounds?.visible && (
        <div
          data-tutorial="radar-fov-envelope"
          style={orbitAnchorStyle(radarFovBounds)}
        />
      )}
    </>
  );
};

export default TutorialMapAnchors;
