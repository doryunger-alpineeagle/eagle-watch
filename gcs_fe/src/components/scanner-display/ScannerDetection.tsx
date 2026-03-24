import React from "react";
import { DetectionData } from "../../types/types";
import { ScannerPosition } from "./types";
import "./scanner-display.css";

const project3DTo2D = (x: number, y: number, z: number = 0) => {
  const rotationAngleRad = (65 * Math.PI) / 180;
  const perspective = 1000;

  const rotatedY =
    y * Math.cos(rotationAngleRad) - z * Math.sin(rotationAngleRad);
  const rotatedZ =
    y * Math.sin(rotationAngleRad) + z * Math.cos(rotationAngleRad);

  const scale = perspective / (perspective - rotatedZ);

  return {
    x: x,
    y: rotatedY * scale,
    scale: scale,
  };
};

const getDetectionTypeForThreat = (detection: DetectionData): string => {
  if (detection.is_confirmed) {
    return "hostile-threats";
  } else if (detection.is_approaching) {
    return "approached-threats";
  } else if (detection.source === "sentinel") {
    return "threats-unknown";
  } else {
    return "threats-external";
  }
};

export interface ScannerDetectionProps {
  detection: DetectionData;
  position: ScannerPosition;
  isScanning?: boolean;
  isSelected?: boolean;
  size?: number;
  dynamicFrustumData?: {
    minAzimuth: number;
    maxAzimuth: number;
    maxRange: number;
    minAltitude: number;
    maxAltitude: number;
    radarYawOffset: number;
  } | null;
}

