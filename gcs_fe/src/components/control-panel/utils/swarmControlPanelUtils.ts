import { isAlertActive as checkAlertActive } from "../../../utils/alertHelpers";
import { batteryIcon } from "../../map/map-utils/svgCreator";
import { healthMatrix } from "../../../config/healthMatrix";
import {
  assessHealthForAgent,
  getHealthAssessmentEngine,
} from "../../../utils/healthAssessmentConfig";
import { AlertType, AlertSeverity, AlertObject } from "../../../types";

export const getSeverityFromHealthMatrix = (
  alertType: AlertType,
): AlertSeverity | null => {
  for (const category of Object.values(healthMatrix.categories)) {
    for (const component of Object.values(category.components)) {
      for (const valueRange of component.valueRanges) {
        if (valueRange.alertType === alertType) {
          return valueRange.severity;
        }
      }
    }
  }
  return null;
};

export const getSwarmStatusColor = (status: string | null): string => {
  if (!status) return "#9ca3af";
  const normalizedStatus = status.toLowerCase();
  if (
    normalizedStatus.includes("active") ||
    normalizedStatus === "operational"
  ) {
    return "#22c55e";
  }
  if (normalizedStatus.includes("warning") || normalizedStatus === "degraded") {
    return "#eab308";
  }
  if (normalizedStatus.includes("error") || normalizedStatus === "critical") {
    return "#ef4444";
  }
  return "#9ca3af";
};

