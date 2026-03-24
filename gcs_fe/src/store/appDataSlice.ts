import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface DefaultPosition {
  latitude: number;
  longitude: number;
  altitude: number;
}

const DEFAULT_HOME_FALLBACK: DefaultPosition = {
  latitude: 49.13518231686216,
  longitude: 8.636520589481801,
  altitude: 48.0,
};

export function getDefaultHomePosition(): DefaultPosition {
  const raw = process.env.REACT_APP_DEFAULT_HOME_POSITION;
  if (!raw || typeof raw !== "string") return DEFAULT_HOME_FALLBACK;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      "latitude" in parsed &&
      "longitude" in parsed &&
      "altitude" in parsed &&
      typeof (parsed as Record<string, unknown>).latitude === "number" &&
      typeof (parsed as Record<string, unknown>).longitude === "number" &&
      typeof (parsed as Record<string, unknown>).altitude === "number"
    ) {
      return {
        latitude: (parsed as Record<string, number>).latitude,
        longitude: (parsed as Record<string, number>).longitude,
        altitude: (parsed as Record<string, number>).altitude,
      };
    }
  } catch {
    return DEFAULT_HOME_FALLBACK;
  }
  return DEFAULT_HOME_FALLBACK;
}

export interface LatencyMeasurement {
  agentId: string;
  deviation: number;
  timestamp: number;
  refPos: { lat: number; lon: number };
  animPos: { lat: number; lon: number };
}

export interface NestedStoreObject {
  [key: string]: string | number | boolean | NestedStoreObject;
}

export interface AppDataState {
  mapState: Record<string, string | boolean | string[]>;
  appState: Record<
    string,
    | string
    | boolean
    | null
    | number
    | NestedStoreObject
    | string[]
    | DefaultPosition
  >;
  latencyMeasurements: Record<string, LatencyMeasurement[]>;
}

const initialState: AppDataState = {
  mapState: {
    loaded: false,
    orbitLayer: false,
    geofenceLayer: false,
    swarmReady: false,
    debugLayers: ["agent-radar-beams"],
  },
  appState: {
    creatingSwarm: false,
    createdGeofence: false,
    missionInitiated: process.env.REACT_APP_IS_DEMO_MODE === "true",
    currentSwarm: null,
    pushedMissionsId: 0,
    swarmStatus: null,
    zoomedToSwarm: false,
    videoEnabled: false,
    mapVideoEnabled: false,
    videoFixedLayout: false,
    splitScreenEnabled: false,
    sideMenuExpanded: false,
    agentType: process.env.REACT_APP_AGENT_TYPE || "uav",
    eagleModules: process.env.REACT_APP_EAGLEGCS_MODULES || "",
    currentPosition: {
      latitude: 0,
      longitude: 0,
      altitude: 0,
    },
    defaultPosition: getDefaultHomePosition(),
    currentMenuItem: null,
    websocketActive: false,
    updatedHomePosition: false,
    editGeofence: false,
    editOrbit: false,
    geofence: null,
    orbit: null,
    appReady: false,
    missionDetails: {
      stepCompletion: {
        missionData: false,
        defineOrbit: false,
        geofence: false,
        editDefineOrbit: false,
        editGeofence: false,
        departureApproachDirection: false,
        missionObjectives: false,
      },
      missionStatus: process.env.REACT_APP_IS_DEMO_MODE === "true",
      orbitLayer: "",
      geofenceLayer: "",
      batteryWarning: false,
    },
    isOpenPopUp: false,
    isAgentsStatusOpen: false,
    isAgentPathToggleOpen: false,
    isAgentAltitudeToggleOpen: false,
    isSentinelDebugModeOpen: false,
    isSentinelPilotOpen: false,
    isSwarmManagementOpen: false,
    swarmManagementToggled: false,
    isScannerDisplayOpen: false,
    scannerDisplayAgentId: null as string | null,
    isDebugToolOpen: false,
    debugToolAgentId: null as string | null,
    isPIPOpen: false,
    eaglePilotActive: false,
    eaglePilotStartTime: null,
    batteryLowWarning: false,
    errors: {},

    longestTrackingTime: 0,
    mostRecentMeasurement: 0,
    isRadarBeamsLayerActive: false,
    agentCollisionStates: {},
    hotkeysDialogShown: false,
    selectedAgentTab: "overview",
    controlPanel: {
      expanded: false,
      selectedAgent: "",
      selectedSubTab: "overview",
    } as NestedStoreObject,
    systemIsReady: false,
    isNavButtonHovered: false,
  },
  latencyMeasurements: {},
};

