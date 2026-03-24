import {
  ProcessedAgentData,
  AgentErrors,
  SwarmErrors,
  ProcessedBatteryData,
  ProcessedGPSData,
  ProcessedSignalData,
  ProcessedConnectionData,
  ProcessedSpeedData,
  AlertType,
  SilvusNodeData,
  AlertObject,
  AgentStatusTab,
} from "../types";
import store from "../store";
import {
  updateAgentErrors,
  updateSwarmErrors,
  incrementAlertOccurrence,
  updateAlertOccurrenceLastSeen,
  addAlert,
} from "../store/alertsSlice";
import { updateProcessedAgentData } from "../store/agentStatusSlice";
import { generateAlertId } from "./alertsGenerator";
import { extractAgentPosition, calculate3DDistance } from "./geometryUtils";
import {
  initializeHealthAssessment,
  assessHealthForAgent,
  getHealthAssessmentEngine,
} from "./healthAssessmentConfig";
import { getNodeForAgent } from "./silvusNodeAssignment";

if (!getHealthAssessmentEngine()) {
  initializeHealthAssessment();
}

const speedSamples: Record<
  string,
  Array<{ speed: number; timestamp: number }>
> = {};

const lastValidSpeeds: Record<string, number> = {};

function mapHealthResultsToAgentErrors(
  results: ReturnType<typeof assessHealthForAgent>,
): AgentErrors {
  const errors: AgentErrors = {
    lowBattery: false,
    criticalBattery: false,
    gpsDataUnavailable: false,
    gpsLost: false,
    gpsWeak: false,
    agentOffline: false,
    silvusDataUnavailable: false,
    signalCritical: false,
    signalWeak: false,
    homeDistanceCritical: false,
    visnavActive: false,
  };

  const alertTypeToErrorKeyMap: Record<AlertType, keyof AgentErrors> = {
    LOW_BATTERY: "lowBattery",
    CRITICAL_BATTERY: "criticalBattery",
    GPS_DATA_UNAVAILABLE: "gpsDataUnavailable",
    GPS_LOST: "gpsLost",
    GPS_WEAK: "gpsWeak",
    AGENT_OFFLINE: "agentOffline",
    SILVUS_DATA_UNAVAILABLE: "silvusDataUnavailable",
    SIGNAL_CRITICAL: "signalCritical",
    SIGNAL_WEAK: "signalWeak",
    HOME_DISTANCE_CRITICAL: "homeDistanceCritical",
    SWARM_NO_AGENTS: "noAgents" as keyof AgentErrors,
    SWARM_ALL_OFFLINE: "allOffline" as keyof AgentErrors,
    VISNAV_ACTIVE: "visnavActive",
    MONITORING_FAILURE: "visnavActive" as keyof AgentErrors,
    MONITORING: "visnavActive" as keyof AgentErrors,
  };

  results.forEach((result) => {
    if (result.matched) {
      let errorKey: keyof AgentErrors | undefined;

      if (result.errorKey in errors) {
        errorKey = result.errorKey as keyof AgentErrors;
      } else {
        errorKey = alertTypeToErrorKeyMap[result.alertType];
      }

      if (errorKey) {
        (errors as unknown as Record<string, boolean>)[errorKey] = true;
      }
    }
  });

  return errors;
}

function cleanupOldSpeedSamples() {
  const now = Date.now();
  const fiveMinutesAgo = now - 5 * 60 * 1000;

  Object.keys(speedSamples).forEach((agentId) => {
    speedSamples[agentId] = speedSamples[agentId].filter(
      (sample) => sample.timestamp > fiveMinutesAgo,
    );

    if (speedSamples[agentId].length === 0) {
      delete speedSamples[agentId];
    }
  });

  Object.keys(lastValidSpeeds).forEach((agentId) => {
    if (!speedSamples[agentId]) {
      delete lastValidSpeeds[agentId];
    }
  });
}

function extractGpsSpeed(agentData: Record<string, unknown>): number | null {
  const gpsSpeedData = agentData.gps_speed as
    | Record<string, unknown>
    | undefined;
  if (!gpsSpeedData) return null;

  const speedMs = gpsSpeedData.speed_ms;
  if (typeof speedMs === "number" && speedMs >= 0) {
    return Math.round(speedMs * 10) / 10;
  }
  return null;
}

