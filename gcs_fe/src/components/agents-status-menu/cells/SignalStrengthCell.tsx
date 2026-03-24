import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";

interface SignalStrengthCellProps {
  agentId: string;
  agentType: string;
}

const SignalStrengthCell: React.FC<SignalStrengthCellProps> = React.memo(
  ({ agentId }) => {
    const signal = useSelector(
      (state: RootState) => state.agentStatus.processedData[agentId]?.signal,
    );

    const hasSignalData =
      signal && signal.value !== undefined && signal.value !== null;
    const signalDisplay = signal?.display || "N/A";
    const signalValue = signal?.value ?? 0;

    const showBlinkingCross = !hasSignalData || signalDisplay === "N/A";

    if (showBlinkingCross) {
      return (
        <div className="mt-[3px] relative left-[8px] pl-[8px]">
          <div style={{ position: "relative", display: "inline-block" }}>
            <img
              src="/icons/silvus-icon.png"
              alt="Silvus Signal"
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

    const getBars = (percentage: number) => {
      if (percentage >= 75) return 4;
      if (percentage >= 50) return 3;
      if (percentage >= 25) return 2;
      if (percentage > 0) return 1;
      return 0;
    };

    const activeBars = getBars(signalValue);

    return (
      <div className="pl-[8px] pt-[6px]">
        <div className="flex items-end gap-0.5">
          {[1, 2, 3, 4].map((bar) => (
            <div
              key={bar}
              className={`w-1 ${
                bar <= activeBars ? "bg-okDot" : "bg-gray-500 opacity-30"
              }`}
              style={{ height: `${bar * 3 + 3}px` }}
            />
          ))}
        </div>
      </div>
    );
  },
);

SignalStrengthCell.displayName = "SignalStrengthCell";
SignalStrengthCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default SignalStrengthCell;
