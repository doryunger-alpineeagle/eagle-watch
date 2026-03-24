import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";

interface GPSCellProps {
  agentId: string;
  agentType: string;
}

const GPSCell: React.FC<GPSCellProps> = React.memo(({ agentId }) => {
  const gps = useSelector(
    (state: RootState) => state.agentStatus.processedData[agentId]?.gps,
  );

  const hasGPSData = gps && gps.display && gps.display !== "UNKNOWN";
  const gpsDisplay = gps?.display || "UNKNOWN";
  const gpsStatus = gps?.status || "lost";

  let color = "text-textPrimary";
  if (gpsStatus === "good") {
    color = "text-okDot";
  } else if (gpsStatus === "weak") {
    color = "text-yellow-500";
  } else if (gpsStatus === "lost") {
    color = "text-offlineText";
  }

  const showBlinkingCross = !hasGPSData || gpsDisplay === "UNKNOWN";

  if (showBlinkingCross) {
    return (
      <div className="mt-[3px] relative left-[8px] pl-[8px]">
        <div style={{ position: "relative", display: "inline-block" }}>
          <img
            src="/icons/gps-status-icon.png"
            alt="GPS Status"
            className="w-[16px] h-[16px]"
          />
          <span
            className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-red-600 font-semibold text-[16px] blink-warning"
            style={{ lineHeight: 1 }}
          >
            X
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`font-roboto ${color} text-[12px] mt-[3px] pl-[8px] font-semibold`}
    >
      {gpsDisplay}
    </div>
  );
});

GPSCell.displayName = "GPSCell";
GPSCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default GPSCell;
