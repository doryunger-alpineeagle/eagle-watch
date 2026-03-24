import { setAppState, NestedStoreObject } from "../../../store/appDataSlice";
import { store } from "../../../store";
import * as turf from "@turf/turf";
import {
  updateOrbitDetailsStore,
  updateGeofenceDetailsStore,
} from "../../../services/controller/helpers";
import {
  createOrbitLayer,
  createEditOrbitLayer,
  createGeofenceLayer,
  createEditGeofenceLayer,
} from "./layers/missionLayers";
import { removeEditLayers } from "./layers/missionLayers";
import { reorderAllMarkerLayers } from "./mapMarkers";

export { removeEditLayers };

export const handleDefineEditOrbit = (e: maplibregl.MapMouseEvent) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lngLat } = e;
  const lon = parseFloat(lngLat.lng.toFixed(4));
  const lat = parseFloat(lngLat.lat.toFixed(4));
  const radius = missionDetails.editOrbitRadius
    ? parseFloat(missionDetails.editOrbitRadius as string)
    : 500;
  const alt = missionDetails.editMinOrbitAltitude
    ? parseFloat(missionDetails.editMinOrbitAltitude as string)
    : 150;
  const missionStatus = missionDetails.missionStatus as string;
  updateOrbitDetailsStore(missionStatus, { lon, lat, radius, alt });
};

export const handleDefineOrbit = (e: maplibregl.MapMouseEvent) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lngLat } = e;
  const lon = parseFloat(lngLat.lng.toFixed(4));
  const lat = parseFloat(lngLat.lat.toFixed(4));
  const radius = missionDetails.orbitRadius
    ? parseFloat(missionDetails.orbitRadius as string)
    : 500;
  const alt = missionDetails.minOrbitAltitude
    ? parseFloat(missionDetails.minOrbitAltitude as string)
    : 150;
  const missionStatus = missionDetails.missionStatus as string;
  updateOrbitDetailsStore(missionStatus, { lon, lat, radius, alt });
};

export const handleEditGeofence = (e: maplibregl.MapMouseEvent) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lngLat } = e;
  const lon = parseFloat(lngLat.lng.toFixed(4));
  const lat = parseFloat(lngLat.lat.toFixed(4));
  const radius = missionDetails.editGeofenceRadius
    ? parseFloat(missionDetails.editGeofenceRadius as string)
    : 2500;
  const alt = missionDetails.editminGeofenceAltitude
    ? parseFloat(missionDetails.minGeofenceAltitude as string)
    : 400;
  const missionStatus = missionDetails.missionStatus as string;
  updateGeofenceDetailsStore(missionStatus, { lon, lat, radius, alt });
};

export const handleGeofence = (e: maplibregl.MapMouseEvent) => {
  const missionDetails = store.getState().appData.appState
    .missionDetails as NestedStoreObject;
  const { lngLat } = e;
  const lon = parseFloat(lngLat.lng.toFixed(4));
  const lat = parseFloat(lngLat.lat.toFixed(4));
  const radius = missionDetails.geofenceRadius
    ? parseFloat(missionDetails.geofenceRadius as string)
    : 2500;
  const alt = missionDetails.minGeofenceAltitude
    ? parseFloat(missionDetails.minGeofenceAltitude as string)
    : 400;
  const missionStatus = missionDetails.missionStatus as string;
  updateGeofenceDetailsStore(missionStatus, { lon, lat, radius, alt });
};

export const validateOrbitPosition = (
  orbitPosition: { lon: number; lat: number; radius: number },
  geofencePosition: { lon: number; lat: number; radius: number },
  editOrbit?: boolean,
): boolean => {
  if (
    !orbitPosition.lon ||
    !orbitPosition.lat ||
    !orbitPosition.radius ||
    !geofencePosition.lon ||
    !geofencePosition.lat ||
    !geofencePosition.radius
  )
    return false;
  let hasErrors = false;
  const currentErrors = store.getState().appData.appState
    .errors as NestedStoreObject;
  const orbitCircle = turf.circle(
    [orbitPosition.lon, orbitPosition.lat],
    orbitPosition.radius,
    { units: "meters" },
  );
  const geofenceCircle = turf.circle(
    [geofencePosition.lon, geofencePosition.lat],
    geofencePosition.radius,
    { units: "meters" },
  );

  const isOrbitWithinGeofence = turf.booleanContains(
    geofenceCircle,
    orbitCircle,
  );
  if (!isOrbitWithinGeofence) hasErrors = true;
  const orbitKey = editOrbit ? "editOrbit" : "defineOrbit";
  const updatedErrors = {
    ...currentErrors,
    [orbitKey]: hasErrors,
  };
  store.dispatch(setAppState({ errors: updatedErrors }));
  return hasErrors;
};

export const validateGeofencePosition = (
  geofencePosition: { lon: number; lat: number; radius: number },
  currentPosition: { longitude: number; latitude: number },
  editGeofence?: boolean,
): boolean => {
  if (
    !currentPosition.longitude ||
    !currentPosition.latitude ||
    !geofencePosition.lat ||
    !geofencePosition.lon ||
    !geofencePosition.radius
  )
    return false;
  let hasErrors = false;
  const currentErrors = store.getState().appData.appState
    .errors as NestedStoreObject;
  const currentPoint = turf.point([
    currentPosition.longitude,
    currentPosition.latitude,
  ]);

  const geofenceCircle = turf.circle(
    [geofencePosition.lon, geofencePosition.lat],
    geofencePosition.radius,
    { units: "meters" },
  );

  const isWithinGeofence = turf.booleanPointInPolygon(
    currentPoint,
    geofenceCircle,
  );
  if (!isWithinGeofence) hasErrors = true;
  const geofenceKey = editGeofence ? "editGeofence" : "geofence";
  const updatedErrors = {
    ...currentErrors,
    [geofenceKey]: hasErrors,
  };
  store.dispatch(setAppState({ errors: updatedErrors }));
  return hasErrors;
};

