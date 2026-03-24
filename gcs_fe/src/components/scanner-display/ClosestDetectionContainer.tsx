import React from "react";
import { DetectionData } from "../../types/types";
import { calculate3DDistance } from "../../utils/geometryUtils";
import { SentinelData } from "./types";
import "./scanner-display.css";

interface ClosestDetectionContainerProps {
  detection: DetectionData | null;
  agentData: SentinelData | null;
}

const getDetectionTypeForThreat = (detection: DetectionData): string => {
  if (detection.is_confirmed) {
    return "hostile-threats";
  }
  if (detection.is_approaching) {
    return "approached-threats";
  }
  if (detection.source === "sentinel") {
    return "threats-unknown";
  }
  return "threats-external";
};

const getColorClassFromThreatType = (threatType: string): string => {
  if (threatType === "hostile-threats") {
    return "text-detection-color-red";
  }
  if (threatType === "approached-threats") {
    return "text-detection-color-blue";
  }
  if (threatType === "threats-external") {
    return "text-detection-color-green";
  }
  return "text-detection-color-pink";
};

const ClosestDetectionContainer: React.FC<ClosestDetectionContainerProps> = ({
  detection,
  agentData,
}) => {
  const threatType = detection
    ? getDetectionTypeForThreat(detection)
    : "threats-unknown";
  const iconSrc = `/icons/${threatType}-icon.png`;
  const detectionId = detection ? detection.track_id : "0";
  const distanceFromAgent =
    detection && agentData
      ? `${calculate3DDistance(
          {
            lat: agentData.latitude,
            lon: agentData.longitude,
            alt: agentData.altitude,
          },
          {
            lat: detection.latitude,
            lon: detection.longitude,
            alt: detection.altitude,
          },
        ).toFixed(0)}m`
      : "N/A";

  const altitude = detection ? `${detection.altitude.toFixed(0)}m` : "N/A";

  const velocity2D = detection
    ? `${(detection.horizontal_velocity || 0).toFixed(0)} m/s`
    : "N/A";
  const details: Record<string, string> = {
    "ALTITUDE (AMSL)": altitude,
    VELOCITY: velocity2D,
  };

  const colorClass = getColorClassFromThreatType(threatType);

  if (!detection) {
    return null;
  }

  return (
    <div id="closest-detection-wrapper" className="closest-detection-wrapper">
      <div
        id="closest-detection-container"
        className="closest-detection-container grid grid-cols-2 gap-1"
      >
        <div>
          <img
            src={iconSrc}
            alt={`Threat ${detectionId}`}
            className="closest-detection-icon"
          />
        </div>
        <div>
          <span className="closest-detection-id">{detectionId}</span>
        </div>

        <div className={`text-detection-title ${colorClass}`}>DISTANCE</div>
        <div className="text-detection-value">{distanceFromAgent}</div>

        {Object.entries(details).map(([title, value]) => (
          <React.Fragment key={title}>
            <div className={`text-detection-title ${colorClass}`}>{title}</div>
            <div className="text-detection-value">{value}</div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default ClosestDetectionContainer;