export function attachSpeedToAgentData(
  agentId: string,
  agentData: Record<string, unknown>,
  currentAgentData: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const now = Date.now();

  const gpsSpeed = extractGpsSpeed(agentData);
  if (gpsSpeed !== null) {
    lastValidSpeeds[agentId] = gpsSpeed;
    return {
      ...agentData,
      speed: gpsSpeed,
      _lastUpdateTime: now,
      _lastSpeedUpdate: now,
    };
  }

  const speedData = processSpeedData(agentId, agentData, currentAgentData);

  if (Math.random() < 0.01) {
    cleanupOldSpeedSamples();
  }

  if (!speedSamples[agentId]) {
    speedSamples[agentId] = [];
  }

  if (speedData.value !== null && speedData.value > 0) {
    speedSamples[agentId].push({
      speed: speedData.value,
      timestamp: now,
    });
  }

  const lastSpeedUpdate = currentAgentData?._lastSpeedUpdate as
    | number
    | undefined;
  const shouldUpdateSpeed = !lastSpeedUpdate || now - lastSpeedUpdate >= 1000;

  if (shouldUpdateSpeed) {
    const oneSecondAgo = now - 1000;
    speedSamples[agentId] = speedSamples[agentId].filter(
      (sample) => sample.timestamp > oneSecondAgo,
    );

    let averageSpeed = 0;
    if (speedSamples[agentId].length > 0) {
      const totalSpeed = speedSamples[agentId].reduce(
        (sum, sample) => sum + sample.speed,
        0,
      );
      averageSpeed = totalSpeed / speedSamples[agentId].length;
      lastValidSpeeds[agentId] = averageSpeed;
    } else {
      averageSpeed = lastValidSpeeds[agentId] || 0;
    }

    return {
      ...agentData,
      speed: Math.round(averageSpeed * 10) / 10,
      _lastUpdateTime: now,
      _lastSpeedUpdate: now,
    };
  } else {
    const currentSpeed =
      currentAgentData?.speed || lastValidSpeeds[agentId] || 0;
    return {
      ...agentData,
      speed: currentSpeed,
      _lastUpdateTime: now,
      _lastSpeedUpdate: lastSpeedUpdate,
    };
  }
}

function processBatteryData(rawData: Record<string, unknown>): {
  data: ProcessedBatteryData;
  errors: { lowBattery: boolean; criticalBattery: boolean };
} {
  let batteryValue: number | null = null;

  if (typeof rawData.battery_level === "number") {
    batteryValue = rawData.battery_level;
  } else if (
    rawData.soc &&
    typeof rawData.soc === "object" &&
    "percentage" in rawData.soc
  ) {
    const socObj = rawData.soc as { percentage: number };
    if (typeof socObj.percentage === "number") {
      batteryValue = socObj.percentage * 100;
    }
  }

  if (batteryValue === null) {
    return {
      data: {
        value: null,
        display: "N/A",
        status: "critical",
      },
      errors: {
        lowBattery: false,
        criticalBattery: true,
      },
    };
  }

  const clampedValue = Math.max(0, Math.min(100, batteryValue));
  const roundedValue = Math.round(clampedValue);
  let status: "ok" | "low" | "critical" = "ok";
  let criticalBattery = false;
  let lowBattery = false;

  if (roundedValue < 30) {
    status = "critical";
    criticalBattery = true;
  } else if (roundedValue < 60) {
    status = "low";
    lowBattery = true;
  }

  return {
    data: {
      value: roundedValue,
      display: `${roundedValue}%`,
      status,
      rawData,
    },
    errors: {
      lowBattery,
      criticalBattery,
    },
  };
}

function processGPSData(rawData: Record<string, unknown>): {
  data: ProcessedGPSData;
  errors: { gpsDataUnavailable: boolean; gpsLost: boolean; gpsWeak: boolean };
} {
  const gpsData = rawData.gps_health as Record<string, unknown> | undefined;
  const fix_type = gpsData?.fix_type;

  let value = "UNKNOWN";
  let display = "UNKNOWN";
  let status: "good" | "weak" | "lost" = "lost";
  let gpsDataUnavailable = true;
  let gpsLost = true;
  let gpsWeak = false;

  if (typeof fix_type === "number") {
    gpsDataUnavailable = false;
    if (fix_type >= 3) {
      value = "GOOD";
      display = "GOOD";
      status = "good";
      gpsLost = false;
    } else if (fix_type === 2) {
      value = "DEGRADED";
      display = "DEGRADED";
      status = "weak";
      gpsWeak = true;
      gpsLost = false;
    } else {
      value = "CRITICAL";
      display = "CRITICAL";
      status = "lost";
      gpsLost = true;
    }
  }
  return {
    data: {
      value,
      display,
      status,
      rawData,
    },
    errors: {
      gpsDataUnavailable,
      gpsLost,
      gpsWeak,
    },
  };
}

