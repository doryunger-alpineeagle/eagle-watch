import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import store, { RootState } from "../store";
import {
  addAlert,
  autoMarkAsRead,
  cleanupResolvedAlerts,
} from "../store/alertsSlice";
import { setSideMenuExpanded } from "../store/appDataSlice";
import {
  generateAlert,
  AlertComponentType,
  getAlertThreshold,
} from "../utils/alertsGenerator";
import { AlertType } from "../types";

const AUTO_READ_TIMEOUT = 30 * 1000;

const ERROR_TO_ALERT_TYPE_MAP: Record<
  string,
  { type: AlertType; component: AlertComponentType }
> = {
  criticalBattery: { type: "CRITICAL_BATTERY", component: "battery" },
  lowBattery: { type: "LOW_BATTERY", component: "battery" },
  gpsDataUnavailable: { type: "GPS_DATA_UNAVAILABLE", component: "gps" },
  gpsLost: { type: "GPS_LOST", component: "gps" },
  gpsWeak: { type: "GPS_WEAK", component: "gps" },
  agentOffline: { type: "AGENT_OFFLINE", component: "connection" },
  silvusDataUnavailable: {
    type: "SILVUS_DATA_UNAVAILABLE",
    component: "signal",
  },
  signalCritical: { type: "SIGNAL_CRITICAL", component: "signal" },
  signalWeak: { type: "SIGNAL_WEAK", component: "signal" },
  homeDistanceCritical: {
    type: "HOME_DISTANCE_CRITICAL",
    component: "home_distance",
  },
};

const SWARM_ERROR_TO_ALERT_TYPE_MAP: Record<
  string,
  { type: AlertType; component: AlertComponentType }
> = {
  noAgents: { type: "SWARM_NO_AGENTS", component: "swarm" },
  allOffline: { type: "SWARM_ALL_OFFLINE", component: "swarm" },
};

export function useAlertMonitor() {
  const errors = useSelector((state: RootState) => state.alerts.errors);
  const processedData = useSelector(
    (state: RootState) => state.agentStatus.processedData,
  );
  const alerts = useSelector((state: RootState) => state.alerts.alerts);
  const occurrenceTracking = useSelector(
    (state: RootState) => state.alerts.occurrenceTracking,
  );
  const previousAlertCount = useRef(0);

  useEffect(() => {
    const currentAlertCount = alerts.length;
    const unreadCritical = alerts.filter(
      (alert) => !alert.read && alert.severity === "critical",
    ).length;

    if (unreadCritical > 0 && currentAlertCount > previousAlertCount.current) {
      store.dispatch(setSideMenuExpanded(true));
    }

    previousAlertCount.current = currentAlertCount;
  }, [alerts]);

  useEffect(() => {
    const interval = setInterval(() => {
      alerts.forEach((alert) => {
        if (!alert.read) {
          const occurrence = occurrenceTracking[alert.id];
          let lastSeenTime: number;

          if (occurrence && occurrence.lastSeen) {
            lastSeenTime = occurrence.lastSeen;
          } else {
            lastSeenTime = alert.timestamp;
          }

          const timeSinceLastSeen = Date.now() - lastSeenTime;
          if (timeSinceLastSeen >= AUTO_READ_TIMEOUT) {
            store.dispatch(autoMarkAsRead(alert.id));
          }
        }
      });

      store.dispatch(cleanupResolvedAlerts());
    }, 1000);

    return () => clearInterval(interval);
  }, [alerts, occurrenceTracking]);

  useEffect(() => {
    if (!errors) {
      return;
    }

    Object.entries(errors.swarm).forEach(([errorKey, isError]) => {
      if (!isError) {
        return;
      }

      const alertMapping = SWARM_ERROR_TO_ALERT_TYPE_MAP[errorKey];
      if (!alertMapping) {
        return;
      }

      const alertId = `swarm_${alertMapping.type}`;

      const existingAlert = alerts.find((alert) => alert.id === alertId);
      if (existingAlert) {
        return;
      }

      const occurrence = occurrenceTracking[alertId];
      const alert = generateAlert(null, alertMapping.component, true);

      if (alert) {
        const currentCount = occurrence ? occurrence.count : 0;
        const threshold = getAlertThreshold(
          alertMapping.component,
          alertMapping.type,
        );

        if (currentCount >= threshold) {
          store.dispatch(addAlert(alert));
        }
      }
    });

    Object.entries(errors.agents).forEach(([agentId, agentErrors]) => {
      const agentProcessedData = processedData[agentId];
      if (!agentProcessedData) {
        return;
      }

      Object.entries(agentErrors).forEach(([errorKey, isError]) => {
        if (!isError) {
          return;
        }

        const alertMapping = ERROR_TO_ALERT_TYPE_MAP[errorKey];
        if (!alertMapping) {
          return;
        }

        const alertId = `${agentId}_${alertMapping.type}`;

        const existingAlert = alerts.find((alert) => alert.id === alertId);
        if (existingAlert) {
          return;
        }

        let value: number | string | boolean | null = false;
        switch (alertMapping.component) {
          case "battery":
            value = agentProcessedData.battery.value;
            break;
          case "gps":
            value = agentProcessedData.gps.value;
            break;
          case "signal":
            value = agentProcessedData.signal.value;
            break;
          case "connection":
            value = agentProcessedData.connection.status === "offline";
            break;
          case "home_distance":
            value = 0;
            break;
        }

        const alert = generateAlert(agentId, alertMapping.component, value);

        if (alert) {
          const occurrence = occurrenceTracking[alertId];
          const currentCount = occurrence ? occurrence.count : 0;
          const threshold = getAlertThreshold(
            alertMapping.component,
            alertMapping.type,
          );

          if (currentCount >= threshold) {
            store.dispatch(addAlert(alert));
          }
        }
      });
    });
  }, [errors, processedData, alerts, occurrenceTracking]);
}
