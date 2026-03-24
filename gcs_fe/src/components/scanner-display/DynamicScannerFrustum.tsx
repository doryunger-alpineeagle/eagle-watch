import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import "./scanner-display.css";
import {
  circularSpanDeg,
  normalizeTo180,
  normalizeTo360,
} from "./scannerFrustumUtils";
import { DetectionData } from "../../types/types";
import { ScannerPosition, SentinelData } from "./types";
import { calculateRadarPosition } from "./scannerUtils";

interface DynamicScannerFrustumProps {
  agentId: string;
  markerGeo?: {
    latitude: number;
    longitude: number;
    altitude?: number;
  };
  detections?: Array<{
    detectionId: string;
    detection: DetectionData;
    position: ScannerPosition;
    isScanning: boolean;
    isSelected: boolean;
  }>;
  sentinelData?: SentinelData | null;
}

const getDetectionColor = (
  detection: DetectionData,
  isScanning: boolean,
  isSelected: boolean,
): string => {
  if (isScanning) {
    return "#ffa500";
  }
  if (isSelected) {
    return "#ff00ff";
  }
  if (detection.is_confirmed) {
    return "#ff0000";
  }
  if (detection.is_approaching) {
    return "#ffa500";
  }
  if (detection.source === "sentinel") {
    return "#f63b82";
  }
  return "#8bf4b6";
};