function processSignalData(
  rawData: Record<string, unknown>,
  silvusNodesData: Record<string, unknown>,
  agentId?: string,
): {
  data: ProcessedSignalData;
  errors: {
    silvusDataUnavailable: boolean;
    signalCritical: boolean;
    signalWeak: boolean;
  };
} {
  if (!silvusNodesData || Object.keys(silvusNodesData).length === 0) {
    return {
      data: {
        value: null,
        display: "N/A",
        status: "weak",
        rawData: {
          ...rawData,
          silvusNodesData,
          bestNodeData: null,
        },
      },
      errors: {
        silvusDataUnavailable: true,
        signalCritical: true,
        signalWeak: true,
      },
    };
  }

  const typedSilvusNodesData = silvusNodesData as Record<
    string,
    SilvusNodeData
  >;
  let bestNodeData: SilvusNodeData | null = null;
  let strongestSignal = 0;

  if (agentId) {
    const globalPosition = rawData.global_position as
      | { lat: number; lon: number }
      | undefined;
    const homePosition = rawData.home_position as
      | { latitude: number; longitude: number }
      | undefined;

    let agentHomeDistance: number | null = null;
    if (
      globalPosition &&
      homePosition &&
      typeof globalPosition.lat === "number" &&
      typeof globalPosition.lon === "number" &&
      typeof homePosition.latitude === "number" &&
      typeof homePosition.longitude === "number" &&
      globalPosition.lat !== 0 &&
      globalPosition.lon !== 0 &&
      homePosition.latitude !== 0 &&
      homePosition.longitude !== 0
    ) {
      const R = 6371e3;
      const φ1 = (homePosition.latitude * Math.PI) / 180;
      const φ2 = (globalPosition.lat * Math.PI) / 180;
      const Δφ = ((globalPosition.lat - homePosition.latitude) * Math.PI) / 180;
      const Δλ =
        ((globalPosition.lon - homePosition.longitude) * Math.PI) / 180;

      const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      agentHomeDistance = R * c;
    }

    const assignedNode = getNodeForAgent(
      agentId,
      agentHomeDistance,
      typedSilvusNodesData,
    );

    if (assignedNode) {
      bestNodeData = assignedNode;
      const signalStrength = assignedNode.signal_strength;
      if (signalStrength && typeof signalStrength === "object") {
        const signalValues = Object.values(signalStrength).filter(
          (val): val is number => typeof val === "number",
        );
        if (signalValues.length > 0) {
          const maxSignal = Math.max(...signalValues);
          strongestSignal = Math.min(
            100,
            Math.max(0, ((maxSignal + 100) / 60) * 100),
          );
        }
      }
    }
  }

  if (!bestNodeData) {
    Object.values(typedSilvusNodesData).forEach((nodeData) => {
      if (
        nodeData &&
        typeof nodeData === "object" &&
        "signal_strength" in nodeData
      ) {
        const silvusNode = nodeData as SilvusNodeData;
        const signalStrength = silvusNode.signal_strength;
        if (signalStrength && typeof signalStrength === "object") {
          const signalValues = Object.values(signalStrength).filter(
            (val): val is number => typeof val === "number",
          );
          if (signalValues.length > 0) {
            const maxSignal = Math.max(...signalValues);
            const percentage = Math.min(
              100,
              Math.max(0, ((maxSignal + 100) / 60) * 100),
            );
            if (percentage > strongestSignal) {
              strongestSignal = percentage;
              bestNodeData = silvusNode;
            }
          }
        }
      }
    });
  }

  const roundedSignal = Math.round(strongestSignal);
  let status: "strong" | "medium" | "weak" = "strong";
  let signalCritical = false;
  let signalWeak = false;

  if (roundedSignal < 15) {
    status = "weak";
    signalCritical = true;
  } else if (roundedSignal < 30) {
    status = "weak";
    signalWeak = true;
  } else if (roundedSignal < 60) {
    status = "medium";
  }

  return {
    data: {
      value: roundedSignal,
      display: `${roundedSignal}%`,
      status,
      rawData: {
        ...rawData,
        silvusNodesData,
        bestNodeData,
      },
    },
    errors: {
      silvusDataUnavailable: false,
      signalCritical,
      signalWeak,
    },
  };
}

