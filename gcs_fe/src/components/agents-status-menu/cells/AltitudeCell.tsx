import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";

interface AltitudeCellProps {
  agentId: string;
  agentType: string;
}

const AltitudeCell: React.FC<AltitudeCellProps> = React.memo(({ agentId }) => {
  const agentData = useSelector((state: RootState) => {
    return state.swarmData.agentsData[agentId] as
      | Record<string, unknown>
      | undefined;
  });

  const altitude = useMemo(() => {
    if (!agentData || !agentData.global_position) {
      return "N/A";
    }
    const position = agentData.global_position as {
      alt?: number;
    };
    if (position.alt === undefined || position.alt === null) {
      return "N/A";
    }
    return `${Math.round(position.alt)}m`;
  }, [agentData]);

  return (
    <div className="font-roboto text-textPrimary text-[12px] pl-[8px] mt-[3px] flex items-center">
      {altitude}
    </div>
  );
});

AltitudeCell.displayName = "AltitudeCell";
AltitudeCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default AltitudeCell;
