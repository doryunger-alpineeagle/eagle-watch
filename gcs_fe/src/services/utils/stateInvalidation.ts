import store from "../../store";
import {
  setAppState,
  setMapState,
  NestedStoreObject,
  getDefaultHomePosition,
} from "../../store/appDataSlice";
import {
  updateActiveAgents,
  updateSwarmAgents,
  updateActiveNodes,
  updateSwarmDetections,
  setLastUpdateSource,
} from "../../store/swarmStoreSlice";
import { clearAllAgentLayers } from "../../store/layerManagementSlice";
import {
  removeFovLayers,
  removeCameraFovLayer,
} from "../../components/map/map-utils/utils";
import { resetScanningModeForAllMarkers } from "../../components/map/map-utils/mapMarkers";
import maplibregl from "maplibre-gl";

export const invalidateStateOnReconnect = () => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;

  store.dispatch(updateActiveAgents([]));
  store.dispatch(updateSwarmAgents([]));
  store.dispatch(updateActiveNodes([]));
  store.dispatch(updateSwarmDetections({}));
  store.dispatch(setLastUpdateSource(null));

  store.dispatch(clearAllAgentLayers());

  store.dispatch(
    setAppState({
      missionDetails: {
        ...missionDetails,
        orbitLayer: "",
        geofenceLayer: "",
      },
      creatingSwarm: false,
      websocketActive: true,
      missionInitiated: false,
      appReady: false,
      errors: {},
      currentMenuItem: null,
      isOpenPopUp: false,
      isAgentsStatusOpen: false,
      isAgentPathToggleOpen: false,
      isAgentAltitudeToggleOpen: false,
      isSentinelDebugModeOpen: false,
      isSentinelPilotOpen: false,
      isRadarBeamsLayerActive: false,
      agentCollisionStates: {},
      zoomedToSwarm: false,
      isDebugMode: false,
      isScannerDisplayOpen: false,
      isPIPOpen: false,
      controlPanel: {
        expanded: false,
        selectedAgent: "",
        selectedSubTab: "overview",
      } as NestedStoreObject,
    }),
  );

  const map = (window as Window & { map?: maplibregl.Map }).map;
  const agents = store.getState().swarmData.swarmAgents || [];
  if (map && Array.isArray(agents)) {
    agents.forEach((agentId: string) => {
      removeFovLayers(agentId, map);
      removeCameraFovLayer(agentId, map);
    });
  }

  resetScanningModeForAllMarkers();
};

export const invalidateStateOnConnect = () => {
  store.dispatch(
    setMapState({
      geofenceLayer: false,
      orbitLayer: false,
      swarmReady: false,
    }),
  );

  const isMissionMode = process.env.REACT_APP_IS_MISSION_MODE === "true";
  const currentState = store.getState().appData.appState;
  const preservedEaglePilotStartTime = currentState.eaglePilotStartTime;

  store.dispatch(
    setAppState({
      zoomedToSwarm: false,
      agentType: process.env.REACT_APP_AGENT_TYPE || "uav",
      eagleModules: process.env.REACT_APP_EAGLEGCS_MODULES || "",
      defaultPosition: getDefaultHomePosition(),
      isMissionMode: process.env.REACT_APP_IS_MISSION_MODE === "true",
      isTestMode: process.env.REACT_APP_IS_TEST_MODE === "true",
      isSwarmMode: process.env.REACT_APP_IS_SWARM_MODE === "true",
      isDebugMode: false,
      isOpenPopUp: false,
      isAgentsStatusOpen: false,
      isAgentPathToggleOpen: false,
      isAgentAltitudeToggleOpen: false,
      isSwarmManagementOpen: false,
      isSentinelDebugModeOpen: false,
      currentPosition: { latitude: 0, longitude: 0, altitude: 0 },
      isSentinelPilotOpen: false,
      isRadarBeamsLayerActive: false,
      agentCollisionStates: {},
      eaglePilotActive: false,
      eaglePilotStartTime: preservedEaglePilotStartTime,
      sideMenuExpanded: false,
      swarmManagementToggled: false,
      isScannerDisplayOpen: false,
      isPIPOpen: false,
      isDebugToolOpen: false,
      debugToolAgentId: null,
      controlPanel: {
        expanded: false,
        selectedAgent: "",
        selectedSubTab: "overview",
      } as NestedStoreObject,
    }),
  );

  store.dispatch(updateSwarmDetections({}));
  store.dispatch(clearAllAgentLayers());

  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;

  if (isMissionMode) {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          missionStatus: "inactive",
          currentStep: "",
        },
        missionInitiated: false,
        isDemoMode: process.env.REACT_APP_IS_DEMO_MODE === "true",
      }),
    );
  } else {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          missionStatus: "inactive",
          currentStep: "",
          orbitCenterCoordinates: undefined,
          orbitCenterCoordinatesText: undefined,
          orbitRadius: undefined,
          minOrbitAltitude: undefined,
        },
        orbit: null,
        geofence: null,
      }),
    );
  }

  resetScanningModeForAllMarkers();
};