function processConnectionData(
  agentId: string,
  activeNodes: string[],
): {
  data: ProcessedConnectionData;
  errors: { agentOffline: boolean };
} {
  const isOnline = activeNodes.includes(agentId);

  return {
    data: {
      status: isOnline ? "online" : "offline",
      display: isOnline ? "ONLINE" : "OFFLINE",
      rawData: {
        agentId,
        activeNodes,
        isOnline,
      },
    },
    errors: {
      agentOffline: !isOnline,
    },
  };
}

function getGpsReportedSpeed(
  agentData: Record<string, unknown>,
): number | null {
  const gpsHealth = agentData.gps_health as
    | { vel_cms?: number; fix_type?: number }
    | undefined;

  if (!gpsHealth || typeof gpsHealth.vel_cms !== "number") {
    return null;
  }

  const UINT16_MAX = 65535;
  if (gpsHealth.vel_cms === UINT16_MAX) {
    return null;
  }

  if (typeof gpsHealth.fix_type === "number" && gpsHealth.fix_type < 2) {
    return null;
  }

  return gpsHealth.vel_cms / 100;
}

function processSpeedData(
  agentId: string,
  newAgentData: Record<string, unknown>,
  currentAgentData: Record<string, unknown> | undefined,
): ProcessedSpeedData {
  const gpsSpeed = getGpsReportedSpeed(newAgentData);
  if (gpsSpeed !== null) {
    const speedMs = Math.round(gpsSpeed * 10) / 10;
    return {
      value: speedMs,
      display: `${speedMs} m/s`,
      status: speedMs > 0.1 ? "moving" : "stationary",
    };
  }

  const newPosition = extractAgentPosition(newAgentData);

  if (!newPosition) {
    return {
      value: null,
      display: "N/A",
      status: "unknown",
    };
  }

  if (!currentAgentData) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
    };
  }

  const currentPosition = extractAgentPosition(currentAgentData);
  if (!currentPosition) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
    };
  }

  const newTimestamp = Date.now();
  const currentTimestamp = currentAgentData._lastUpdateTime as
    | number
    | undefined;

  if (!newTimestamp || !currentTimestamp) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
    };
  }

  const timeDiff = newTimestamp - currentTimestamp;

  if (timeDiff <= 0) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
    };
  }

  if (timeDiff < 50) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
      rawData: {
        distance: 0,
        timeDiff,
        newTimestamp,
        currentTimestamp,
        filtered: true,
        reason: "time_too_small",
      },
    };
  }

  const distance = calculate3DDistance(currentPosition, newPosition);

  const maxDistanceForTime = (timeDiff / 1000) * 30;
  if (distance > maxDistanceForTime) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
      rawData: {
        distance,
        timeDiff,
        newTimestamp,
        currentTimestamp,
        filtered: true,
        reason: "position_jump",
      },
    };
  }

  const speedMs = distance / (timeDiff / 1000);

  if (speedMs > 35) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
      rawData: {
        distance,
        timeDiff,
        newTimestamp,
        currentTimestamp,
        filtered: true,
        reason: "unrealistic_speed",
      },
    };
  }

  if (distance < 0.2) {
    return {
      value: 0,
      display: "0 m/s",
      status: "stationary",
      rawData: {
        distance,
        timeDiff,
        newTimestamp,
        currentTimestamp,
        filtered: true,
        reason: "gps_noise",
      },
    };
  }

  return {
    value: Math.round(speedMs * 10) / 10,
    display: `${Math.round(speedMs * 10) / 10} m/s`,
    status: speedMs > 0.1 ? "moving" : "stationary",
    rawData: {
      distance,
      timeDiff,
      newTimestamp,
      currentTimestamp,
    },
  };
}

