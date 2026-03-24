export const checkAgentsStatus = (
  agentName: string,
  activeAgents: string[],
  agentType: string,
  returnIcon: boolean,
) => {
  if (returnIcon) {
    if (agentType === "uav") {
      return activeAgents && activeAgents.includes(agentName)
        ? "/icons/agent-icon.png"
        : "/icons/vtol-icon.png";
    }
    if (agentType === "mr") {
      return activeAgents && activeAgents.includes(agentName)
        ? "/icons/agent-mr-icon.png"
        : "/icons/mr-icon.png";
    }
    return "/icons/vtol-icon.png";
  }
  if (activeAgents && activeAgents.includes(agentName)) {
    return "ACTIVE";
  }
  return "OFFLINE";
};
