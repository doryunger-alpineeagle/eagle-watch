import { useEffect } from "react";
import maplibregl from "maplibre-gl";
import store from "../../../../store";
import { AppDispatch } from "../../../../store";
import {
  setMapState,
  setAppState,
  NestedStoreObject,
} from "../../../../store/appDataSlice";
import {
  handleDefineEditOrbit,
  handleEditGeofence,
  handleDefineOrbit,
  handleGeofence,
} from "../missionLayersUtils";

const mapEventHandlers: Record<
  string,
  { event: string; handler: (e: maplibregl.MapMouseEvent) => void }
> = {
  defineOrbit: {
    event: "click",
    handler: handleDefineOrbit,
  },
  geofence: {
    event: "click",
    handler: handleGeofence,
  },
  editDefineOrbit: {
    event: "click",
    handler: handleDefineEditOrbit,
  },
  editGeofence: {
    event: "click",
    handler: handleEditGeofence,
  },
};

const disableClickEvents = (map: maplibregl.Map) => {
  Object.values(mapEventHandlers).forEach(({ event, handler }) => {
    map.off(event, handler);
  });
};

const enableMapEventHandlers = (
  map: maplibregl.Map,
  eventName: string,
  currentMenuItem: string | null,
  missionDetails: NestedStoreObject,
) => {
  const missionStatus = (missionDetails as NestedStoreObject).missionStatus;
  if (missionStatus === "active" || !currentMenuItem) {
    disableClickEvents(map);
    return;
  }

  disableClickEvents(map);

  const eventHandler = mapEventHandlers[eventName];
  if (!eventHandler || eventName !== currentMenuItem) return;

  const { event, handler } = eventHandler;
  map.on(event, handler);
};

export const useMapEventHandlers = (
  mapRef: React.RefObject<maplibregl.Map | null>,
  map: maplibregl.Map | null,
  currentMenuItem: string | null,
  missionDetails: NestedStoreObject | null,
  storeDispatch: AppDispatch,
) => {
  useEffect(() => {
    if (!mapRef.current) {
      storeDispatch(setMapState({ loaded: false }));
    } else if (map && !store.getState().appData.mapState.loaded) {
      store.dispatch(setMapState({ loaded: true }));
    } else if (!map) {
      store.dispatch(setMapState({ loaded: false }));
    }

    if (!mapRef.current) return;

    disableClickEvents(mapRef.current as maplibregl.Map);

    if (!currentMenuItem) {
      return;
    }

    const { missionDetails: currentMissionDetails } =
      store.getState().appData.appState;

    if (
      (currentMissionDetails as NestedStoreObject).missionStatus ===
        "inactive" ||
      (currentMissionDetails as NestedStoreObject).missionStatus === "edit" ||
      !(currentMissionDetails as NestedStoreObject).missionStatus
    ) {
      if (!(currentMissionDetails as NestedStoreObject).missionStatus) {
        store.dispatch(
          setAppState({
            missionDetails: {
              ...(currentMissionDetails as NestedStoreObject),
              missionStatus: "inactive",
            },
          }),
        );
      }

      enableMapEventHandlers(
        mapRef.current as maplibregl.Map,
        currentMenuItem as string,
        currentMenuItem,
        currentMissionDetails as NestedStoreObject,
      );
    }
  }, [mapRef.current, storeDispatch, map, currentMenuItem, missionDetails]);
};