export const getAgentMostSevereState = (
  agentId: string,
  processedAgentData: Record<string, unknown>,
  agentsData: Record<string, unknown>,
): "critical" | "warning" | null => {
  const agentData = processedAgentData[agentId] as
    | {
        connection?: { status?: string };
        battery?: { status?: string };
        gps?: { status?: string };
        signal?: { status?: string };
      }
    | undefined;
  if (!agentData) return "critical";

  const connection = agentData.connection?.status;
  const battery = agentData.battery?.status;
  const gpsStatus = agentData.gps?.status;
  const signalStatus = agentData.signal?.status;

  let maxSeverity: "critical" | "warning" | null = null;

  if (connection === "offline") {
    const severity = getSeverityFromHealthMatrix("AGENT_OFFLINE");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  if (battery === "critical") {
    const severity = getSeverityFromHealthMatrix("CRITICAL_BATTERY");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  if (gpsStatus === "lost") {
    const severity = getSeverityFromHealthMatrix("GPS_LOST");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  const rawAgentData = agentsData[agentId] as
    | Record<string, unknown>
    | undefined;
  if (rawAgentData) {
    const monitoring = rawAgentData.monitoring as
      | { failures?: Record<string, unknown> }
      | undefined;
    if (monitoring?.failures && typeof monitoring.failures === "object") {
      const failureKeys = Object.keys(monitoring.failures);
      if (failureKeys.length > 0) {
        const engine = getHealthAssessmentEngine();
        if (engine) {
          const assessmentData = {
            ...rawAgentData,
            agentId,
          };
          const healthResults = assessHealthForAgent(
            assessmentData,
            agentId,
            "monitoring",
          );

          const hasCriticalMonitoring = healthResults.some(
            (result) =>
              result.matched &&
              result.severity === "critical" &&
              failureKeys.includes(result.errorKey),
          );
          if (hasCriticalMonitoring) return "critical";

          const hasWarningMonitoring = healthResults.some(
            (result) =>
              result.matched &&
              result.severity === "warning" &&
              failureKeys.includes(result.errorKey),
          );
          if (hasWarningMonitoring) {
            maxSeverity = "warning";
          }
        }
      }
    }
  }

  if (battery === "low") {
    const severity = getSeverityFromHealthMatrix("LOW_BATTERY");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  if (gpsStatus === "weak") {
    const severity = getSeverityFromHealthMatrix("GPS_WEAK");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  if (signalStatus === "weak") {
    const severity = getSeverityFromHealthMatrix("SIGNAL_WEAK");
    if (severity === "critical") return "critical";
    if (severity === "warning") {
      maxSeverity = "warning";
    }
  }

  return maxSeverity;
};

export const getAgentStatusColor = (
  agentId: string,
  alerts: AlertObject[],
  processedAgentData: Record<string, unknown>,
  agentsData: Record<string, unknown>,
): string => {
  const agentAlerts = alerts.filter((alert) => alert.agentId === agentId);
  const activeAgentAlerts = agentAlerts.filter((alert) =>
    checkAlertActive(alert, agentId),
  );

  const hasCriticalAlert = activeAgentAlerts.some(
    (alert) => alert.severity === "critical",
  );
  const hasWarningAlert = activeAgentAlerts.some(
    (alert) => alert.severity === "warning",
  );

  if (hasCriticalAlert) return "#ef4444";
  if (hasWarningAlert) return "#eab308";

  const mostSevereState = getAgentMostSevereState(
    agentId,
    processedAgentData,
    agentsData,
  );

  if (mostSevereState === "critical") return "#ef4444";
  if (mostSevereState === "warning") return "#eab308";

  const agentData = processedAgentData[agentId] as
    | { connection?: { status?: string } }
    | undefined;
  if (!agentData) return "#ef4444";

  const connection = agentData.connection?.status;
  if (connection === "online") return "#22c55e";

  return "#9ca3af";
};

export const getAlertIcon = (
  alertType: string,
  airframeComponent?: string,
): string | null => {
  if (alertType === "MONITORING" && airframeComponent === "airspeed_control") {
    return "/icons/alerts-icon.png";
  }
  if (
    alertType === "GPS_DATA_UNAVAILABLE" ||
    alertType === "GPS_LOST" ||
    alertType === "GPS_WEAK"
  ) {
    return "/icons/gps-status-icon.png";
  }
  if (alertType === "AGENT_OFFLINE") {
    return "/icons/communication-icon.png";
  }
  if (alertType === "SILVUS_DATA_UNAVAILABLE" || alertType === "SIGNAL_WEAK") {
    return "/icons/silvus-icon.png";
  }
  return null;
};

export const getAgentIssues = (
  agentId: string,
  alerts: AlertObject[],
  processedAgentData: Record<string, unknown>,
): Array<{
  type: string;
  icon: string;
  isSvg?: boolean;
  showBlinkingCross?: boolean;
  crossClassName?: string;
  tooltip?: string;
}> => {
  const agentData = processedAgentData[agentId] as
    | {
        battery?: {
          value?: number;
          display?: string;
          status?: string;
        };
        gps?: {
          display?: string;
          status?: string;
        };
        signal?: {
          value?: number;
          display?: string;
        };
      }
    | undefined;
  if (!agentData) {
    return [];
  }

  const issues: Array<{
    type: string;
    icon: string;
    isSvg?: boolean;
    showBlinkingCross?: boolean;
    crossClassName?: string;
    tooltip?: string;
  }> = [];

  const agentAlerts = alerts.filter((alert) => alert.agentId === agentId);
  const activeAlerts = agentAlerts.filter((alert) =>
    checkAlertActive(alert, agentId),
  );

  const hasBatteryData =
    agentData.battery &&
    agentData.battery.value !== undefined &&
    agentData.battery.value !== null;
  const batteryDisplay = agentData.battery?.display || "N/A";
  const batteryValue = agentData.battery?.value ?? 0;
  const batteryStatus = agentData.battery?.status;

  if (
    !hasBatteryData ||
    batteryDisplay === "N/A" ||
    batteryStatus === "critical" ||
    batteryStatus === "low"
  ) {
    const iconSvg = batteryIcon(
      hasBatteryData ? batteryValue : 0,
      "#FDFDFD",
      22,
      17,
    );
    issues.push({
      type: "battery",
      icon: iconSvg,
      isSvg: true,
      showBlinkingCross: !hasBatteryData || batteryDisplay === "N/A",
      crossClassName: "swarm-control-panel-alert-cross-battery",
      tooltip: batteryDisplay,
    });
  }

  const gpsStatus = agentData.gps?.status;
  const gpsDisplay = agentData.gps?.display || "UNKNOWN";
  const hasGPSData =
    agentData.gps &&
    agentData.gps.display &&
    agentData.gps.display !== "UNKNOWN";

  const shouldShowGPSIssue =
    !hasGPSData ||
    gpsDisplay === "UNKNOWN" ||
    gpsStatus === "lost" ||
    !agentData.gps;

  const addedIconTypes = new Set<string>();

  const hasAnyGPSAlert = activeAlerts.some(
    (alert) =>
      alert.alertType === "GPS_DATA_UNAVAILABLE" ||
      alert.alertType === "GPS_LOST" ||
      alert.alertType === "GPS_WEAK",
  );

  const hasAnySignalAlert = activeAlerts.some(
    (alert) =>
      alert.alertType === "SILVUS_DATA_UNAVAILABLE" ||
      alert.alertType === "SIGNAL_WEAK",
  );

  if (shouldShowGPSIssue || hasAnyGPSAlert) {
    if (!addedIconTypes.has("gps")) {
      issues.push({
        type: "gps",
        icon: "/icons/gps-status-icon.png",
        showBlinkingCross: !hasGPSData || gpsDisplay === "UNKNOWN",
        crossClassName: "swarm-control-panel-alert-cross-gps",
      });
      addedIconTypes.add("gps");
    }
  }

  const hasSignalData =
    agentData.signal &&
    agentData.signal.value !== undefined &&
    agentData.signal.value !== null;
  const signalDisplay = agentData.signal?.display || "N/A";
  const signalValue = agentData.signal?.value ?? 0;
  const shouldShowSignalIssue =
    !hasSignalData ||
    signalDisplay === "N/A" ||
    (signalValue > 0 && signalValue < 10);

  if (shouldShowSignalIssue || hasAnySignalAlert) {
    if (!addedIconTypes.has("signal")) {
      issues.push({
        type: "signal",
        icon: "/icons/silvus-icon.png",
        showBlinkingCross: !hasSignalData || signalDisplay === "N/A",
        crossClassName: "swarm-control-panel-alert-cross-signal",
      });
      addedIconTypes.add("signal");
    }
  }

  activeAlerts.forEach((alert) => {
    const alertType = alert.alertType;
    const isGPSAlert =
      alertType === "GPS_DATA_UNAVAILABLE" ||
      alertType === "GPS_LOST" ||
      alertType === "GPS_WEAK";
    const isSignalAlert =
      alertType === "SILVUS_DATA_UNAVAILABLE" || alertType === "SIGNAL_WEAK";
    const isConnectionAlert = alertType === "AGENT_OFFLINE";

    if (isGPSAlert || isSignalAlert || isConnectionAlert) {
      return;
    }

    const alertIcon = getAlertIcon(alertType, alert.airframeComponent);
    if (alertIcon) {
      issues.push({
        type: alertType,
        icon: alertIcon,
        showBlinkingCross: false,
        crossClassName: "swarm-control-panel-alert-cross-default",
      });
    }
  });

  return issues;
};

export const getAgentIcon = (
  agentId: string,
  agentType: string,
  activeAgents: string[],
): string => {
  const isOnline = activeAgents && activeAgents.includes(agentId);
  if (agentType === "uav") {
    return isOnline ? "/icons/agent-icon.png" : "/icons/vtol-icon.png";
  }
  if (agentType === "mr") {
    return isOnline ? "/icons/agent-mr-icon.png" : "/icons/mr-icon.png";
  }
  return "/icons/vtol-icon.png";
};

export const getAgentAltitude = (
  agentId: string,
  agentsData: Record<string, unknown>,
): string => {
  const agentData = agentsData[agentId] as Record<string, unknown> | undefined;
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
};

export const getAgentSpeed = (
  agentId: string,
  agentsData: Record<string, unknown>,
): string => {
  const agentData = agentsData[agentId] as Record<string, unknown> | undefined;
  if (!agentData) {
    return "N/A";
  }
  const speedValue = agentData.speed as number | undefined;
  if (speedValue === undefined || speedValue === null) {
    return "N/A";
  }
  return `${Math.round(speedValue)}m/s`;
};

export const getGroupNameFromSwarm = (swarmName: string | null): string => {
  if (!swarmName) return "No Swarm";
  const match = swarmName.match(/(\d+)$/);
  if (match) {
    return `group${match[1]}`;
  }
  return swarmName;
};
