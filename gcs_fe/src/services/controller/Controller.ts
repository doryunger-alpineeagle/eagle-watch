import { Store } from "redux";
import { RootState } from "../../store";
import WebSocketClient from "../websocket/websocketClient";
import { setAppState, setMapState } from "../../store/appDataSlice";
import {
  initiateSwarm,
  handleSwarmMissionData,
  checkOfflineAgents,
  clearAllMissionData,
} from "./helpers";
import { NestedStoreObject, SwarmDataResponseType } from "../../types";
import { zoomToObject } from "../../components/map/Map";
import { updateMissionDetails, generateMissionName } from "./helpers";

class Controller {
  store: Store<RootState>;
  unsubscribe: () => void;
  websocketClient: WebSocketClient;
  swarmGeofence: RootState["swarmData"]["agentsData"]["geofence"];
  swarmOrbit: RootState["swarmData"]["agentsData"]["orbit"];

  constructor(store: Store<RootState>, websocketClient: WebSocketClient) {
    this.store = store;
    this.websocketClient = websocketClient;
    this.unsubscribe = this.store.subscribe(this.handleStateChange.bind(this));
    this.swarmGeofence = this.store.getState().swarmData.agentsData.geofence;
    this.swarmOrbit = this.store.getState().swarmData.agentsData.orbit;
  }

  determineMissionStatus(swarmData: SwarmDataResponseType): string {
    const swarmActiveAgents = this.store.getState().swarmData.activeNodes;
    const isMissionInitiated =
      this.store.getState().appData.appState.missionInitiated;
    let hasAgentAboveGround = false;
    const currentMissionStatus = (
      this.store.getState().appData.appState.missionDetails as NestedStoreObject
    )?.missionStatus;
    if (currentMissionStatus === "edit") {
      return "edit";
    }
    if (currentMissionStatus === "stopped") {
      return "stopped";
    }
    if (swarmActiveAgents.length === 0) {
      return "inactive";
    }
    const groundAgents = [];
    for (const agent of swarmActiveAgents) {
      const agentData = swarmData[agent] as NestedStoreObject;
      if (!agentData) continue;

      const currentAgentLocalPosition = agentData["local_position"] as {
        lon: number;
        lat: number;
        alt: number;
      };
      const currentAgentStatus = agentData["status"];

      if (currentAgentLocalPosition && currentAgentLocalPosition.alt > 5) {
        hasAgentAboveGround = true;
        break;
      } else if (
        currentAgentLocalPosition &&
        currentAgentLocalPosition.alt <= 5 &&
        isMissionInitiated
      ) {
        hasAgentAboveGround = true;
        break;
      } else if (
        (currentAgentLocalPosition &&
          currentAgentLocalPosition.alt <= 5 &&
          currentAgentStatus === "idle") ||
        currentAgentStatus === "landed"
      ) {
        groundAgents.push(agent);
      }
    }
    if (
      groundAgents.length === swarmActiveAgents.length &&
      this.store.getState().appData.appState.missionInitiated === false
    ) {
      return "inactive";
    }

    return hasAgentAboveGround ? "active" : "inactive";
  }

  swarmStarter() {
    const { appState } = this.store.getState().appData;
    const { mapState } = this.store.getState().appData;
    const { swarmData } = this.store.getState();
    const { activeAgents } = swarmData;
    const { currentPosition } = appState;
    const { activeNodes } = swarmData;

    if (
      appState.appReady &&
      mapState.loaded &&
      activeAgents.length > 0 &&
      !appState.creatingSwarm &&
      !activeNodes.length &&
      currentPosition
    ) {
      const swarmName = "swarm1";
      this.store.dispatch(setAppState({ creatingSwarm: true }));
      initiateSwarm(
        swarmName,
        (process.env.REACT_APP_SWARM_AGENTS || "uav1,uav2,uav3,uav4").split(
          ",",
        ),
        currentPosition as { lat: number; lon: number; alt: number },
      );
      this.store.dispatch(setAppState({ currentSwarm: swarmName }));
      this.store.dispatch(setAppState({ updatedHomePosition: true }));
    }
  }

