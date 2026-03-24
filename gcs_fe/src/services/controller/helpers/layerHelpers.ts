import { store } from "../../../store";
import { NestedStoreObject, SwarmDataResponseType } from "../../../types";
import { setAppState } from "../../../store/appDataSlice";
import { removeEditData } from "./missionState";

export const updateOrbitDetailsStore = (
  mode: string,
  data: { lon: number; lat: number; radius: number; alt: number },
) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lon, lat, radius, alt } = data;
  if (mode === "edit")
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          editOrbitCenterCoordinates: {
            lon: lon,
            lat: lat,
          },
          editOrbitCenterCoordinatesText: `${lon},${lat}`,
          editOrbitRadius: radius,
          editMinOrbitAltitude: alt,
        },
        editOrbit: {
          lon: lon,
          lat: lat,
          radius: typeof radius === "string" ? parseFloat(radius) : radius,
          alt: typeof alt === "string" ? parseFloat(alt) : alt,
        },
      }),
    );
  else {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          orbitCenterCoordinates: {
            lon: lon,
            lat: lat,
          },
          orbitCenterCoordinatesText: `${lon},${lat}`,
          orbitRadius: radius,
          minOrbitAltitude: alt,
        },
        orbit: {
          lon: lon,
          lat: lat,
          radius: typeof radius === "string" ? parseFloat(radius) : radius,
          alt: typeof alt === "string" ? parseFloat(alt) : alt,
        },
      }),
    );
  }
};

export const updateGeofenceDetailsStore = (
  mode: string,
  data: { lon: number; lat: number; radius: number; alt: number },
) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lon, lat, radius, alt } = data;
  if (mode === "edit")
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          editGeofenceCenterCoordinates: {
            lon: lon,
            lat: lat,
          },
          editGeofenceCenterCoordinatesText: `${lon},${lat}`,
          editGeofenceRadius: radius,
          editMinGeofenceAltitude: alt,
        },
        editGeofence: {
          lon: lon,
          lat: lat,
          radius: typeof radius === "string" ? parseFloat(radius) : radius,
          alt: typeof alt === "string" ? parseFloat(alt) : alt,
        },
      }),
    );
  else {
    store.dispatch(
      setAppState({
        missionDetails: {
          ...missionDetails,
          geofenceCenterCoordinates: {
            lon: lon,
            lat: lat,
          },
          geofenceCenterCoordinatesText: `${lon},${lat}`,
          geofenceRadius: missionDetails.geofenceRadius ?? 2500,
          minGeofenceAltitude: missionDetails.minGeofenceAltitude ?? 400,
        },
        geofence: {
          lon: lon,
          lat: lat,
          radius: typeof radius === "string" ? parseFloat(radius) : radius,
          alt: typeof alt === "string" ? parseFloat(alt) : alt,
        },
      }),
    );
  }
};

export const replaceMissionLayers = () => {
  const appState = store.getState().appData.appState;
  const newOrbit = appState.editOrbit as NestedStoreObject;
  const newGeofence = appState.editGeofence as NestedStoreObject;
  if (
    newOrbit &&
    appState.orbit &&
    newOrbit.lon &&
    newOrbit.lat &&
    newOrbit.radius &&
    newOrbit.alt
  ) {
    updateOrbitDetailsStore(
      "active",
      newOrbit as { lon: number; lat: number; radius: number; alt: number },
    );
  }
  if (
    newGeofence &&
    appState.geofence &&
    newGeofence.lon &&
    newGeofence.lat &&
    newGeofence.radius &&
    newGeofence.alt
  ) {
    updateGeofenceDetailsStore(
      "active",
      newGeofence as { lon: number; lat: number; radius: number; alt: number },
    );
  }
};

export const isMissionInProgress = (
  swarmData: SwarmDataResponseType,
): boolean => {
  const swarmAgents = store.getState().swarmData.activeNodes;
  const agentsData = swarmData;
  const agentsWithMissionInProgress: string[] = [];
  for (const agent of swarmAgents) {
    const agentData = agentsData[agent] as NestedStoreObject;
    if (!agentData) continue;
    if (
      (agentData["waypoint_reached"] as number) >= 1 ||
      (agentData["state"] as NestedStoreObject)["mode"] === "AUTO.MISSION"
    )
      agentsWithMissionInProgress.push(agent);
  }
  if (agentsWithMissionInProgress.length > swarmAgents.length / 2) return true;
  return false;
};

export const handleSwarmMissionData = (
  swarmData: SwarmDataResponseType,
  dataType: "orbit" | "geofence",
) => {
  const { appState } = store.getState().appData;
  const agentsData = swarmData;

  if (dataType === "orbit" && typeof agentsData === "object") {
    const orbitData = agentsData.orbit as { [key: string]: number };
    const currentOrbit = appState.orbit as {
      lon: number;
      lat: number;
      radius: number;
      alt: number;
    } | null;

    if (!orbitData || !orbitData.lon || !orbitData.lat || !orbitData.radius) {
      if (currentOrbit) {
        store.dispatch(setAppState({ orbit: null }));
      }
      return;
    }

    const newOrbitDetails = {
      lon: orbitData.lon,
      lat: orbitData.lat,
      radius: orbitData.radius,
      alt: orbitData.alt,
    };

    if (!currentOrbit) {
      updateOrbitDetailsStore("orbit", newOrbitDetails);
      return;
    }

    if (currentOrbit.alt !== newOrbitDetails.alt) {
      updateOrbitDetailsStore("orbit", newOrbitDetails);
    }
  }
  if (
    dataType === "geofence" &&
    typeof agentsData === "object" &&
    "geofence" in agentsData
  ) {
    const geofenceData = agentsData.geofence as { [key: string]: number };
    const geofenceDetails = {
      lon: geofenceData.lon,
      lat: geofenceData.lat,
      radius: geofenceData.radius,
      alt: geofenceData.alt === 0 ? 400 : geofenceData.alt,
    };
    updateGeofenceDetailsStore("geofence", geofenceDetails);
    if (
      (appState.missionDetails as NestedStoreObject)?.missionStatus !==
        "edit" &&
      appState.editGeofence !== false
    )
      removeEditData("geofence");
  }
};
