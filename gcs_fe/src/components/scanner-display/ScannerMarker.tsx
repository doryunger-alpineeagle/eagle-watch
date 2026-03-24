import React from "react";
import { ScannerPosition } from "./types";
import store from "../../store";
import { updateMarkerScanning } from "../../store/mapMarkersSlice";
import { pinIcon } from "../map/map-utils/svgCreator";
import {
  MARKER_COLORS,
  SCANNING_COLORS,
} from "../map/map-utils/mapMarkers/constants";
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

export interface ScannerMarkerProps {
  markerId: string;
  label: number;
  position: ScannerPosition;
  isScanning?: boolean;
  size?: number;
  frustumData?: {
    minAltitude: number;
    maxAltitude: number;
    minAzimuth: number;
    maxAzimuth: number;
    maxRange: number;
  } | null;
  dynamicFrustumData?: {
    minAzimuth: number;
    maxAzimuth: number;
    maxRange: number;
    minAltitude: number;
    maxAltitude: number;
    radarYawOffset: number;
  } | null;
}

export const ScannerMarker: React.FC<ScannerMarkerProps> = ({
  markerId,
  label,
  position,
  isScanning = false,
  size = 28,
  frustumData,
  dynamicFrustumData,
}) => {
  if (!position.isValid) {
    return null;
  }

  const baseZIndex = 5;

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

  const colorArray = isScanning ? SCANNING_COLORS : MARKER_COLORS;
  const markerColor = colorArray[label - 1] || colorArray[0];

  const handleMarkerClick = () => {
    store.dispatch(
      updateMarkerScanning({
        markerId: markerId,
        scanning: !isScanning,
      }),
    );
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      e.nativeEvent &&
      typeof (e.nativeEvent as MouseEvent).stopImmediatePropagation ===
        "function"
    ) {
      (e.nativeEvent as MouseEvent).stopImmediatePropagation();
    }
    return false;
  };

  const MAX_RANGE = 2000;
  const distanceRatio = Math.min(position.distance / MAX_RANGE, 1);

  const MIN_SCALE_MARKER = 0.75;
  const MAX_SCALE_MARKER = 1.3;
  const MIN_SCALE_BASE = 0.5;
  const MAX_SCALE_BASE = 1;
  const markerScale =
    MAX_SCALE_MARKER - distanceRatio * (MAX_SCALE_MARKER - MIN_SCALE_MARKER);
  const baseScale =
    MAX_SCALE_BASE - distanceRatio * (MAX_SCALE_BASE - MIN_SCALE_BASE);

  const altitudeZ = clampedAltitudeScreenPx;

  const projectedBase = project3DTo2D(position.x, position.y, 0);
  const projectedMarker = project3DTo2D(position.x, position.y, altitudeZ);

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
    const markerDisplayAngle =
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
    const markerDisplay360 = normalizeTo360(markerDisplayAngle);

    const radarMin360 = normalizeTo360(dynamicFrustumData.minAzimuth);
    const radarMax360 = normalizeTo360(dynamicFrustumData.maxAzimuth);
    const radarWraps = radarMin360 > radarMax360;

    let isWithinAzimuthRange;
    if (radarWraps) {
      const displaySpan = (frustumMax360 - frustumMin360 + 360) % 360;
      if (displaySpan <= 180) {
        isWithinAzimuthRange =
          markerDisplay360 >= frustumMin360 ||
          markerDisplay360 <= frustumMax360;
      } else {
        const gapMin = frustumMax360;
        const gapMax = frustumMin360;
        isWithinAzimuthRange = !(
          markerDisplay360 > gapMin && markerDisplay360 < gapMax
        );
      }
    } else {
      isWithinAzimuthRange =
        markerDisplay360 >= frustumMin360 && markerDisplay360 <= frustumMax360;
    }

    const isWithinDistanceRange =
      position.distance <= dynamicFrustumData.maxRange;

    const FRUSTUM_ALTITUDE_RANGE_M = 50;
    const markerRelativeAltitude = position.altitude ?? 0;
    const altitudeDifference = Math.abs(markerRelativeAltitude);

    const isWithinAltitudeRange =
      altitudeDifference <= FRUSTUM_ALTITUDE_RANGE_M;
    const isAboveFrustum = markerRelativeAltitude > FRUSTUM_ALTITUDE_RANGE_M;
    const isBelowFrustum = markerRelativeAltitude < -FRUSTUM_ALTITUDE_RANGE_M;

    const intersectsFrustum = isWithinAzimuthRange && isWithinDistanceRange;

    if (intersectsFrustum) {
      const MARKER_ABOVE_FRUSTUM_Z_INDEX = 20;
      const MARKER_WITHIN_FRUSTUM_Z_INDEX = 0;
      const MARKER_BELOW_FRUSTUM_Z_INDEX = 0;

      if (isBelowFrustum) {
        altitudeLineZIndex = MARKER_BELOW_FRUSTUM_Z_INDEX;
        baseZIndexAdjusted = MARKER_BELOW_FRUSTUM_Z_INDEX;
        iconZIndex = MARKER_BELOW_FRUSTUM_Z_INDEX;
      } else if (isWithinAltitudeRange) {
        altitudeLineZIndex = MARKER_WITHIN_FRUSTUM_Z_INDEX;
        baseZIndexAdjusted = MARKER_WITHIN_FRUSTUM_Z_INDEX;
        iconZIndex = MARKER_WITHIN_FRUSTUM_Z_INDEX;
      } else if (isAboveFrustum) {
        altitudeLineZIndex = MARKER_ABOVE_FRUSTUM_Z_INDEX - 3;
        baseZIndexAdjusted = MARKER_ABOVE_FRUSTUM_Z_INDEX - 5;
        iconZIndex = MARKER_ABOVE_FRUSTUM_Z_INDEX;
      } else {
        altitudeLineZIndex = MARKER_WITHIN_FRUSTUM_Z_INDEX;
        baseZIndexAdjusted = MARKER_WITHIN_FRUSTUM_Z_INDEX;
        iconZIndex = MARKER_WITHIN_FRUSTUM_Z_INDEX;
      }
    } else {
      iconZIndex = originalIconZIndex;
      altitudeLineZIndex = originalAltitudeLineZIndex;
      baseZIndexAdjusted = originalBaseZIndex;
    }
  }

  if (frustumData && !dynamicFrustumData) {
    const angle = Math.atan2(position.y, position.x) * (180 / Math.PI);
    let angleRelative = angle;
    if (angleRelative > 180) angleRelative -= 360;
    if (angleRelative < -180) angleRelative += 360;

    const isWithinAzimuthRange =
      angleRelative >= frustumData.minAzimuth &&
      angleRelative <= frustumData.maxAzimuth;
    const isWithinDistanceRange = position.distance <= frustumData.maxRange;
    const markerAltitude = position.altitude ?? 0;
    const isWithinAltitudeRange =
      markerAltitude >= frustumData.minAltitude &&
      markerAltitude <= frustumData.maxAltitude;

    const intersectsFrustum = isWithinAzimuthRange && isWithinDistanceRange;

    if (intersectsFrustum && isWithinAltitudeRange) {
      iconZIndex = 0;
      altitudeLineZIndex = 0;
      baseZIndexAdjusted = 0;
    } else if (intersectsFrustum) {
      altitudeLineZIndex = 0;
      baseZIndexAdjusted = 0;
    }
  }

  const pinContainerStyle: React.CSSProperties = {
    left: `calc(50% + ${projectedMarker.x}px)`,
    top: `calc(55% + ${projectedMarker.y}px)`,
    width: `${size}px`,
    height: `${size * 1.286}px`,
    zIndex: iconZIndex,
    transform: `translate(-50%, -100%) scaleY(${perspectiveScale}) scale(${markerScale * projectedMarker.scale})`,
    cursor: "pointer",
    position: "absolute",
  };

  const lineHeight = Math.abs(projectedMarker.y - projectedBase.y);
  const lineTopY = Math.min(projectedMarker.y, projectedBase.y);

  return (
    <>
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
                "--line-color": markerColor,
                backgroundColor: markerColor,
                opacity: 0.6,
                position: "absolute",
              } as React.CSSProperties
            }
            onContextMenu={handleContextMenu}
          />
          <div
            className="scanner-base-circle"
            style={
              {
                left: `calc(50% + ${projectedBase.x}px)`,
                top: `calc(50% + ${projectedBase.y}px)`,
                transform: `translate(-50%, -50%) scale(${baseScale * projectedBase.scale}) scaleY(${perspectiveScale})`,
                zIndex: baseZIndexAdjusted === 0 ? 0 : baseZIndexAdjusted + 3,
                backgroundColor: markerColor,
                "--glow-color": markerColor,
                position: "absolute",
              } as React.CSSProperties
            }
            onContextMenu={handleContextMenu}
          />
        </>
      )}
      <div
        className="scanner-marker-icon"
        style={pinContainerStyle}
        onClick={handleMarkerClick}
        onContextMenu={handleContextMenu}
        dangerouslySetInnerHTML={{ __html: pinIcon(markerColor) }}
      />
    </>
  );
};

export default ScannerMarker;