const appDataSlice = createSlice({
  name: "appData",
  initialState,
  reducers: {
    setMapState(
      state,
      action: PayloadAction<Record<string, string | boolean | string[]>>,
    ) {
      state.mapState = { ...state.mapState, ...action.payload };
    },
    setAppState(state, action) {
      state.appState = { ...state.appState, ...action.payload };
    },

    setVideoEnabled(state, action: PayloadAction<boolean>) {
      state.appState.videoEnabled = action.payload;
    },
    setMapVideoEnabled(state, action: PayloadAction<boolean>) {
      state.appState.mapVideoEnabled = action.payload;
    },
    setVideoFixedLayout(state, action: PayloadAction<boolean>) {
      state.appState.videoFixedLayout = action.payload;
    },
    setSplitScreenEnabled(state, action: PayloadAction<boolean>) {
      state.appState.splitScreenEnabled = action.payload;
    },
    setSideMenuExpanded(state, action: PayloadAction<boolean>) {
      state.appState.sideMenuExpanded = action.payload;
    },
    addLatencyMeasurement(
      state,
      action: PayloadAction<{
        agentId: string;
        measurement: LatencyMeasurement;
      }>,
    ) {
      const { agentId, measurement } = action.payload;

      if (!state.latencyMeasurements) {
        state.latencyMeasurements = {};
      }

      if (!state.latencyMeasurements[agentId]) {
        state.latencyMeasurements[agentId] = [];
      }

      state.latencyMeasurements[agentId].push(measurement);

      if (state.latencyMeasurements[agentId].length > 50) {
        state.latencyMeasurements[agentId] =
          state.latencyMeasurements[agentId].slice(-50);
      }
    },
    setOpenPopoverId(state, action: PayloadAction<string | null>) {
      state.appState.openPopoverId = action.payload;
    },
    setBatteryLowWarning(state, action: PayloadAction<boolean>) {
      state.appState.batteryLowWarning = action.payload;
    },
    updateLongestTrackingTime(state, action: PayloadAction<number>) {
      const currentLongest =
        (state.appState.longestTrackingTime as number) || 0;
      if (action.payload > currentLongest) {
        state.appState.longestTrackingTime = action.payload;
      }
    },
    updateMostRecentMeasurement(state, action: PayloadAction<number>) {
      state.appState.mostRecentMeasurement = action.payload;
    },
    setMenuState(
      state,
      action: PayloadAction<{
        menuType:
          | "agentsStatus"
          | "sentinelLayers"
          | "agentAltitudeToggle"
          | "sentinelDebug"
          | "sentinelPilot"
          | "swarmManagement"
          | "popUp";
      }>,
    ) {
      const { menuType } = action.payload;

      state.appState.isAgentsStatusOpen = false;
      state.appState.isAgentPathToggleOpen = false;
      state.appState.isAgentAltitudeToggleOpen = false;
      state.appState.isSentinelDebugModeOpen = false;
      state.appState.isSentinelPilotOpen = false;
      state.appState.isSwarmManagementOpen = false;
      state.appState.isOpenPopUp = false;

      switch (menuType) {
        case "agentsStatus":
          state.appState.isAgentsStatusOpen = true;
          break;
        case "sentinelLayers":
          state.appState.isAgentPathToggleOpen = true;
          break;
        case "agentAltitudeToggle":
          state.appState.isAgentAltitudeToggleOpen = true;
          break;
        case "sentinelDebug":
          state.appState.isSentinelDebugModeOpen = true;
          break;
        case "sentinelPilot":
          state.appState.isSentinelPilotOpen = true;
          break;
        case "swarmManagement":
          state.appState.isSwarmManagementOpen = true;
          break;
        case "popUp":
          state.appState.isOpenPopUp = true;
          break;
      }
    },
    setSelectedAgentTab(
      state,
      action: PayloadAction<"overview" | "energy" | "communication" | "gps">,
    ) {
      state.appState.selectedAgentTab = action.payload;
    },
    setSystemIsReady(state, action: PayloadAction<boolean>) {
      state.appState.systemIsReady = action.payload;
    },
    setControlPanelState(
      state,
      action: PayloadAction<{
        expanded?: boolean;
        selectedAgent?: string | null;
        selectedSubTab?: string;
        activeTab?: string;
        expandedCategory?: string;
      }>,
    ) {
      if (
        !state.appState.controlPanel ||
        typeof state.appState.controlPanel !== "object"
      ) {
        state.appState.controlPanel = {
          expanded: false,
          selectedAgent: "",
          selectedSubTab: "overview",
          activeTab: "status",
        } as NestedStoreObject;
      }
      if (action.payload.expanded !== undefined) {
        (state.appState.controlPanel as NestedStoreObject).expanded =
          action.payload.expanded;
      }
      if (action.payload.selectedAgent !== undefined) {
        (state.appState.controlPanel as NestedStoreObject).selectedAgent =
          action.payload.selectedAgent || "";
      }
      if (action.payload.selectedSubTab !== undefined) {
        (state.appState.controlPanel as NestedStoreObject).selectedSubTab =
          action.payload.selectedSubTab;
      }
      if (action.payload.activeTab !== undefined) {
        (state.appState.controlPanel as NestedStoreObject).activeTab =
          action.payload.activeTab;
      }
      if (action.payload.expandedCategory !== undefined) {
        (state.appState.controlPanel as NestedStoreObject).expandedCategory =
          action.payload.expandedCategory;
      }
    },
  },
});

export const {
  setMapState,
  setAppState,
  setMapVideoEnabled,
  setVideoEnabled,
  setVideoFixedLayout,
  setSplitScreenEnabled,
  setSideMenuExpanded,
  addLatencyMeasurement,
  setOpenPopoverId,
  setBatteryLowWarning,
  updateLongestTrackingTime,
  updateMostRecentMeasurement,
  setMenuState,
  setSelectedAgentTab,
  setSystemIsReady,
  setControlPanelState,
} = appDataSlice.actions;

export const getLatencyStats = (
  measurements: LatencyMeasurement[],
): {
  average: number;
  min: number;
  max: number;
  count: number;
} | null => {
  if (!measurements || measurements.length === 0) {
    return null;
  }

  const deviations = measurements.map((m) => m.deviation);
  const sum = deviations.reduce((a, b) => a + b, 0);

  return {
    average: sum / deviations.length,
    min: Math.min(...deviations),
    max: Math.max(...deviations),
    count: deviations.length,
  };
};

export default appDataSlice.reducer;