function processMonitoringData(
  agentId: string,
  agentData: Record<string, unknown>,
): void {
  const monitoring = agentData.monitoring as
    | { failures?: Record<string, unknown>; messages?: Record<string, unknown> }
    | undefined;

  if (!monitoring || typeof monitoring !== "object") {
    return;
  }

  const failures = monitoring.failures;
  const currentFailureKeys =
    failures && typeof failures === "object" ? Object.keys(failures) : [];

  const existingAlerts = store.getState().alerts.alerts;

  // Add/update alerts for current failures
  if (
    currentFailureKeys.length > 0 &&
    failures &&
    typeof failures === "object"
  ) {
    const engine = getHealthAssessmentEngine();
    if (!engine) {
      return;
    }

    const assessmentData = {
      ...agentData,
      agentId,
    };

    const healthResults = assessHealthForAgent(
      assessmentData,
      agentId,
      "monitoring",
    );

    currentFailureKeys.forEach((failureKey) => {
      const healthResult = healthResults.find(
        (result) => result.errorKey === failureKey && result.matched,
      );

      if (!healthResult) {
        return;
      }

      const failureMessage = failures[failureKey];
      const messageText =
        typeof failureMessage === "string"
          ? failureMessage
          : typeof failureMessage === "object" && failureMessage !== null
            ? JSON.stringify(failureMessage)
            : String(failureMessage);

      const alertId = `${agentId}_MONITORING_${failureKey}`;
      const existingAlert = existingAlerts.find((a) => a.id === alertId);

      if (!existingAlert) {
        // Create new alert
        const timestamp = Date.now();
        const date = new Date(timestamp);
        const hours = String(date.getHours()).padStart(2, "0");
        const minutes = String(date.getMinutes()).padStart(2, "0");
        const seconds = String(date.getSeconds()).padStart(2, "0");
        const formattedTimestamp = `${hours}:${minutes}:${seconds}`;

        const targetTab: AgentStatusTab =
          healthResult.section === "commands" ? "overview" : "overview";

        const alert: AlertObject = {
          id: alertId,
          agentId: agentId,
          alertType: "MONITORING",
          message:
            healthResult.message ||
            `${agentId} monitoring failure: ${messageText}`,
          timestamp,
          formattedTimestamp,
          severity: healthResult.severity,
          read: false,
          targetTab,
          section: healthResult.section,
          airframeComponent: failureKey,
        };

        store.dispatch(addAlert(alert));
      }

      store.dispatch(incrementAlertOccurrence(alertId));
    });
  }
}

function processSwarmLevelErrors(swarmData: Record<string, unknown>): void {
  const engine = getHealthAssessmentEngine();
  if (!engine) {
    return;
  }

  const swarmResults = engine.detectErrors(swarmData, "swarm");
  const swarmErrors: SwarmErrors = {
    noAgents: false,
    allOffline: false,
  };

  swarmResults.forEach((result) => {
    if (result.matched) {
      if (result.errorKey === "noAgents") {
        swarmErrors.noAgents = true;
      } else if (result.errorKey === "allOffline") {
        swarmErrors.allOffline = true;
      }
    }
  });

  store.dispatch(updateSwarmErrors(swarmErrors));

  swarmResults.forEach((result) => {
    const alertId = generateAlertId("swarm", result.alertType);
    if (result.matched) {
      store.dispatch(incrementAlertOccurrence(alertId));
    } else {
      store.dispatch(updateAlertOccurrenceLastSeen(alertId));
    }
  });
}

