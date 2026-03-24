import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AlertObject, AlertsState, AgentErrors, SwarmErrors } from "../types";

const OCCURRENCE_RESET_TIMEOUT = 60 * 1000;
const RESOLUTION_COOLDOWN = 300 * 1000;

const initialState: AlertsState = {
  alerts: [],
  errors: {
    agents: {},
    swarm: {
      noAgents: false,
      allOffline: false,
    },
  },
  occurrenceTracking: {},
};

const alertsSlice = createSlice({
  name: "alerts",
  initialState,
  reducers: {
    addAlert(state, action: PayloadAction<AlertObject>) {
      const existingIndex = state.alerts.findIndex(
        (alert) => alert.id === action.payload.id,
      );
      if (existingIndex === -1) {
        const occurrence = state.occurrenceTracking[action.payload.id];
        if (occurrence?.resolvedAt) {
          const timeSinceResolved = Date.now() - occurrence.resolvedAt;
          if (timeSinceResolved < RESOLUTION_COOLDOWN) {
            return;
          }
          delete occurrence.resolvedAt;
        }
        state.alerts.push(action.payload);
      }
    },
    removeAlert(state, action: PayloadAction<string>) {
      state.alerts = state.alerts.filter(
        (alert) => alert.id !== action.payload,
      );
    },
    markAlertAsRead(state, action: PayloadAction<string>) {
      const alert = state.alerts.find((alert) => alert.id === action.payload);
      if (alert) {
        alert.read = true;
        if (state.occurrenceTracking[alert.id]) {
          state.occurrenceTracking[alert.id].resolvedAt = Date.now();
        }
      }
    },
    autoMarkAsRead(state, action: PayloadAction<string>) {
      const alert = state.alerts.find((alert) => alert.id === action.payload);
      if (alert) {
        alert.read = true;
        if (state.occurrenceTracking[alert.id]) {
          state.occurrenceTracking[alert.id].resolvedAt = Date.now();
        }
      }
    },
    incrementAlertOccurrence(state, action: PayloadAction<string>) {
      const alertId = action.payload;
      const now = Date.now();
      if (!state.occurrenceTracking[alertId]) {
        state.occurrenceTracking[alertId] = {
          count: 1,
          firstSeen: now,
          lastSeen: now,
        };
      } else {
        const timeSinceLastSeen =
          now - state.occurrenceTracking[alertId].lastSeen;
        if (timeSinceLastSeen >= OCCURRENCE_RESET_TIMEOUT) {
          state.occurrenceTracking[alertId].count = 1;
          state.occurrenceTracking[alertId].firstSeen = now;
        } else {
          state.occurrenceTracking[alertId].count += 1;
        }
        state.occurrenceTracking[alertId].lastSeen = now;
      }
    },
    updateAlertOccurrenceLastSeen(state, action: PayloadAction<string>) {
      const alertId = action.payload;
      const now = Date.now();
      if (state.occurrenceTracking[alertId]) {
        state.occurrenceTracking[alertId].lastSeen = now;
      }
    },
    cleanupResolvedAlerts(state) {
      const now = Date.now();
      const alertsToRemove: string[] = [];

      state.alerts.forEach((alert) => {
        if (alert.read) {
          const occurrence = state.occurrenceTracking[alert.id];
          if (occurrence?.resolvedAt) {
            const timeSinceResolved = now - occurrence.resolvedAt;
            if (timeSinceResolved >= RESOLUTION_COOLDOWN) {
              alertsToRemove.push(alert.id);
            }
          }
        }
      });

      if (alertsToRemove.length > 0) {
        state.alerts = state.alerts.filter(
          (alert) => !alertsToRemove.includes(alert.id),
        );
      }
    },
    clearAllAlerts(state) {
      state.alerts = [];
      state.occurrenceTracking = {};
    },
    updateAgentErrors(
      state,
      action: PayloadAction<{ agentId: string; errors: AgentErrors }>,
    ) {
      state.errors.agents[action.payload.agentId] = action.payload.errors;
    },
    clearAgentErrors(state, action: PayloadAction<string>) {
      delete state.errors.agents[action.payload];
    },
    updateSwarmErrors(state, action: PayloadAction<SwarmErrors>) {
      state.errors.swarm = action.payload;
    },
  },
});

export const {
  addAlert,
  removeAlert,
  markAlertAsRead,
  autoMarkAsRead,
  incrementAlertOccurrence,
  updateAlertOccurrenceLastSeen,
  cleanupResolvedAlerts,
  clearAllAlerts,
  updateAgentErrors,
  clearAgentErrors,
  updateSwarmErrors,
} = alertsSlice.actions;

export default alertsSlice.reducer;