export const ScannerDetection: React.FC<ScannerDetectionProps> = ({
  detection,
  position,
  isScanning = false,
  isSelected = false,
  size = 28,
  dynamicFrustumData,
}) => {
  if (!position.isValid) {
    return null;
  }

  const baseZIndex = 5;

  const threatType = getDetectionTypeForThreat(detection);
  const iconSrc = `/icons/${threatType}-icon.png`;

  let lineColor = "#f63b82";
  let baseCircleClass = "base-circle-pink";

  if (isScanning) {
    lineColor = "#ffa500";
    baseCircleClass = "base-circle-orange";
  } else if (isSelected) {
    lineColor = "#ff00ff";
    baseCircleClass = "base-circle-magenta";
  } else if (detection.is_confirmed) {
    lineColor = "#ff0000";
    baseCircleClass = "base-circle-red";
  } else if (detection.is_approaching) {
    lineColor = "#ffa500";
    baseCircleClass = "base-circle-orange";
  } else if (detection.source === "sentinel") {
    lineColor = "#f63b82";
    baseCircleClass = "base-circle-pink";
  } else {
    lineColor = "#8bf4b6";
    baseCircleClass = "base-circle-green";
  }

  const ALTITUDE_MIN_SCREEN_PX = 10;
  const ALTITUDE_MAX_SCREEN_PX = 150;
  const ALTITUDE_DISPLAY_RANGE_METERS = 1000;
  const ALTITUDE_METERS_PER_SCREEN_PX =
    ALTITUDE_DISPLAY_RANGE_METERS / ALTITUDE_MAX_SCREEN_PX;

  const altitudeValue = position.altitude ?? 0;

  const altitudeScreenPx = altitudeValue / ALTITUDE_METERS_PER_SCREEN_PX;

  const clampedAltitudeScreenPx =
    altitudeScreenPx === 0
      ? 0
      : Math.sign(altitudeScreenPx) *
        Math.min(
          Math.max(Math.abs(altitudeScreenPx), ALTITUDE_MIN_SCREEN_PX),
          ALTITUDE_MAX_SCREEN_PX,
        );

  const altitudeOffsetPx = clampedAltitudeScreenPx;

  const MAX_RANGE = 2000;
  const distanceRatio = Math.min(position.distance / MAX_RANGE, 1);

  const MIN_SCALE_DETECTION = 0.5;
  const MAX_SCALE_DETECTION = 1.2;
  const MIN_SCALE_BASE = 0.5;
  const MAX_SCALE_BASE = 1;
  const scale =
    MAX_SCALE_DETECTION -
    distanceRatio * (MAX_SCALE_DETECTION - MIN_SCALE_DETECTION);
  const baseScale =
    MAX_SCALE_BASE - distanceRatio * (MAX_SCALE_BASE - MIN_SCALE_BASE);

  const altitudeZ = clampedAltitudeScreenPx;

  const projectedBase = project3DTo2D(position.x, position.y, 0);
  const projectedDetection = project3DTo2D(position.x, position.y, altitudeZ);

  const rotationAngleDeg = 65;
  const perspectiveScale = Math.cos((rotationAngleDeg * Math.PI) / 180);
  const isAbove = altitudeValue > 0;

  const originalIconZIndex = isAbove ? 10 : -1;
  const originalAltitudeLineZIndex = isAbove ? 7 : -2;
  const originalBaseZIndex = baseZIndex;

  let iconZIndex = originalIconZIndex;
  let altitudeLineZIndex = originalAltitudeLineZIndex;
  let baseZIndexAdjusted = originalBaseZIndex;

  if (dynamicFrustumData) {
    const detectionDisplayAngle =
      Math.atan2(position.y, position.x) * (180 / Math.PI);

    const normalizeTo360 = (angle: number): number => {
      while (angle < 0) angle += 360;
      while (angle >= 360) angle -= 360;
      return angle;
    };

    const frustumMinDisplay =
      dynamicFrustumData.minAzimuth + dynamicFrustumData.radarYawOffset;
    const frustumMaxDisplay =
      dynamicFrustumData.maxAzimuth + dynamicFrustumData.radarYawOffset;

    const frustumMin360 = normalizeTo360(frustumMinDisplay);
    const frustumMax360 = normalizeTo360(frustumMaxDisplay);
    const detectionDisplay360 = normalizeTo360(detectionDisplayAngle);

    const radarMin360 = normalizeTo360(dynamicFrustumData.minAzimuth);
    const radarMax360 = normalizeTo360(dynamicFrustumData.maxAzimuth);
    const radarWraps = radarMin360 > radarMax360;

    let isWithinAzimuthRange;
    if (radarWraps) {
      const displaySpan = (frustumMax360 - frustumMin360 + 360) % 360;
      if (displaySpan <= 180) {
        isWithinAzimuthRange =
          detectionDisplay360 >= frustumMin360 ||
          detectionDisplay360 <= frustumMax360;
      } else {
        const gapMin = frustumMax360;
        const gapMax = frustumMin360;
        isWithinAzimuthRange = !(
          detectionDisplay360 > gapMin && detectionDisplay360 < gapMax
        );
      }
    } else {
      isWithinAzimuthRange =
        detectionDisplay360 >= frustumMin360 &&
        detectionDisplay360 <= frustumMax360;
    }

    const isWithinDistanceRange =
      position.distance <= dynamicFrustumData.maxRange;

    const FRUSTUM_ALTITUDE_RANGE_M = 50;
    const detectionRelativeAltitude = position.altitude ?? 0;
    const altitudeDifference = Math.abs(detectionRelativeAltitude);

    const isWithinAltitudeRange =
      altitudeDifference <= FRUSTUM_ALTITUDE_RANGE_M;
    const isAboveFrustum = detectionRelativeAltitude > FRUSTUM_ALTITUDE_RANGE_M;
    const isBelowFrustum =
      detectionRelativeAltitude < -FRUSTUM_ALTITUDE_RANGE_M;

    const intersectsFrustum = isWithinAzimuthRange && isWithinDistanceRange;

    if (intersectsFrustum) {
      const DETECTION_ABOVE_FRUSTUM_Z_INDEX = 20;
      const DETECTION_WITHIN_FRUSTUM_Z_INDEX = 10;

      if (isBelowFrustum) {
        altitudeLineZIndex = 0;
        baseZIndexAdjusted = 0;
        iconZIndex = 0;
      } else if (isWithinAltitudeRange) {
        altitudeLineZIndex = DETECTION_WITHIN_FRUSTUM_Z_INDEX - 3;
        baseZIndexAdjusted = DETECTION_WITHIN_FRUSTUM_Z_INDEX - 5;
        iconZIndex = DETECTION_WITHIN_FRUSTUM_Z_INDEX;
      } else if (isAboveFrustum) {
        altitudeLineZIndex = DETECTION_ABOVE_FRUSTUM_Z_INDEX - 3;
        baseZIndexAdjusted = DETECTION_ABOVE_FRUSTUM_Z_INDEX - 5;
        iconZIndex = DETECTION_ABOVE_FRUSTUM_Z_INDEX;
      }
    } else {
      iconZIndex = originalIconZIndex;
      altitudeLineZIndex = originalAltitudeLineZIndex;
      baseZIndexAdjusted = originalBaseZIndex;
    }
  }

  const detectionStyle: React.CSSProperties = {
    left: `calc(50% + ${projectedDetection.x}px)`,
    top: `${isAbove ? `calc(55% + ${projectedDetection.y}px)` : `calc(51% + ${projectedDetection.y}px)`}`,
    width: `${size}px`,
    height: `${size}px`,
    zIndex: iconZIndex,
    transform: `translate(-50%, -50%) scaleY(${perspectiveScale}) scale(${scale})`,
    position: "absolute",
  };

  if (isScanning) {
    const time = Date.now() * 0.003;
    const pulseScale = 0.8 + 0.4 * Math.sin(time);
    detectionStyle.transform = `translate(-50%, -50%) scaleY(${perspectiveScale}) scale(${pulseScale * scale})`;
  }

  if (isSelected) {
    detectionStyle.filter = "drop-shadow(0 0 6px rgba(217, 43, 242, 0.8))";
  } else if (detection.is_confirmed) {
    detectionStyle.filter = "drop-shadow(0 0 6px rgba(218, 76, 33, 0.8))";
  } else if (detection.is_approaching) {
    detectionStyle.filter = "drop-shadow(0 0 6px rgba(231, 159, 136, 0.8))";
  } else {
    detectionStyle.filter = "drop-shadow(0 0 4px rgba(245, 53, 131, 0.6))";
  }

  const labelOffsetY = isAbove
    ? projectedDetection.y - size - 15
    : projectedDetection.y + 10;

  const lineHeight = Math.abs(projectedDetection.y - projectedBase.y);
  const lineTopY = Math.min(projectedDetection.y, projectedBase.y);

  return (
    <>
      <div
        className="scanner-detection-label"
        style={{
          left: `calc(50% + ${projectedDetection.x}px)`,
          top: `${isAbove ? `calc(57% + ${labelOffsetY}px)` : `calc(50.3% + ${labelOffsetY}px)`}`,
          zIndex: baseZIndex + 6,
          transform: `translateX(-50%) scale(${scale})`,
          color: "#ffffff",
          fontWeight: "bold",
          fontSize: "14px",
          textShadow: "0 0 3px #000000, 1px 1px 2px #000000",
          position: "absolute",
          pointerEvents: "none",
        }}
      >
        {detection.track_id}
      </div>
      {altitudeOffsetPx !== 0 && (
        <>
          <div
            className="scanner-altitude-line"
            style={
              {
                left: `calc(50% + ${projectedBase.x}px)`,
                top: `calc(50% + ${lineTopY}px)`,
                width: "2px",
                height: `${Math.max(lineHeight, 2)}px`,
                transform: `translateX(-50%)`,
                zIndex: altitudeLineZIndex,
                "--line-color": lineColor,
                backgroundColor: lineColor,
                opacity: 0.6,
              } as React.CSSProperties
            }
          />
          <div
            className={`scanner-base-circle ${baseCircleClass}`}
            style={
              {
                left: `calc(50% + ${projectedBase.x}px)`,
                top: `calc(50% + ${projectedBase.y}px)`,
                transform: `translate(-50%, -50%) scale(${baseScale * projectedBase.scale}) scaleY(${perspectiveScale})`,
                zIndex: baseZIndexAdjusted === 0 ? 0 : baseZIndexAdjusted + 3,
                backgroundColor: lineColor,
                "--glow-color": lineColor,
              } as React.CSSProperties
            }
          />
        </>
      )}
      <img
        src={iconSrc}
        alt={`Detection ${detection.track_id}`}
        className="scanner-detection-icon"
        style={detectionStyle}
      />
    </>
  );
};

export default ScannerDetection;