  handleStateChange() {
    const { appState } = this.store.getState().appData;
    const { mapState } = this.store.getState().appData;
    const { swarmData } = this.store.getState();
    const { activeNodes, swarmAgents, swarmStatus } = swarmData;
    const agentsData = swarmData.agentsData ?? swarmData;
    const missionDetails = appState.missionDetails as NestedStoreObject;
    const isTestMode = appState.isTestMode;
    const isSwarmMode = appState.isSwarmMode;
    if (!missionDetails.missionName) {
      updateMissionDetails("missionName", generateMissionName("Mission"));
    }
    if (
      mapState.loaded &&
      !mapState.swarmReady &&
      !appState.zoomedToSwarm &&
      activeNodes &&
      activeNodes.length > 0
    ) {
      for (const agentId of activeNodes) {
        const agentData = agentsData[agentId];
        if (
          agentData &&
          typeof agentData === "object" &&
          "global_position" in agentData &&
          (agentData.global_position as { lat: number; lon: number }).lat !==
            0 &&
          (agentData.global_position as { lat: number; lon: number }).lon !== 0
        ) {
          const position = agentData.global_position as {
            lat: number;
            lon: number;
            alt?: number;
          };
          if (
            position &&
            typeof position.lat === "number" &&
            typeof position.lon === "number"
          ) {
            if (window.map) {
              zoomToObject(window.map, [position.lon, position.lat], 14);
              this.store.dispatch(setAppState({ zoomedToSwarm: true }));
              this.store.dispatch(setMapState({ swarmReady: true }));
            }
            break;
          }
        }
      }
    }

    const appStateOrbit = this.store.getState().appData.appState.orbit as {
      lon: number;
      lat: number;
      radius: number;
      alt: number;
    };
    const appStateGeofence = this.store.getState().appData.appState
      .geofence as { lon: number; lat: number; radius: number; alt: number };
    if (swarmStatus !== this.store.getState().appData.appState.swarmStatus) {
      this.store.dispatch(setAppState({ swarmStatus }));
      if (swarmStatus === "mission_started") {
        this.store.dispatch(
          setAppState({
            missionDetails: {
              ...(appState.missionDetails as NestedStoreObject),
              missionStatus: "active",
            },
            missionInitiated: true,
          }),
        );
      }
    }

    if (!appState.currentSwarm || !activeNodes.length || !swarmAgents.length) {
      this.swarmStarter();
    }

    if (!mapState.loaded || !agentsData) {
      return;
    }
    checkOfflineAgents();
    const checkedMissionStatus = this.determineMissionStatus(
      agentsData as SwarmDataResponseType,
    );

    if (checkedMissionStatus === "active" || isTestMode) {
      const missionDetails = appState.missionDetails as NestedStoreObject;
      if (missionDetails.missionStatus !== "active") {
        this.store.dispatch(
          setAppState({
            missionDetails: { ...missionDetails, missionStatus: "active" },
            missionInitiated: true,
          }),
        );
      }
      if (isSwarmMode) {
        const geofenceData = (agentsData.geofence ?? {}) as NestedStoreObject;
        if (
          (appStateGeofence &&
            appStateGeofence.lon &&
            appStateGeofence.lat &&
            geofenceData &&
            hasCoordinatesChanged(appStateGeofence, geofenceData)) ||
          (geofenceData &&
            (!appStateGeofence || Object.keys(appStateGeofence).length === 0))
        ) {
          handleSwarmMissionData(
            agentsData as SwarmDataResponseType,
            "geofence",
          );
        }

        const orbitData = (agentsData.orbit ?? {}) as NestedStoreObject;

        const hasValidOrbitData = Boolean(
          orbitData &&
            typeof orbitData === "object" &&
            Object.keys(orbitData).length > 0 &&
            orbitData.lon &&
            orbitData.lat &&
            orbitData.radius,
        );

        const hasCurrentOrbitData = Boolean(
          appStateOrbit &&
            appStateOrbit.lon &&
            appStateOrbit.lat &&
            appStateOrbit.radius,
        );

        if (
          hasValidOrbitData ||
          (Object.keys(orbitData || {}).length === 0 && hasCurrentOrbitData)
        ) {
          handleSwarmMissionData(agentsData as SwarmDataResponseType, "orbit");
        }
      } else {
        this.handleIndividualAgentMissionData();
      }
    } else if (checkedMissionStatus === "inactive") {
      const missionDetails = appState.missionDetails as NestedStoreObject;
      if (
        (mapState.orbitLayer || mapState.geofenceLayer) &&
        appState.isDemoMode
      ) {
        this.store.dispatch(
          setMapState({ orbitLayer: false, geofenceLayer: false }),
        );
        clearAllMissionData();
      }

      if (
        missionDetails.missionStatus !== "inactive" &&
        missionDetails.missionStatus !== "stopped"
      ) {
        this.store.dispatch(
          setAppState({
            missionDetails: { ...missionDetails, missionStatus: "inactive" },
            missionInitiated: false,
          }),
        );
      }
    }
  }

  stopListening() {
    this.unsubscribe();
  }

  handleIndividualAgentMissionData() {}
}

const hasCoordinatesChanged = (
  current: NestedStoreObject,
  new_: NestedStoreObject,
) => {
  return (
    current.lon !== new_.lon ||
    current.lat !== new_.lat ||
    current.radius !== new_.radius ||
    current.alt !== new_.alt
  );
};

export default Controller;
