import React from "react";
import { SentinelData } from "./types";
import "./scanner-display.css";

interface SentinelDataContainerProps {
  agentData: SentinelData | null;
  agentId: string;
}

const getAgentIcon = (agentType: string): string => {
  if (agentType === "uav") {
    return "/icons/agent-icon.png";
  }
  if (agentType === "mr") {
    return "/icons/agent-mr-icon.png";
  }
  return "/icons/vtol-icon.png";
};

const SentinelDataContainer: React.FC<SentinelDataContainerProps> = ({
  agentData,
  agentId,
}) => {
  const agentType = agentData?.agentType || "uav";
  const iconSrc = getAgentIcon(agentType);

  const altitudeMASL = agentData ? `${agentData.altitude.toFixed(0)}m` : "N/A";
  const speed = agentData ? `${(agentData.speed || 0).toFixed(0)} m/s` : "N/A";

  const details: Record<string, string> = {
    "ALTITUDE (AMSL)": altitudeMASL,
  };

  if (agentData?.hgl !== undefined) {
    details["ALTITUDE (AGL)"] = `${agentData.hgl.toFixed(0)}m`;
  } else if (agentData?.homeAltitude) {
    const altitudeAGL = `${(agentData.altitude - agentData.homeAltitude).toFixed(0)}m`;
    details["ALTITUDE (AGL)"] = altitudeAGL;
  }

  details["GROUND SPEED"] = speed;

  return (
    <div id="sentinel-data-wrapper" className="sentinel-data-wrapper">
      <div
        id="sentinel-data-container"
        className="sentinel-data-container grid grid-cols-2 gap-1"
      >
        <div>
          <img
            src={iconSrc}
            alt={`Agent ${agentId}`}
            className="sentinel-agent-icon"
          />
        </div>
        <div>
          <span className="sentinel-agent-id">{agentId}</span>
        </div>

        {Object.entries(details).map(([title, value]) => (
          <React.Fragment key={title}>
            <div className="text-sentinel-data-title">{title}</div>
            <div className="text-detection-value">{value}</div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default SentinelDataContainer;
