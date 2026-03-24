import { store } from "../../../../../store";
import {
  updateMarkerDistances as updateMarkerDistancesAction,
  MarkerDistanceData,
} from "../../../../../store/mapMarkersSlice";
import { calculateDistance } from "../../../../../utils/geometryUtils";

interface DroneData {
  global_position?: {
    lat: number;
    lon: number;
    alt?: number;
  };
  [key: string]: unknown;
}

interface SwarmData {
  agentsData: Record<string, DroneData>;
  [key: string]: unknown;
}

let updateInterval: NodeJS.Timeout | null = null;
const UPDATE_INTERVAL_MS = 500;

const findApproachingDetection = (
  markerPosition: [number, number],
): {
  droneName: string;
  position: [number, number];
  distance: number;
} | null => {
  const state = store.getState();
  const swarmDetections = state.swarmData.swarmDetections;

  if (!swarmDetections || Object.keys(swarmDetections).length === 0) {
    return null;
  }

  let nearestApproachingDetection: {
    droneName: string;
    position: [number, number];
    distance: number;
  } | null = null;

  Object.entries(swarmDetections).forEach(([, detection]) => {
    if (
      detection.is_approaching &&
      detection.longitude &&
      detection.latitude &&
      detection.longitude !== 0 &&
      detection.latitude !== 0
    ) {
      const detectionPosition: [number, number] = [
        detection.longitude,
        detection.latitude,
      ];
      const distance = calculateDistance(markerPosition, detectionPosition);

      if (
        nearestApproachingDetection === null ||
        distance < nearestApproachingDetection.distance
      ) {
        nearestApproachingDetection = {
          droneName: `detection-${detection.track_id}`,
          position: detectionPosition,
          distance: distance,
        };
      }
    }
  });

  return nearestApproachingDetection;
};

const findNearestDrone = (
  markerPosition: [number, number],
  swarmData: SwarmData,
): {
  droneName: string;
  position: [number, number];
  distance: number;
} | null => {
  if (
    !swarmData?.agentsData ||
    Object.keys(swarmData.agentsData).length === 0
  ) {
    return null;
  }

  const approachingSentinel = process.env.REACT_APP_APPROACHING_SENTINEL;
  if (approachingSentinel && swarmData.agentsData[approachingSentinel]) {
    const sentinel = swarmData.agentsData[approachingSentinel];
    if (
      sentinel?.global_position &&
      typeof sentinel.global_position.lat === "number" &&
      typeof sentinel.global_position.lon === "number" &&
      sentinel.global_position.lat !== 0 &&
      sentinel.global_position.lon !== 0
    ) {
      const sentinelPosition: [number, number] = [
        sentinel.global_position.lon,
        sentinel.global_position.lat,
      ];
      const distance = calculateDistance(markerPosition, sentinelPosition);

      return {
        droneName: approachingSentinel,
        position: sentinelPosition,
        distance: distance,
      };
    }
  }

  const approachingDetection = findApproachingDetection(markerPosition);
  if (approachingDetection) {
    return approachingDetection;
  }

  let nearestDrone: {
    droneName: string;
    position: [number, number];
    distance: number;
  } | null = null;

  Object.entries(swarmData.agentsData).forEach(([droneName, drone]) => {
    if (
      drone?.global_position &&
      typeof drone.global_position.lat === "number" &&
      typeof drone.global_position.lon === "number" &&
      drone.global_position.lat !== 0 &&
      drone.global_position.lon !== 0
    ) {
      const dronePosition: [number, number] = [
        drone.global_position.lon,
        drone.global_position.lat,
      ];
      const distance = calculateDistance(markerPosition, dronePosition);

      if (nearestDrone === null || distance < nearestDrone.distance) {
        nearestDrone = {
          droneName,
          position: dronePosition,
          distance: distance,
        };
      }
    }
  });

  return nearestDrone;
};

const updateMarkerDistances = () => {
  const state = store.getState();
  const markers = state.mapMarkers.markers;
  const swarmData = state.swarmData;

  if (!markers || markers.length === 0) {
    return;
  }

  const markerDistances: Record<string, MarkerDistanceData> = {};

  markers.forEach((marker) => {
    const nearestDrone = findNearestDrone(
      marker.position,
      swarmData as SwarmData,
    );

    if (nearestDrone && nearestDrone.distance <= 10000) {
      markerDistances[marker.id] = {
        nearestDroneName: nearestDrone.droneName,
        nearestDronePosition: nearestDrone.position,
        distance: nearestDrone.distance,
      };
    }
  });

  store.dispatch(updateMarkerDistancesAction(markerDistances));
};

export const startMarkerDistanceService = () => {
  if (updateInterval) {
    return;
  }

  updateInterval = setInterval(() => {
    updateMarkerDistances();
  }, UPDATE_INTERVAL_MS);
};

export const stopMarkerDistanceService = () => {
  if (updateInterval) {
    clearInterval(updateInterval);
    updateInterval = null;
  }
};
