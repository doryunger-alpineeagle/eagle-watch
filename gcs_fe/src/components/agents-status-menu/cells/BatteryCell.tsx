import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";
import { batteryIcon } from "../../map/map-utils/svgCreator";

interface BatteryCellProps {
  agentId: string;
  agentType: string;
}

const BatteryCell: React.FC<BatteryCellProps> = React.memo(({ agentId }) => {
  const battery = useSelector(
    (state: RootState) => state.agentStatus.processedData[agentId]?.battery,
  );

  const hasBatteryData =
    battery && battery.value !== undefined && battery.value !== null;
  const batteryValue = battery?.value ?? 0;
  const batteryDisplay = battery?.display || "N/A";

  const showBlinkingCross = !hasBatteryData || batteryDisplay === "N/A";

  const batteryIconSvg = batteryIcon(
    hasBatteryData ? batteryValue : 0,
    "#FDFDFD",
    22,
    20,
  );

  return (
    <div className="flex items-center gap-2.5 mt-[3px] relative left-[8px] pl-[8px]">
      <div style={{ position: "relative", display: "inline-block" }}>
        <div
          dangerouslySetInnerHTML={{ __html: batteryIconSvg }}
          className="w-[22px] h-[20px]"
        />
        {showBlinkingCross && (
          <span
            className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-red-600 font-semibold text-[18px] blink-warning"
            style={{ lineHeight: 1 }}
          >
            X
          </span>
        )}
      </div>
      <span className="font-roboto text-textPrimary font-semibold text-[12px]">
        {batteryDisplay}
      </span>
    </div>
  );
});

BatteryCell.displayName = "BatteryCell";
BatteryCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default BatteryCell;
