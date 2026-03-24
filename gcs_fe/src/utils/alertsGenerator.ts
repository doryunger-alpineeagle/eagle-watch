import {
  AlertObject,
  AlertType,
  AlertSeverity,
  AgentStatusTab,
} from "../types";
import { healthMatrix } from "../config/healthMatrix";

export type AlertComponentType =
  | "battery"
  | "gps"
  | "connection"
  | "signal"
  | "home_distance"
  | "swarm"
  | "visnav";

const COMPONENT_TO_TAB_MAP: Record<AlertComponentType, AgentStatusTab> = {
  battery: "energy",
  gps: "overview",
  connection: "communication",
  signal: "communication",
  home_distance: "overview",
  swarm: "overview",
  visnav: "overview",
};

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function getSeverityFromHealthMatrix(
  alertType: AlertType,
): AlertSeverity | null {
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
}

interface AlertCondition {
  type: AlertType;
  severity: AlertSeverity;
  check: (value: number | string | boolean | null) => boolean;
  messageTemplate: (agentId: string, value: number | string | null) => string;
  threshold: number;
}

const ALERT_CONDITIONS: Record<AlertComponentType, AlertCondition[]> = {
  battery: [
    {
      type: "CRITICAL_BATTERY",
      severity: "critical",
      check: (value) => {
        if (value === null) return true;
        if (typeof value !== "number") return false;
        return value < 30;
      },
      messageTemplate: (agentId, value) =>
        value === null
          ? `${agentId} battery data unavailable`
          : `${agentId} battery critical (${value}%)`,
      threshold: 3,
    },
    {
      type: "LOW_BATTERY",
      severity: "warning",
      check: (value) => {
        if (typeof value !== "number") return false;
        return value >= 30 && value < 60;
      },
      messageTemplate: (agentId, value) => `${agentId} battery low (${value}%)`,
      threshold: 5,
    },
  ],
  gps: [
    {
      type: "GPS_DATA_UNAVAILABLE",
      severity: "critical",
      check: (value) => value === "UNKNOWN" || value === null,
      messageTemplate: (agentId) => `${agentId} GPS data unavailable`,
      threshold: 2,
    },
    {
      type: "GPS_LOST",
      severity: "critical",
      check: (value) =>
        value === "NO FIX" || value === "LOST" || value === "CRITICAL",
      messageTemplate: (agentId) => `${agentId} GPS signal lost`,
      threshold: 2,
    },
    {
      type: "GPS_WEAK",
      severity: "warning",
      check: (value) =>
        value === "WEAK" || value === "POOR" || value === "DEGRADED",
      messageTemplate: (agentId) => `${agentId} GPS signal weak`,
      threshold: 3,
    },
  ],
  connection: [
    {
      type: "AGENT_OFFLINE",
      severity: "warning",
      check: (value) => value === false || value === "OFFLINE",
      messageTemplate: (agentId) => `${agentId} offline`,
      threshold: 2,
    },
  ],
  signal: [
    {
      type: "SILVUS_DATA_UNAVAILABLE",
      severity: "critical",
      check: (value) => value === null,
      messageTemplate: (agentId) =>
        `${agentId} Silvus network data unavailable`,
      threshold: 2,
    },
    {
      type: "SIGNAL_CRITICAL",
      severity: "critical",
      check: (value) => typeof value === "number" && value < 15,
      messageTemplate: (agentId, value) =>
        `${agentId} signal strength critical (${value}%)`,
      threshold: 3,
    },
    {
      type: "SIGNAL_WEAK",
      severity: "warning",
      check: (value) => typeof value === "number" && value >= 15 && value < 30,
      messageTemplate: (agentId, value) =>
        `${agentId} signal strength weak (${value}%)`,
      threshold: 5,
    },
  ],
  home_distance: [
    {
      type: "HOME_DISTANCE_CRITICAL",
      severity: "warning",
      check: (value) => typeof value === "number" && value > 5000,
      messageTemplate: (agentId, value) =>
        `${agentId} distance from home critical (${value}m)`,
      threshold: 3,
    },
  ],
  swarm: [
    {
      type: "SWARM_NO_AGENTS",
      severity: "info",
      check: (value) => value === true,
      messageTemplate: () => `No agents in swarm`,
      threshold: 2,
    },
    {
      type: "SWARM_ALL_OFFLINE",
      severity: "critical",
      check: (value) => value === true,
      messageTemplate: () => `All agents offline`,
      threshold: 2,
    },
  ],
  visnav: [
    {
      type: "VISNAV_ACTIVE",
      severity: "critical",
      check: (value) => value === true,
      messageTemplate: (agentId) => `${agentId} Visual Navigation Active`,
      threshold: 1,
    },
  ],
};

export function generateAlert(
  agentId: string | null,
  component: AlertComponentType,
  value: number | string | boolean | null,
): AlertObject | null {
  const conditions = ALERT_CONDITIONS[component];
  if (!conditions) return null;

  for (const condition of conditions) {
    if (condition.check(value)) {
      const alertId = agentId
        ? `${agentId}_${condition.type}`
        : `swarm_${condition.type}`;
      const message = condition.messageTemplate(
        agentId || "swarm",
        value as number | string | null,
      );
      const timestamp = Date.now();

      const severityFromMatrix = getSeverityFromHealthMatrix(condition.type);
      const severity = severityFromMatrix ?? condition.severity;

      return {
        id: alertId,
        agentId: agentId || "swarm",
        alertType: condition.type,
        message,
        timestamp,
        formattedTimestamp: formatTimestamp(timestamp),
        severity,
        read: false,
        targetTab: COMPONENT_TO_TAB_MAP[component],
      };
    }
  }

  return null;
}

export function generateAlertId(agentId: string, alertType: AlertType): string {
  return `${agentId}_${alertType}`;
}

export function getAlertThreshold(
  component: AlertComponentType,
  alertType: AlertType,
): number {
  const conditions = ALERT_CONDITIONS[component];
  if (!conditions) return 1;

  const condition = conditions.find((c) => c.type === alertType);
  return condition?.threshold ?? 1;
}

export function isAlertInList(
  alertId: string,
  alertList: AlertObject[],
): boolean {
  return alertList.some((alert) => alert.id === alertId);
}

export function shouldTriggerAlert(
  agentId: string,
  component: AlertComponentType,
  value: number | string | boolean,
  activeAlerts: AlertObject[],
  alertHistory: AlertObject[],
): AlertObject | null {
  const alert = generateAlert(agentId, component, value);

  if (!alert) return null;

  if (isAlertInList(alert.id, activeAlerts)) {
    return null;
  }

  if (isAlertInList(alert.id, alertHistory)) {
    return null;
  }

  return alert;
}
