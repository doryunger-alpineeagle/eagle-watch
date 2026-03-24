import store from "../store";
import { AlertObject } from "../types";

const RESOLUTION_TIMEOUT = 30 * 1000;

export function isAlertActive(alert: AlertObject, agentId: string): boolean {
  const state = store.getState();

  if (alert.alertType === "MONITORING" && alert.airframeComponent) {
    const rawAgentData = state.swarmData.agentsData[agentId] as
      | Record<string, unknown>
      | undefined;
    const monitoring = rawAgentData?.monitoring as
      | { failures?: Record<string, unknown> }
      | undefined;
    if (
      monitoring?.failures &&
      typeof monitoring.failures === "object" &&
      alert.airframeComponent in monitoring.failures
    ) {
      const occurrenceTracking = state.alerts.occurrenceTracking;
      const occurrence = occurrenceTracking[alert.id];

      const now = Date.now();
      let lastSeenTime: number;

      if (occurrence && occurrence.lastSeen) {
        lastSeenTime = occurrence.lastSeen;
      } else {
        lastSeenTime = alert.timestamp;
      }

      const timeSinceLastSeen = now - lastSeenTime;
      if (timeSinceLastSeen >= RESOLUTION_TIMEOUT) {
        return false;
      }

      return true;
    }
    return false;
  }

  const occurrenceTracking = state.alerts.occurrenceTracking;
  const occurrence = occurrenceTracking[alert.id];

  const now = Date.now();
  let lastSeenTime: number;

  if (occurrence && occurrence.lastSeen) {
    lastSeenTime = occurrence.lastSeen;
  } else {
    lastSeenTime = alert.timestamp;
  }

  const timeSinceLastSeen = now - lastSeenTime;
  if (timeSinceLastSeen >= RESOLUTION_TIMEOUT) {
    return false;
  }

  const agentData = state.agentStatus.processedData[agentId];
  if (!agentData) {
    if (alert.alertType === "AGENT_OFFLINE") {
      return true;
    }
    return false;
  }

  if (alert.alertType === "AGENT_OFFLINE") {
    return agentData.connection?.status === "offline";
  }
  if (alert.alertType === "CRITICAL_BATTERY") {
    return agentData.battery?.status === "critical";
  }
  if (alert.alertType === "LOW_BATTERY") {
    return agentData.battery?.status === "low";
  }
  if (alert.alertType === "GPS_LOST") {
    return agentData.gps?.status === "lost";
  }
  if (alert.alertType === "GPS_WEAK") {
    return agentData.gps?.status === "weak";
  }
  if (alert.alertType === "GPS_DATA_UNAVAILABLE") {
    return (
      !agentData.gps ||
      agentData.gps.display === "N/A" ||
      agentData.gps.display === "UNKNOWN"
    );
  }
  if (alert.alertType === "SIGNAL_WEAK") {
    return agentData.signal?.status === "weak";
  }
  if (alert.alertType === "SILVUS_DATA_UNAVAILABLE") {
    return !agentData.signal || agentData.signal.display === "N/A";
  }

  const errors = state.alerts.errors;
  if (alert.alertType === "SWARM_NO_AGENTS") {
    return errors.swarm.noAgents;
  }
  if (alert.alertType === "SWARM_ALL_OFFLINE") {
    return errors.swarm.allOffline;
  }

  return true;
}
