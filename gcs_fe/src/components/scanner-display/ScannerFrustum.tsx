import React from "react";
import "./scanner-display.css";

interface ScannerFrustumProps {
  minAzimuth?: number;
  maxAzimuth?: number;
  minElevation?: number;
  maxElevation?: number;
  maxRange?: number;
}

export const ScannerFrustum: React.FC<ScannerFrustumProps> = ({
  minAzimuth = -60,
  maxAzimuth = 60,
  maxRange = 2000,
}) => {
  const MAX_RANGE = 2000;
  const EFFECTIVE_RADIUS = 170.5;
  const RADAR_SCALE = EFFECTIVE_RADIUS / MAX_RANGE;

  const radarYawOffset = process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET
    ? parseInt(process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET)
    : 0;

  const FAR_DISTANCE_M = Math.min(maxRange, MAX_RANGE);
  const FAR_DISTANCE = FAR_DISTANCE_M * RADAR_SCALE;

  const INNER_NEAR_DISTANCE_M = 600;
  const INNER_FAR_DISTANCE_M = 1900;
  const INNER_NEAR_DISTANCE = INNER_NEAR_DISTANCE_M * RADAR_SCALE;
  const INNER_FAR_DISTANCE = INNER_FAR_DISTANCE_M * RADAR_SCALE;

  const startAngle = minAzimuth + radarYawOffset;
  const endAngle = maxAzimuth + radarYawOffset;
  const starInnerAngle = startAngle + 5;
  const endInnerAngle = endAngle - 5;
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

  const sweepFlag = endAngle > startAngle ? 1 : 0;
  const sweepFlagInner = endInnerAngle > starInnerAngle ? 1 : 0;
  const largeArcFlag = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  const largeArcFlagInner =
    Math.abs(endInnerAngle - starInnerAngle) > 180 ? 1 : 0;

  const midpointAngle = (startAngle + endAngle) / 2;
  const midpointAngleRad = (midpointAngle * Math.PI) / 180;
  const INNER_START_OFFSET_DISTANCE = INNER_NEAR_DISTANCE * 0.3;
  const innerStartOffsetX =
    centerX +
    INNER_START_OFFSET_DISTANCE * Math.cos(midpointAngleRad - Math.PI / 2);
  const innerStartOffsetY =
    centerY +
    INNER_START_OFFSET_DISTANCE * Math.sin(midpointAngleRad - Math.PI / 2);

  const outerFrustumPath = `M ${centerX} ${centerY} L ${farStartX} ${farStartY} A ${FAR_DISTANCE} ${FAR_DISTANCE} 0 ${largeArcFlag} ${sweepFlag} ${farEndX} ${farEndY} L ${centerX} ${centerY}`;
  const innerFrustumPath = `M ${innerStartOffsetX} ${innerStartOffsetY} L ${innerFarStartX} ${innerFarStartY} A ${INNER_FAR_DISTANCE} ${INNER_FAR_DISTANCE} 0 ${largeArcFlagInner} ${sweepFlagInner} ${innerFarEndX} ${innerFarEndY} L ${innerStartOffsetX} ${innerStartOffsetY}`;

  return (
    <div className="scanner-frustum-container">
      <svg
        width="341"
        height="341"
        viewBox="-170.5 -170.5 341 341"
        style={{ overflow: "visible" }}
      >
        <path
          d={outerFrustumPath}
          fill="none"
          stroke="#00aaff"
          strokeWidth="3"
          style={{
            filter:
              "drop-shadow(0 0 8px rgba(0, 170, 255, 1)) drop-shadow(0 0 16px rgba(0, 170, 255, 0.8))",
          }}
        />
        <path
          d={innerFrustumPath}
          fill="none"
          stroke="#00aaff"
          strokeWidth="3"
          style={{
            filter:
              "drop-shadow(0 0 8px rgba(0, 170, 255, 1)) drop-shadow(0 0 16px rgba(0, 170, 255, 0.8))",
          }}
        />
        <line
          x1={innerStartOffsetX}
          y1={innerStartOffsetY}
          x2={centerX}
          y2={centerY}
          stroke="#00aaff"
          strokeWidth="3"
          style={{
            filter:
              "drop-shadow(0 0 8px rgba(0, 170, 255, 1)) drop-shadow(0 0 16px rgba(0, 170, 255, 0.8))",
          }}
        />
        <line
          x1={innerFarStartX}
          y1={innerFarStartY}
          x2={farStartX}
          y2={farStartY}
          stroke="#00aaff"
          strokeWidth="3"
          style={{
            filter:
              "drop-shadow(0 0 8px rgba(0, 170, 255, 1)) drop-shadow(0 0 16px rgba(0, 170, 255, 0.8))",
          }}
        />
        <line
          x1={innerFarEndX}
          y1={innerFarEndY}
          x2={farEndX}
          y2={farEndY}
          stroke="#00aaff"
          strokeWidth="3"
          style={{
            filter:
              "drop-shadow(0 0 8px rgba(0, 170, 255, 1)) drop-shadow(0 0 16px rgba(0, 170, 255, 0.8))",
          }}
        />
      </svg>
    </div>
  );
};
