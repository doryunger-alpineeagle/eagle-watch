import React from "react";
import {
  getAgentIconWithPendingState,
  getAgentTitle,
} from "../helpers/agentIconHelpers";

interface SwarmAgentCellProps {
  agentId: string;
  agentName: string;
  agentType: string;
  activeAgents: string[];
  isRemovalPending: boolean;
  isAdditionPending: boolean;
  isPendingAddition?: boolean;
  onClick?: () => void;
  className?: string;
}

const SwarmAgentCell: React.FC<SwarmAgentCellProps> = ({
  agentId,
  agentName,
  agentType,
  activeAgents,
  isRemovalPending,
  isAdditionPending,
  isPendingAddition = false,
  onClick,
  className = "",
}) => {
  const agentIcon = getAgentIconWithPendingState(
    agentId,
    isRemovalPending,
    isAdditionPending,
    activeAgents,
    agentType,
  );

  const title = getAgentTitle(
    isPendingAddition,
    isRemovalPending,
    isAdditionPending,
    !!onClick,
    !!onClick,
  );

  const baseClassName = `swarm-agent-cell flex flex-col items-center justify-center p-1 w-[60px] ${
    isPendingAddition ? "" : "cursor-pointer"
  } ${className}`;

  return (
    <div className={baseClassName} onClick={onClick} title={title}>
      <div className="font-roboto text-[18px] text-textPrimary font-bold tracking-widest text-center mb-2">
        {agentName}
      </div>
      <img
        src={agentIcon}
        alt={agentName}
        className="h-[28px] w-[35px] mx-auto"
      />
    </div>
  );
};

export default SwarmAgentCell;