export function processAgentData(
  agentId: string | null,
  swarmData: Record<string, unknown>,
  currentAgentData?: Record<string, unknown>,
  highRateData: boolean = false,
): void {
  if (!agentId) {
    processSwarmLevelErrors(swarmData);
    return;
  }

  if (!agentId.startsWith("uav")) {
    return;
  }

  const agentData = swarmData[agentId] as Record<string, unknown> | undefined;

  if (!agentData || typeof agentData !== "object") {
    const defaultProcessedData: ProcessedAgentData = {
      battery: { value: null, display: "N/A", status: "critical" },
      gps: { value: "UNKNOWN", display: "UNKNOWN", status: "lost" },
      signal: { value: null, display: "N/A", status: "weak" },
      connection: { status: "offline", display: "OFFLINE" },
      speed: { value: null, display: "N/A", status: "unknown" },
    };
    const defaultErrors: AgentErrors = {
      lowBattery: false,
      criticalBattery: true,
      gpsDataUnavailable: true,
      gpsLost: true,
      gpsWeak: false,
      agentOffline: true,
      silvusDataUnavailable: true,
      signalCritical: true,
      signalWeak: true,
      homeDistanceCritical: false,
      visnavActive: false,
    };

    store.dispatch(
      updateProcessedAgentData({ agentId, data: defaultProcessedData }),
    );
    store.dispatch(updateAgentErrors({ agentId, errors: defaultErrors }));
    return;
  }

  const activeNodes = (swarmData.active_nodes as string[]) || [];
  const silvusNodesData =
    (swarmData.silvus_nodes_data as Record<string, unknown>) || {};

  let processedData: ProcessedAgentData;
  let battery: ReturnType<typeof processBatteryData> | undefined;
  let gps: ReturnType<typeof processGPSData> | undefined;
  let signal: ReturnType<typeof processSignalData> | undefined;

  if (highRateData) {
    const speed = processSpeedData(agentId, agentData, currentAgentData);
    const existingData = store.getState().agentStatus.processedData[agentId];

    processedData = {
      battery: existingData?.battery || {
        value: null,
        display: "N/A",
        status: "critical",
      },
      gps: existingData?.gps || {
        value: "UNKNOWN",
        display: "UNKNOWN",
        status: "lost",
      },
      signal: existingData?.signal || {
        value: null,
        display: "N/A",
        status: "weak",
      },
      connection: existingData?.connection || {
        status: "offline",
        display: "OFFLINE",
      },
      speed: speed,
    };
  } else {
    battery = processBatteryData(agentData);
    gps = processGPSData(agentData);
    signal = processSignalData(agentData, silvusNodesData, agentId);
    const connection = processConnectionData(agentId, activeNodes);
    const speed = processSpeedData(agentId, agentData, currentAgentData);

    processedData = {
      battery: battery.data,
      gps: gps.data,
      signal: signal.data,
      connection: connection.data,
      speed: speed,
    };
  }

  let errors: AgentErrors;

  if (highRateData) {
    const existingErrors = store.getState().alerts.errors.agents[agentId];
    errors = existingErrors || {
      lowBattery: false,
      criticalBattery: false,
      gpsDataUnavailable: false,
      gpsLost: false,
      gpsWeak: false,
      agentOffline: false,
      silvusDataUnavailable: false,
      signalCritical: false,
      signalWeak: false,
      homeDistanceCritical: false,
      visnavActive: false,
    };
  } else {
    const strongestSignal = signal?.data.value ?? 0;

    const assessmentData = {
      ...agentData,
      silvus_nodes_data: silvusNodesData,
      isOnline: activeNodes.includes(agentId),
      signal_strength: strongestSignal,
      visnav_position: agentData.visnav_position,
    };

    const healthResults = assessHealthForAgent(assessmentData, agentId);
    errors = mapHealthResultsToAgentErrors(healthResults);

    if (gps) {
      errors.gpsDataUnavailable =
        gps.errors.gpsDataUnavailable || errors.gpsDataUnavailable;
      errors.gpsLost = gps.errors.gpsLost || errors.gpsLost;
      errors.gpsWeak = gps.errors.gpsWeak || errors.gpsWeak;
    }
    if (battery) {
      errors.criticalBattery =
        errors.criticalBattery || battery.errors.criticalBattery;
      errors.lowBattery = errors.lowBattery || battery.errors.lowBattery;
    }
    if (signal) {
      errors.silvusDataUnavailable =
        errors.silvusDataUnavailable || signal.errors.silvusDataUnavailable;
      errors.signalCritical =
        errors.signalCritical || signal.errors.signalCritical;
      errors.signalWeak = errors.signalWeak || signal.errors.signalWeak;
    }

    if (!highRateData) {
      healthResults.forEach((result) => {
        const alertId = generateAlertId(agentId, result.alertType);
        if (result.matched) {
          store.dispatch(incrementAlertOccurrence(alertId));
        } else {
          store.dispatch(updateAlertOccurrenceLastSeen(alertId));
        }
      });

      if (gps && gps.errors.gpsDataUnavailable) {
        const alertId = generateAlertId(agentId, "GPS_DATA_UNAVAILABLE");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (gps && gps.errors.gpsLost) {
        const alertId = generateAlertId(agentId, "GPS_LOST");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (gps && gps.errors.gpsWeak) {
        const alertId = generateAlertId(agentId, "GPS_WEAK");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (battery && battery.errors.criticalBattery) {
        const alertId = generateAlertId(agentId, "CRITICAL_BATTERY");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (battery && battery.errors.lowBattery) {
        const alertId = generateAlertId(agentId, "LOW_BATTERY");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (signal && signal.errors.silvusDataUnavailable) {
        const alertId = generateAlertId(agentId, "SILVUS_DATA_UNAVAILABLE");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (signal && signal.errors.signalCritical) {
        const alertId = generateAlertId(agentId, "SIGNAL_CRITICAL");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
      if (signal && signal.errors.signalWeak) {
        const alertId = generateAlertId(agentId, "SIGNAL_WEAK");
        store.dispatch(incrementAlertOccurrence(alertId));
      }
    }
  }

  store.dispatch(updateProcessedAgentData({ agentId, data: processedData }));
  store.dispatch(updateAgentErrors({ agentId, errors }));

  processMonitoringData(agentId, agentData);
}
