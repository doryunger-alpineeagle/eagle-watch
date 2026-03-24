import React from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";
import { checkAgentsStatus } from "../utils/agentStatusHelpers";

interface AgentNameCellProps {
  agentId: string;
  agentType: string;
}

const AgentNameCell: React.FC<AgentNameCellProps> = React.memo(
  ({ agentId, agentType }) => {
    const activeAgents = useSelector(
      (state: RootState) => state.swarmData.activeNodes,
    );

    const iconPath = checkAgentsStatus(agentId, activeAgents, agentType, true);

    return (
      <div className="font-roboto text-textPrimary text-[14px] mt-[5px] pl-[14px] flex items-center tracking-wide font-semibold">
        {iconPath && (
          <img
            src={iconPath as string}
            alt="Agent Icon"
            className="w-[24px] h-[18px] mr-2"
          />
        )}
        {agentId}
      </div>
    );
  },
);

AgentNameCell.displayName = "AgentNameCell";
AgentNameCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
};

export default AgentNameCell;
