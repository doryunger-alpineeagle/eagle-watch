import { store } from "../../../store";
import { NestedStoreObject } from "../../../types";
import { setAppState, setMapState } from "../../../store/appDataSlice";
import { generateMissionName } from "./missionLifecycle";

export const updateMissionDetails = (
  key: string,
  value: string | boolean | number,
  nestedKey?: string,
) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  if (nestedKey) {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          [nestedKey]: {
            ...(missionDetails[nestedKey] as NestedStoreObject),
            [key]: value,
          },
        },
      }),
    );
  } else {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          [key]: value,
        },
      }),
    );
  }
};

export const clearAllMissionData = () => {
  const missionName = generateMissionName("MISSION");
  store.dispatch(setMapState({ orbitLayer: false, geofenceLayer: false }));
  store.dispatch(
    setAppState({
      missionDetails: {
        stepCompletion: {
          missionData: false,
          defineOrbit: false,
          geofence: false,
          editGeofence: false,
          editOrbit: false,
          departureApproachDirection: false,
          missionObjectives: false,
        },

        missionName: missionName,
      },
      currentMenuItem: null,
      createdGeofence: false,
      missionInitiated: false,
      pushedMissionsId: 0,
      geofence: null,
      orbit: null,
      editGeofence: false,
      editOrbit: false,
      appReady: false,
      errors: {},
    }),
  );
};

export const removeEditData = (featureType?: "orbit" | "geofence") => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  if (
    (!featureType || featureType === "orbit") &&
    missionDetails.editOrbitCenterCoordinates !== undefined
  ) {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          editOrbitCenterCoordinates: undefined,
          editOrbitCenterCoordinatesText: undefined,
          editOrbitRadius: undefined,
          editMinOrbitAltitude: undefined,
          stepCompletion: {
            ...(missionDetails.stepCompletion as NestedStoreObject),
            editDefineOrbit: false,
            editOrbit: false,
          },
        },
        editOrbit: false,
      }),
    );
  }
  if (
    (!featureType || featureType === "geofence") &&
    missionDetails.editGeofenceCenterCoordinates !== undefined
  ) {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          editGeofenceCenterCoordinates: undefined,
          editGeofenceCenterCoordinatesText: undefined,
          editGeofenceRadius: undefined,
          editMinGeofenceAltitude: undefined,
          stepCompletion: {
            ...(missionDetails.stepCompletion as NestedStoreObject),
            editGeofence: false,
          },
        },
        editGeofence: false,
      }),
    );
  }
  store.dispatch(
    setMapState({ editOrbitLayer: false, editGeofenceLayer: false }),
  );
};

export const restartToPlanningMode = () => {
  const swarmData = store.getState().swarmData;
  if (!swarmData.activeNodes.length) {
    const missionDetails = store.getState().appData.appState
      .missionDetails as NestedStoreObject;
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          missionStatus: "inactive",
        },
        missionInitiated: false,
      }),
    );
    clearAllMissionData();
  } else if (swarmData.activeNodes.length) {
    const currentAgentsInMIssion = swarmData.activeNodes.filter((agent) => {
      const agentData = swarmData.agentsData[agent] as NestedStoreObject;
      return (
        agentData &&
        agentData.status !== "idle" &&
        agentData &&
        agentData.status !== "landed"
      );
    });
    if (currentAgentsInMIssion.length < swarmData.activeNodes.length / 2) {
      const missionDetails = store.getState().appData.appState
        .missionDetails as NestedStoreObject;
      store.dispatch(
        setAppState({
          missionDetails: {
            ...missionDetails,
            missionStatus: "inactive",
          },
          missionInitiated: false,
        }),
      );
      clearAllMissionData();
    }
  }
};
