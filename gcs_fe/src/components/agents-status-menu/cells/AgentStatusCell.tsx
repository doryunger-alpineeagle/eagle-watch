import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";

interface AgentStatusCellProps {
  agentId: string;
  agentType: string;
}

const AgentStatusCell: React.FC<AgentStatusCellProps> = React.memo(
  ({ agentId }) => {
    const connection = useSelector(
      (state: RootState) =>
        state.agentStatus.processedData[agentId]?.connection,
    );

    const isOnline = connection?.status === "online";
    const display = connection?.display || "OFFLINE";

    return (
      <div
        className={`font-roboto ${isOnline ? "text-buttonTextAvailable" : "text-offlineText"} text-[12px] mt-[3px] pl-[8px] font-semibold flex items-center`}
      >
        {display}
      </div>
    );
  },
);

AgentStatusCell.displayName = "AgentStatusCell";
AgentStatusCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default AgentStatusCell;