export const updateEditOrbitLayer = (mapObject: maplibregl.Map) => {
  if (!mapObject) return;
  const appState = store.getState().appData.appState;
  const editOrbitDetails = appState.editOrbit as {
    lat: number;
    lon: number;
    radius: number;
  };
  if (
    !editOrbitDetails.lat ||
    !editOrbitDetails.lon ||
    !editOrbitDetails.radius
  )
    return;
  let geofenceDetails = null;
  if (store.getState().appData.appState.editGeofence)
    geofenceDetails = appState.editGeofence as {
      lat: number;
      lon: number;
      radius: number;
    };
  else
    geofenceDetails = appState.geofence as {
      lat: number;
      lon: number;
      radius: number;
    };
  let hasErrors = false;
  if (
    geofenceDetails &&
    geofenceDetails.lat &&
    geofenceDetails.lon &&
    geofenceDetails.radius
  ) {
    hasErrors = validateOrbitPosition(
      editOrbitDetails as { lat: number; lon: number; radius: number },
      geofenceDetails as { lat: number; lon: number; radius: number },
      true,
    );
    createEditOrbitLayer(editOrbitDetails, mapObject, hasErrors);
  } else createEditOrbitLayer(editOrbitDetails, mapObject, hasErrors);
};

export const updateOrbitLayer = (
  mapObject: maplibregl.Map,
  orbitDetails: { lat: number; lon: number; radius: number; alt: number },
  geofenceDetails: { lat: number; lon: number; radius: number } | null,
  isMapLoaded: boolean,
) => {
  if (!mapObject) {
    return;
  }
  if (!orbitDetails.lat || !orbitDetails.lon || !orbitDetails.radius) {
    return;
  }
  let hasErrors = false;
  if (
    geofenceDetails &&
    geofenceDetails.lat &&
    geofenceDetails.lon &&
    geofenceDetails.radius
  ) {
    hasErrors = validateOrbitPosition(orbitDetails, geofenceDetails);
    createOrbitLayer(orbitDetails, mapObject, hasErrors, isMapLoaded);
  } else {
    createOrbitLayer(orbitDetails, mapObject, hasErrors, isMapLoaded);
  }
  reorderAllMarkerLayers(mapObject);
};

export const updateGeofenceLayer = (mapObject: maplibregl.Map) => {
  if (!mapObject) return;
  const appState = store.getState().appData.appState;
  let hasErrors = false;
  const geofenceDetails = appState.geofence as {
    lat: number;
    lon: number;
    radius: number;
  };
  if (
    !geofenceDetails ||
    !geofenceDetails.lat ||
    !geofenceDetails.lon ||
    !geofenceDetails.radius
  )
    return;
  const orbitDetails = appState.orbit as {
    lat: number;
    lon: number;
    radius: number;
  };

  const currentPosition = appState.currentPosition as {
    latitude: number;
    longitude: number;
  };

  if (
    currentPosition &&
    currentPosition.latitude &&
    currentPosition.longitude
  ) {
    hasErrors = validateGeofencePosition(
      geofenceDetails as { lat: number; lon: number; radius: number },
      currentPosition,
    );
  }
  createGeofenceLayer(geofenceDetails, mapObject, hasErrors);
  if (orbitDetails) {
    const hasOrbitErrors = validateOrbitPosition(
      orbitDetails as { lat: number; lon: number; radius: number },
      geofenceDetails as { lat: number; lon: number; radius: number },
    );
    createOrbitLayer(
      orbitDetails,
      mapObject,
      hasOrbitErrors,
      store.getState().appData.mapState.loaded === true,
    );
  }
};
export const updateEditGeofenceLayer = (mapObject: maplibregl.Map) => {
  if (!mapObject) return;
  const appState = store.getState().appData.appState;
  const editGeofenceDetails = appState.editGeofence as {
    lat: number;
    lon: number;
    radius: number;
  };
  if (
    !editGeofenceDetails.lat ||
    !editGeofenceDetails.lon ||
    !editGeofenceDetails.radius
  )
    return;
  let orbitDetails = null;
  if (appState.editOrbit)
    orbitDetails = appState.editOrbit as {
      lat: number;
      lon: number;
      radius: number;
    };
  else
    orbitDetails = appState.orbit as {
      lat: number;
      lon: number;
      radius: number;
    };
  let hasErrors = false;
  if (
    orbitDetails &&
    orbitDetails.lat &&
    orbitDetails.lon &&
    orbitDetails.radius
  ) {
    hasErrors = validateOrbitPosition(
      orbitDetails as { lat: number; lon: number; radius: number },
      editGeofenceDetails as { lat: number; lon: number; radius: number },
      true,
    );
    createEditGeofenceLayer(editGeofenceDetails, mapObject, hasErrors);
  } else createEditGeofenceLayer(editGeofenceDetails, mapObject, hasErrors);
};
