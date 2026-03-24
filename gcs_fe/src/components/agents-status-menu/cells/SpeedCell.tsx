import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";

interface SpeedCellProps {
  agentId: string;
  agentType: string;
}

const SpeedCell: React.FC<SpeedCellProps> = React.memo(({ agentId }) => {
  const agentData = useSelector((state: RootState) => {
    return state.swarmData.agentsData[agentId] as
      | Record<string, unknown>
      | undefined;
  });

  const speed = useMemo(() => {
    if (!agentData) {
      return "N/A";
    }
    const speedValue = agentData.speed as number | undefined;
    if (speedValue === undefined || speedValue === null) {
      return "N/A";
    }
    return `${Math.round(speedValue)}m/s`;
  }, [agentData]);

  return (
    <div className="font-roboto text-textPrimary text-[12px] pl-[8px] mt-[3px] flex items-center">
      {speed}
    </div>
  );
});

SpeedCell.displayName = "SpeedCell";
SpeedCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default SpeedCell;
