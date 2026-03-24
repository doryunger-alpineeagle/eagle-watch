import { checkAgentsStatus } from "../../agents-status-menu/utils/agentStatusHelpers";

export const getAgentIconWithPendingState = (
  agentId: string,
  isRemovalPending: boolean,
  isAdditionPending: boolean,
  activeAgents: string[],
  agentType: string,
) => {
  const baseIcon = checkAgentsStatus(agentId, activeAgents, agentType, true);

  if (isRemovalPending) {
    if (agentType === "mr") {
      return "/icons/agent-mr-remove-pending-icon.png";
    } else {
      return "/icons/agent-icon-remove-pending.png";
    }
  }

  if (isAdditionPending) {
    if (agentType === "mr") {
      return "/icons/agent-mr-add-pending-icon.png";
    } else {
      return "/icons/agent-icon-add-pending.png";
    }
  }

  return baseIcon;
};

export const getAgentTitle = (
  isPendingAddition: boolean,
  isRemovalPending: boolean,
  isAdditionPending: boolean,
  onRemove?: boolean,
  onAdd?: boolean,
) => {
  if (isPendingAddition) {
    return "Agent addition pending...";
  }
  if (isRemovalPending) {
    return "Agent removal pending...";
  }
  if (isAdditionPending) {
    return "Agent addition pending...";
  }
  if (onRemove) {
    return "Click to remove agent";
  }
  if (onAdd) {
    return "Click to add agent to swarm";
  }
  return "";
};
