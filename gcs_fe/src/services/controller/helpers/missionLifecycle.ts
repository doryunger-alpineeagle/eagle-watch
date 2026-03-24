import { store } from "../../../store";
import { NestedStoreObject } from "../../../types";
import { setAppState } from "../../../store/appDataSlice";
import { swarmCommands } from "../../commands/swarmCommands";

const createInitiateCommand = () => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const appState = store.getState().appData.appState;
  const stepCompletion = missionDetails?.stepCompletion as NestedStoreObject;
  const geofenceDetails = appState?.geofence as NestedStoreObject;
  const orbitDetails = appState?.orbit as NestedStoreObject;
  const startAngle = (missionDetails?.startAngle as number) ?? 0;
  const endAngle = (missionDetails?.endAngle as number) ?? 0;
  const appDepDirections = { start_angle: startAngle, end_angle: endAngle };
  const { swarmAgents } = store.getState().swarmData;
  if (
    geofenceDetails &&
    orbitDetails &&
    missionDetails &&
    stepCompletion.missionData &&
    stepCompletion.missionObjectives &&
    swarmAgents
  ) {
    const gcsTypes = store.getState().gcsTypes;
    const geofence = geofenceDetails;
    const orbit = orbitDetails;
    const currentPushedMissionsId =
      (store.getState().appData.appState.pushedMissionsId as number) ?? 0;
    let updatedPushedMissionsId = currentPushedMissionsId;
    const pushedMissions = [
      {
        command: {
          command_type: gcsTypes.CommandTypes.doOrbit,
          payload: orbit,
        },
        minimum_waypoint: 4,
        deployed_agents: [],
        exception_agents: [],
        id: updatedPushedMissionsId++,
      },
    ];
    store.dispatch(setAppState({ pushedMissionsId: updatedPushedMissionsId }));
    return {
      appDepDirections,
      geofence,
      orbit,
      pushedMissions,
      agents: swarmAgents,
    };
  }
};

export const initiateAndStartMission = async () => {
  return new Promise<void>((resolve) => {
    const swarmData = store.getState().swarmData;
    const currentSwarm = store.getState().appData.appState.currentSwarm;
    if (!swarmData.swarmAgents || swarmData.swarmAgents.length === 0) {
      console.error("No agents available to initiate mission");
      return;
    }
    const initiateMissionData = createInitiateCommand();
    if (initiateMissionData) {
      const { geofence, appDepDirections, pushedMissions, orbit, agents } =
        initiateMissionData;
      swarmCommands.initiateMissionItems(
        currentSwarm as string,
        { geofence, appDepDirections, pushedMissions, orbit },
        agents,
      );
      store.dispatch(setAppState({ missionInitiated: true }));
      store.dispatch(setAppState({ currentMenuItem: null }));
      const missionDetails = store.getState().appData.appState
        .missionDetails as NestedStoreObject;
      store.dispatch(
        setAppState({
          missionDetails: {
            ...missionDetails,
            currentStep: "",
          },
        }),
      );
    }
    const checkCondition = () => {
      const currentSwarmData = store.getState().swarmData;
      const missionDetails = store.getState().appData.appState
        .missionDetails as NestedStoreObject;
      const agentsData = currentSwarmData.agentsData as NestedStoreObject;
      const allAgentLoadedMission = currentSwarmData.activeNodes.every(
        (agent) => {
          return (
            agentsData[agent] &&
            (agentsData[agent] as NestedStoreObject).mission_loaded
          );
        },
      );
      const errors = swarmData.activeNodes.reduce(
        (acc, agent) => {
          const agentData = agentsData[agent] as NestedStoreObject;
          if (agentData) {
            const agentErrors = agentData.errors;
            if (agentErrors !== null && agentErrors !== undefined)
              acc.push({ [agent]: agentErrors as string });
          }
          return acc;
        },
        [] as Record<string, string>[],
      );

      if (errors.length) {
        console.error("Error loading mission for agent", errors);
      }
      if (allAgentLoadedMission) {
        store.dispatch(setAppState({ missionStarted: true }));
        store.dispatch(
          setAppState({
            missionDetails: { ...missionDetails, missionStatus: "active" },
          }),
        );
        resolve();
      } else {
        setTimeout(checkCondition, 1000);
      }
    };

    checkCondition();
  })
    .then(() => {
      const swarmData = store.getState().swarmData;

      swarmCommands.startMission("swarm1", swarmData.swarmAgents);
    })
    .catch((error) => {
      console.error("Failed to initiate and start mission:", error);
    });
};

export const initiateSwarm = (
  swarm_id: string,
  agents: string[],
  newHomePosition?: { [key: string]: number },
) => {
  swarmCommands.createSwarm(swarm_id, agents, newHomePosition);
};

export const generateMissionName = (prefix: string): string => {
  const date = new Date();
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${prefix} ${day}-${month}-${year} ${hours}:${minutes}`;
};