export const DynamicScannerFrustum: React.FC<DynamicScannerFrustumProps> = ({
  agentId,
  markerGeo,
  detections,
  sentinelData,
}) => {
  const MAX_RANGE = 2000;
  const EFFECTIVE_RADIUS = 170.5;
  const RADAR_SCALE = EFFECTIVE_RADIUS / MAX_RANGE;

  const processedFOVData = useSelector(
    (state: RootState) => state.swarmData.processedFOVData[agentId],
  );

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );

  const hasBeamsData = useMemo(() => {
    if (!agentsData || !agentsData[agentId]) {
      return false;
    }

    const targetAgent = agentsData[agentId] as Record<string, unknown>;
    const radarConfig = targetAgent?.radar_fov_configuration as
      | {
          timestamp?: number;
          beams?: Array<unknown>;
        }
      | undefined;

    if (!radarConfig || !radarConfig.beams || radarConfig.beams.length === 0) {
      return false;
    }

    if (radarConfig.timestamp) {
      const now = Date.now() / 1000;
      const age = now - radarConfig.timestamp;
      if (age > 3.0) {
        return false;
      }
    }

    return true;
  }, [agentsData, agentId]);

  const radarYawOffset = process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET
    ? parseInt(process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET)
    : 0;

  const yawModeRaw = (process.env.REACT_APP_SCANNER_YAW_MODE ||
    "scanner") as string;
  const yawMode =
    yawModeRaw === "north_cw" || yawModeRaw === "scanner"
      ? yawModeRaw
      : "scanner";

  // Create a more precise key that captures marker position changes
  const markerGeoKey = useMemo(() => {
    if (!markerGeo) return null;
    const alt = markerGeo.altitude ?? 0;
    // Use more precision to catch position changes immediately
    return `${markerGeo.latitude.toFixed(8)},${markerGeo.longitude.toFixed(8)},${alt.toFixed(2)}`;
  }, [markerGeo]);

  const beamsSnapshot = useMemo(() => {
    if (!agentsData || !agentsData[agentId]) {
      return {
        minAzimuth: -60,
        maxAzimuth: 60,
        maxRangeM: MAX_RANGE,
        elevationRange: 40,
        beamsKey: "no-agent",
      };
    }

    const targetAgent = agentsData[agentId] as Record<string, unknown>;
    const radarConfig = targetAgent?.radar_fov_configuration as
      | {
          min_azimuth_deg?: number;
          max_azimuth_deg?: number;
          min_elevation_deg?: number;
          max_elevation_deg?: number;
          timestamp?: number;
          beams?: Array<{
            azimuth_deg: number;
            elevation_deg: number;
          }>;
        }
      | undefined;

    if (!radarConfig || !radarConfig.beams || radarConfig.beams.length === 0) {
      return {
        minAzimuth: -60,
        maxAzimuth: 60,
        maxRangeM: MAX_RANGE,
        elevationRange: 40,
        beamsKey: "no-beams",
      };
    }

    const azimuths = radarConfig.beams.map((b) => b.azimuth_deg);

    const minAzRaw = Math.min(...azimuths);
    const maxAzRaw = Math.max(...azimuths);
    const spread = maxAzRaw - minAzRaw;

    let minAz = minAzRaw;
    let maxAz = maxAzRaw;

    if (spread > 180) {
      const normalizedAzimuths = azimuths.map((a) => {
        let normalized = a;
        while (normalized < 0) normalized += 360;
        while (normalized >= 360) normalized -= 360;
        return normalized;
      });

      const sorted = [...normalizedAzimuths].sort((a, b) => a - b);
      let maxGap = 0;
      let gapStart = 0;
      for (let i = 0; i < sorted.length; i++) {
        const next = sorted[(i + 1) % sorted.length];
        const gap = (next - sorted[i] + 360) % 360;
        if (gap > maxGap) {
          maxGap = gap;
          gapStart = next;
        }
      }

      minAz = gapStart;
      maxAz = (gapStart + 360 - maxGap) % 360;
    } else {
      minAz = minAzRaw;
      maxAz = maxAzRaw;
    }

    const elevations = radarConfig.beams.map((b) => b.elevation_deg);
    const minElevation = Math.min(...elevations);
    const maxElevation = Math.max(...elevations);
    const elevationRange = maxElevation - minElevation;

    const maxRangeM = processedFOVData
      ? Math.min(processedFOVData.maxDistance, MAX_RANGE)
      : MAX_RANGE;

    return {
      minAzimuth: minAz,
      maxAzimuth: maxAz,
      maxRangeM,
      elevationRange: elevationRange || 40,
      beamsKey: `${radarConfig.timestamp ?? 0}:${radarConfig.beams.length}`,
    };
  }, [agentsData, agentId, processedFOVData, radarYawOffset, yawMode]);

  const [focusedWindow, setFocusedWindow] = useState<{
    minAzimuth: number;
    maxAzimuth: number;
    maxRangeM: number;
    elevationRange: number;
    beamsKey: string;
  } | null>(null);

  useEffect(() => {
    if (!agentsData || !agentsData[agentId]) {
      setFocusedWindow(null);
      return;
    }

    if (!hasBeamsData || beamsSnapshot.beamsKey.startsWith("no-")) {
      setFocusedWindow(null);
      return;
    }

    const targetAgent = agentsData[agentId] as Record<string, unknown>;
    // Use markerGeo directly instead of ref to avoid stale values
    const currentMarkerGeo = markerGeo;

    let minAz = beamsSnapshot.minAzimuth;
    let maxAz = beamsSnapshot.maxAzimuth;

    if (currentMarkerGeo) {
      const globalPosition = targetAgent.global_position as
        | { lat: number; lon: number; alt?: number }
        | undefined;
      const imuData = targetAgent.imu_data as { yaw?: number } | undefined;

      const hasAgentLatLon =
        globalPosition &&
        Number.isFinite(globalPosition.lat) &&
        Number.isFinite(globalPosition.lon);
      const hasMarkerLatLon =
        Number.isFinite(currentMarkerGeo.latitude) &&
        Number.isFinite(currentMarkerGeo.longitude);

      if (hasAgentLatLon && hasMarkerLatLon) {
        const yawDeg = Number.isFinite(imuData?.yaw as number)
          ? (imuData?.yaw as number)
          : 0;
        const metersPerDegreeLat = 111320;
        const metersPerDegreeLon =
          111320 * Math.cos((globalPosition.lat * Math.PI) / 180);
        const deltaLat = currentMarkerGeo.latitude - globalPosition.lat;
        const deltaLon = currentMarkerGeo.longitude - globalPosition.lon;
        const enuX = deltaLon * metersPerDegreeLon;
        const enuY = deltaLat * metersPerDegreeLat;
        const normalizedAzimuth = normalizeTo360(
          (Math.atan2(enuX, enuY) * 180) / Math.PI,
        );
        const isSim = process.env.REACT_APP_IS_SIM === "true";
        const wrappedHeading = normalizeTo360(
          yawMode === "scanner" && !isSim ? yawDeg * -1 + 90 : yawDeg,
        );
        const targetAzimuthInRadarMount = normalizeTo180(
          normalizedAzimuth - wrappedHeading - radarYawOffset,
        );

        const baseSpan = circularSpanDeg(
          beamsSnapshot.minAzimuth,
          beamsSnapshot.maxAzimuth,
        );
        const focusRange = Math.min(baseSpan * 0.6, baseSpan);
        const target360 = normalizeTo360(targetAzimuthInRadarMount);
        if (focusRange > 0) {
          const start = target360 - focusRange / 2;
          minAz = start;
          maxAz = start + focusRange;
        }
      }
    }

    setFocusedWindow({
      minAzimuth: minAz,
      maxAzimuth: maxAz,
      maxRangeM: beamsSnapshot.maxRangeM,
      elevationRange: beamsSnapshot.elevationRange,
      beamsKey: beamsSnapshot.beamsKey,
    });
  }, [
    beamsSnapshot.beamsKey,
    agentsData,
    agentId,
    radarYawOffset,
    yawMode,
    hasBeamsData,
    markerGeo, // Use markerGeo directly for immediate updates
    markerGeoKey, // Keep key for reference equality check
  ]);

  const minAzimuth = focusedWindow?.minAzimuth ?? beamsSnapshot.minAzimuth;
  const maxAzimuth = focusedWindow?.maxAzimuth ?? beamsSnapshot.maxAzimuth;
  const maxRangeM = focusedWindow?.maxRangeM ?? beamsSnapshot.maxRangeM;
  const elevationRange =
    focusedWindow?.elevationRange ?? beamsSnapshot.elevationRange;

  const isMarkerWithinFrustum = useMemo(() => {
    if (!markerGeo || !agentsData || !agentsData[agentId]) {
      return false;
    }

    const targetAgent = agentsData[agentId] as Record<string, unknown>;
    const globalPosition = targetAgent.global_position as
      | { lat: number; lon: number; alt?: number }
      | undefined;
    const imuData = targetAgent.imu_data as { yaw?: number } | undefined;

    if (
      !globalPosition ||
      !Number.isFinite(globalPosition.lat) ||
      !Number.isFinite(globalPosition.lon) ||
      !Number.isFinite(markerGeo.latitude) ||
      !Number.isFinite(markerGeo.longitude)
    ) {
      return false;
    }

    const sentinelData: SentinelData = {
      latitude: globalPosition.lat,
      longitude: globalPosition.lon,
      altitude: globalPosition.alt ?? 0,
      yaw: Number.isFinite(imuData?.yaw as number)
        ? (imuData?.yaw as number)
        : 0,
    };

    const markerAsDetection: DetectionData = {
      track_id: "marker-check",
      latitude: markerGeo.latitude,
      longitude: markerGeo.longitude,
      altitude: markerGeo.altitude ?? 0,
    };

    const position = calculateRadarPosition(sentinelData, markerAsDetection);

    if (!position || !position.isValid) {
      return false;
    }

    const distanceM = position.distance;
    if (distanceM > maxRangeM) {
      return false;
    }

    const markerAzimuthInRadarMount = normalizeTo180(
      (Math.atan2(position.x, -position.y) * 180) / Math.PI - radarYawOffset,
    );

    const markerAzimuth360 = normalizeTo360(markerAzimuthInRadarMount);
    const radarMin360 = normalizeTo360(minAzimuth);
    const radarMax360 = normalizeTo360(maxAzimuth);
    const radarWraps = radarMin360 > radarMax360;

    let isWithinAzimuthRange: boolean;
    if (radarWraps) {
      const gapMin = radarMax360;
      const gapMax = radarMin360;
      isWithinAzimuthRange = !(
        markerAzimuth360 > gapMin && markerAzimuth360 < gapMax
      );
    } else {
      isWithinAzimuthRange =
        markerAzimuth360 >= radarMin360 && markerAzimuth360 <= radarMax360;
    }

    if (!isWithinAzimuthRange) {
      return false;
    }

    const FRUSTUM_ALTITUDE_RANGE_M = 50;
    const droneAltitude = sentinelData.altitude;
    const markerAltitude = markerAsDetection.altitude;
    const altitudeDifference = Math.abs(markerAltitude - droneAltitude);

    const isWithinAltitudeRange =
      altitudeDifference <= FRUSTUM_ALTITUDE_RANGE_M;

    return isWithinAltitudeRange;
  }, [
    markerGeo,
    agentsData,
    agentId,
    maxRangeM,
    minAzimuth,
    maxAzimuth,
    radarYawOffset,
  ]);

  const detectionWithinFrustum = useMemo(() => {
    if (!detections || !agentsData || !agentsData[agentId] || !sentinelData) {
      return null;
    }

    const targetAgent = agentsData[agentId] as Record<string, unknown>;
    const globalPosition = targetAgent.global_position as
      | { lat: number; lon: number; alt?: number }
      | undefined;

    if (
      !globalPosition ||
      !Number.isFinite(globalPosition.lat) ||
      !Number.isFinite(globalPosition.lon)
    ) {
      return null;
    }

    const droneAltitude = globalPosition.alt ?? 0;

    const radarMin360 = normalizeTo360(minAzimuth);
    const radarMax360 = normalizeTo360(maxAzimuth);
    const radarWraps = radarMin360 > radarMax360;

    for (const detectionItem of detections) {
      const { detection, position, isScanning, isSelected } = detectionItem;

      if (position.distance > maxRangeM) {
        continue;
      }
      const detectionAzimuthInRadarMount = normalizeTo180(
        (Math.atan2(position.x, -position.y) * 180) / Math.PI - radarYawOffset,
      );

      const detectionAzimuth360 = normalizeTo360(detectionAzimuthInRadarMount);

      let isWithinAzimuthRange: boolean;
      if (radarWraps) {
        const gapMin = radarMax360;
        const gapMax = radarMin360;
        isWithinAzimuthRange = !(
          detectionAzimuth360 > gapMin && detectionAzimuth360 < gapMax
        );
      } else {
        isWithinAzimuthRange =
          detectionAzimuth360 >= radarMin360 &&
          detectionAzimuth360 <= radarMax360;
      }

      if (!isWithinAzimuthRange) {
        continue;
      }

      const FRUSTUM_ALTITUDE_RANGE_M = 50;
      const detectionAlt = detection.altitude ?? 0;
      const altitudeDifference = Math.abs(detectionAlt - droneAltitude);

      const isWithinAltitudeRange =
        altitudeDifference <= FRUSTUM_ALTITUDE_RANGE_M;

      if (isWithinAltitudeRange) {
        return { detection, isScanning, isSelected };
      }
    }

    return null;
  }, [
    detections,
    agentsData,
    agentId,
    sentinelData,
    maxRangeM,
    minAzimuth,
    maxAzimuth,
    radarYawOffset,
  ]);

  const frustumColor = detectionWithinFrustum
    ? getDetectionColor(
        detectionWithinFrustum.detection,
        detectionWithinFrustum.isScanning,
        detectionWithinFrustum.isSelected,
      )
    : isMarkerWithinFrustum
      ? "#ffff00"
      : "#00aaff";

  const baseOuterOpacity = 0.4;
  const baseInnerOpacity = 0.3;
  const baseSideOpacity = 0.25;

  const hasItemWithinFrustum =
    isMarkerWithinFrustum || detectionWithinFrustum !== null;

  const enhancedOuterOpacity = hasItemWithinFrustum ? 0.2 : baseOuterOpacity;
  const enhancedInnerOpacity = hasItemWithinFrustum ? 0.15 : baseInnerOpacity;
  const enhancedSideOpacity = hasItemWithinFrustum ? 0.12 : baseSideOpacity;

  const FAR_DISTANCE_M = maxRangeM;
  const FAR_DISTANCE = FAR_DISTANCE_M * RADAR_SCALE;

  const INNER_NEAR_DISTANCE_M = 600;
  const INNER_FAR_DISTANCE_M = Math.max(
    FAR_DISTANCE_M - elevationRange * 10,
    FAR_DISTANCE_M * 0.9,
  );
  const INNER_NEAR_DISTANCE = INNER_NEAR_DISTANCE_M * RADAR_SCALE;
  const INNER_FAR_DISTANCE = Math.max(
    INNER_FAR_DISTANCE_M * RADAR_SCALE,
    INNER_NEAR_DISTANCE,
  );

  const startAngle360 = normalizeTo360(minAzimuth + radarYawOffset);
  const endAngle360 = normalizeTo360(maxAzimuth + radarYawOffset);
  let spanDeg = (endAngle360 - startAngle360 + 360) % 360;
  if (spanDeg === 0 && Math.abs(maxAzimuth - minAzimuth) > 1e-6) {
    spanDeg = 360;
  }
  const startAngle = startAngle360;
  const endAngle = startAngle360 + spanDeg;

  const starInnerAngle = startAngle + 10;
  const endInnerAngle = Math.max(endAngle - 10, starInnerAngle);
  const startAngleRad = (startAngle * Math.PI) / 180;
  const endAngleRad = (endAngle * Math.PI) / 180;

  const starInnerAngleRad = (starInnerAngle * Math.PI) / 180;
  const endInnerAngleRad = (endInnerAngle * Math.PI) / 180;

  const centerX = -10;
  const centerY = 0;

  const farStartX =
    centerX + FAR_DISTANCE * Math.cos(startAngleRad - Math.PI / 2);
  const farStartY =
    centerY + FAR_DISTANCE * Math.sin(startAngleRad - Math.PI / 2);
  const farEndX = centerX + FAR_DISTANCE * Math.cos(endAngleRad - Math.PI / 2);
  const farEndY = centerY + FAR_DISTANCE * Math.sin(endAngleRad - Math.PI / 2);

  const innerFarStartX =
    centerX + INNER_FAR_DISTANCE * Math.cos(starInnerAngleRad - Math.PI / 2);
  const innerFarStartY =
    centerY + INNER_FAR_DISTANCE * Math.sin(starInnerAngleRad - Math.PI / 2);
  const innerFarEndX =
    centerX + INNER_FAR_DISTANCE * Math.cos(endInnerAngleRad - Math.PI / 2);
  const innerFarEndY =
    centerY + INNER_FAR_DISTANCE * Math.sin(endInnerAngleRad - Math.PI / 2);

  const sweepFlag = 1;
  const sweepFlagInner = 1;
  const largeArcFlag = spanDeg > 180 ? 1 : 0;
  const innerSpanDeg = Math.max(endInnerAngle - starInnerAngle, 0);
  const largeArcFlagInner = innerSpanDeg > 180 ? 1 : 0;

  const midpointAngle = (startAngle + endAngle) / 2;
  const midpointAngleRad = (midpointAngle * Math.PI) / 180;
  const INNER_START_OFFSET_DISTANCE = INNER_NEAR_DISTANCE * 0.3;
  const innerStartOffsetX =
    centerX +
    INNER_START_OFFSET_DISTANCE * Math.cos(midpointAngleRad - Math.PI / 2);
  const innerStartOffsetY =
    centerY +
    INNER_START_OFFSET_DISTANCE * Math.sin(midpointAngleRad - Math.PI / 2);

  if (!hasBeamsData) {
    return null;
  }

  const outerFrustumPath = `M ${centerX} ${centerY} L ${farStartX} ${farStartY} A ${FAR_DISTANCE} ${FAR_DISTANCE} 0 ${largeArcFlag} ${sweepFlag} ${farEndX} ${farEndY} L ${centerX} ${centerY}`;
  const innerFrustumPath = `M ${innerStartOffsetX} ${innerStartOffsetY} L ${innerFarStartX} ${innerFarStartY} A ${INNER_FAR_DISTANCE} ${INNER_FAR_DISTANCE} 0 ${largeArcFlagInner} ${sweepFlagInner} ${innerFarEndX} ${innerFarEndY} L ${innerStartOffsetX} ${innerStartOffsetY}`;

  return (
    <div className="scanner-dynamic-frustum-container">
      <svg
        width="341"
        height="341"
        viewBox="-170.5 -170.5 341 341"
        style={{ overflow: "visible" }}
      >
        <path
          d={outerFrustumPath}
          fill={frustumColor}
          fillOpacity={enhancedOuterOpacity}
          stroke="none"
        />
        <path
          d={innerFrustumPath}
          fill={frustumColor}
          fillOpacity={enhancedInnerOpacity}
          stroke="none"
        />
        <path
          d={`M ${innerStartOffsetX} ${innerStartOffsetY} L ${centerX} ${centerY} L ${farStartX} ${farStartY} L ${innerFarStartX} ${innerFarStartY} Z`}
          fill={frustumColor}
          fillOpacity={enhancedSideOpacity}
        />
        <path
          d={`M ${innerStartOffsetX} ${innerStartOffsetY} L ${centerX} ${centerY} L ${farEndX} ${farEndY} L ${innerFarEndX} ${innerFarEndY} Z`}
          fill={frustumColor}
          fillOpacity={enhancedSideOpacity}
        />
      </svg>
    </div>
  );
};
