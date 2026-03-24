import { AgentWithStatus } from "./types";

export const getGPSReceptionDisplay = (agent: AgentWithStatus) => {
  if (!agent || !agent._isActive) {
    return { text: "N/A", color: "text-textPrimary" };
  }

  const gpsHealth = agent.gps_health as { status?: string };
  if (!gpsHealth || !gpsHealth.status) {
    return { text: "N/A", color: "text-textPrimary" };
  }

  const statusMap = {
    red: { text: "CRITICAL", color: "text-errorDot" },
    yellow: { text: "DEGRADED", color: "text-editText" },
    green: { text: "GOOD", color: "text-okDot" },
  };

  const status = gpsHealth.status as "red" | "yellow" | "green";
  return statusMap[status] || { text: "UNKNOWN", color: "text-textPrimary" };
};
