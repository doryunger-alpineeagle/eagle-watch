import { DetectionData } from "../../types/types";
import {
  SentinelData,
  ScannerPosition,
  ScannerCalculationSteps,
  ScannerConfig,
} from "./types";

const DEFAULT_SCANNER_CONFIG: ScannerConfig = {
  maxRange: 2000,
  radarRadius: 187.5,
  perspectiveAngle: 60,
};

export const getScannerCalculationSteps = (
  agent: SentinelData,
  detection: DetectionData,
  config: ScannerConfig = DEFAULT_SCANNER_CONFIG,
): ScannerCalculationSteps | null => {
  const { maxRange, radarRadius, perspectiveAngle } = config;

  const rawYaw = agent.yaw;
  const deltaLat = detection.latitude - agent.latitude;
  const deltaLon = detection.longitude - agent.longitude;

  const deltaAlt = detection.altitude - agent.altitude;

  const metersPerDegreeLat = 111320;
  const metersPerDegreeLon =
    111320 * Math.cos((agent.latitude * Math.PI) / 180);

  const enuX = deltaLon * metersPerDegreeLon;
  const enuY = deltaLat * metersPerDegreeLat;
  const enuZ = deltaAlt;

  const isSim = process.env.REACT_APP_IS_SIM === "true";
  const frontHeading = isSim ? rawYaw : (rawYaw * -1 + 90) % 360;
  const wrappedHeading = frontHeading < 0 ? frontHeading + 360 : frontHeading;

  const azimuth = (Math.atan2(enuX, enuY) * 180) / Math.PI;
  const normalizedAzimuth = azimuth < 0 ? azimuth + 360 : azimuth;

  let relativeAngle = normalizedAzimuth - wrappedHeading;
  if (relativeAngle < 0) relativeAngle += 360;
  if (relativeAngle >= 360) relativeAngle -= 360;

  let quadrant: string;
  if (enuX > 0 && enuY > 0) {
    quadrant = "Back-Right";
  } else if (enuX > 0 && enuY <= 0) {
    quadrant = "Front-Right";
  } else if (enuX <= 0 && enuY > 0) {
    quadrant = "Back-Left";
  } else {
    quadrant = "Front-Left";
  }

  const distance2D = Math.sqrt(enuX * enuX + enuY * enuY);

  const bodyX = Math.sin((relativeAngle * Math.PI) / 180) * distance2D;
  const bodyY = Math.cos((relativeAngle * Math.PI) / 180) * distance2D;
  const bodyZ = enuZ;

  const distance3D = Math.sqrt(bodyX * bodyX + bodyY * bodyY + bodyZ * bodyZ);

  if (distance2D > maxRange) {
    return null;
  }

  const radarScale = radarRadius / maxRange;

  const radarX = bodyX * radarScale;
  const radarY = -bodyY * radarScale;

  const perspectiveZ =
    bodyZ * Math.sin((perspectiveAngle * Math.PI) / 180) * 0.1;
  const finalRadarY = radarY + perspectiveZ;

  return {
    rawYaw,
    deltaLat,
    deltaLon,

    enuX,
    enuY,
    enuZ,

    frontHeading,
    wrappedHeading,

    bodyX,
    bodyY,
    bodyZ,

    radarX,
    radarY,
    finalRadarY,

    quadrant,
    distance3D,
  };
};

export const calculateRadarPosition = (
  agent: SentinelData,
  detection: DetectionData,
  config: ScannerConfig = DEFAULT_SCANNER_CONFIG,
): ScannerPosition | null => {
  const steps = getScannerCalculationSteps(agent, detection, config);
  if (!steps) {
    return null;
  }

  const { maxRange, radarRadius } = config;
  const { bodyX, bodyY, bodyZ } = steps;

  const horizontalDistance = Math.sqrt(bodyX * bodyX + bodyY * bodyY);
  const scannerDistance = (horizontalDistance / maxRange) * radarRadius;

  const firstRingRadius = 30;

  const finalScannerDistance =
    scannerDistance < firstRingRadius ? firstRingRadius : scannerDistance;

  const radarX =
    horizontalDistance > 0
      ? (bodyX / horizontalDistance) * finalScannerDistance
      : 0;
  const radarY =
    horizontalDistance > 0
      ? -(bodyY / horizontalDistance) * finalScannerDistance
      : 0;

  return {
    x: radarX,
    y: radarY,
    distance: horizontalDistance,
    altitude: bodyZ,
    isValid: true,
    convertedYaw: steps.wrappedHeading,
  };
};

export const calculate3dDistance = (
  agent: SentinelData,
  detection: DetectionData,
): number => {
  const deltaX = detection.latitude - agent.latitude;
  const deltaY = detection.longitude - agent.longitude;
  const deltaZ = detection.altitude - agent.altitude;

  const distance = Math.sqrt(
    deltaX * deltaX + deltaY * deltaY + deltaZ * deltaZ,
  );

  return distance;
};

export const getDetectionIcon = (
  detection: DetectionData,
  isScanning: boolean = false,
  isSelected: boolean = false,
): string => {
  if (isScanning) return "scanning-detection-icon";
  if (isSelected) return "selected-detection-icon";
  if (detection.is_confirmed) return "hostile-uav-icon";
  if (detection.is_approaching) return "approached-detection-icon";
  if (detection.source === "sentinel") return "unknown-uav-icon";
  return "unknown-external-uav-icon";
};

export const getIconSpritePosition = (
  iconName: string,
): { x: number; y: number; width: number; height: number } => {
  const iconMap: Record<
    string,
    { x: number; y: number; width: number; height: number }
  > = {
    "unknown-uav-icon": { x: 0, y: 109, width: 84, height: 83 },
    "unknown-external-uav-icon": { x: 252, y: 109, width: 84, height: 84 },
    "hostile-uav-icon": { x: 420, y: 109, width: 96, height: 95 },
    "approached-detection-icon": { x: 865, y: 28, width: 80, height: 81 },
    "selected-detection-icon": { x: 168, y: 109, width: 84, height: 84 },
    "scanning-detection-icon": { x: 84, y: 109, width: 84, height: 84 },
  };

  return iconMap[iconName] || iconMap["unknown-external-uav-icon"];
};

export const calculateRingDistance = (
  distance: number,
  maxRange: number = 2500,
): number => {
  if (distance <= 625) return 1;
  if (distance <= 1250) return 2;
  if (distance <= 1875) return 3;
  if (distance <= maxRange) return 4;
  return 0;
};

export const formatDistance = (distance: number): string => {
  if (distance < 1000) {
    return `${Math.round(distance)}m`;
  }
  return `${(distance / 1000).toFixed(1)}km`;
};

export const formatAltitude = (altitude: number): string => {
  const sign = altitude >= 0 ? "+" : "";
  return `${sign}${Math.round(altitude)}m`;
};
