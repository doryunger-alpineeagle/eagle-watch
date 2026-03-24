import { useSelector } from "react-redux";
import { RootState } from "../../../../store";
import {
  selectMapMarkers,
  selectScanningMarker,
} from "../../../../store/mapMarkersSlice";
import { NestedStoreObject } from "../../../../store/appDataSlice";

export const useMapSelectors = () => {
  const isSwarmMode = useSelector(
    (state: RootState) => state.appData.appState.isSwarmMode,
  );
  const currentMenuItem = useSelector(
    (state: RootState) => state.appData.appState.currentMenuItem,
  );
  const isMapLoaded = useSelector(
    (state: RootState) => state.appData.mapState.loaded,
  );
  const featureFlags = useSelector((state: RootState) => state.featureFlags);
  const mapMarkers = useSelector(selectMapMarkers);
  const scanningMarker = useSelector(selectScanningMarker);
  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );
  const isScannerDisplayOpen = useSelector(
    (state: RootState) => state.appData.appState.isScannerDisplayOpen,
  );
  const isDebugToolOpen = useSelector(
    (state: RootState) => state.appData.appState.isDebugToolOpen,
  );
  const isPIPOpen = useSelector(
    (state: RootState) => state.appData.appState.isPIPOpen,
  );
  const orbitLayer = useSelector((state: RootState) => {
    if (isSwarmMode) {
      return state.appData.appState.orbit;
    } else {
      return null;
    }
  }) as NestedStoreObject;
  const geofenceLayer = useSelector((state: RootState) => {
    if (isSwarmMode) {
      return state.appData.appState.geofence;
    } else {
      return null;
    }
  }) as NestedStoreObject;
  const editGeofence = useSelector(
    (state: RootState) => state.appData.appState.editGeofence,
  ) as NestedStoreObject;
  const editOrbit = useSelector(
    (state: RootState) => state.appData.appState.editOrbit,
  ) as NestedStoreObject;
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );
  const missionDetails = useSelector(
    (state: RootState) => state.appData.appState.missionDetails,
  );
  const splitScreenEnabled = useSelector(
    (state: RootState) => state.appData.appState.splitScreenEnabled,
  ) as boolean | string | null;
  const videoTopics = useSelector(
    (state: RootState) => state.videoTopics.topics,
  );
  const videoTopicsError = useSelector(
    (state: RootState) => state.videoTopics.error,
  );
  const eagleModules = useSelector(
    (state: RootState) => state.appData.appState.eagleModules as string,
  );
  const overlayState = useSelector(
    (state: RootState) => state.mapMarkers.overlayState,
  );
  const isAtEditSession = useSelector(
    (state: RootState) => state.mapMarkers.isAtEditSession,
  );

  return {
    isSwarmMode,
    currentMenuItem,
    isMapLoaded,
    featureFlags,
    mapMarkers,
    scanningMarker,
    swarmDetections,
    isScannerDisplayOpen,
    isDebugToolOpen,
    isPIPOpen,
    orbitLayer,
    geofenceLayer,
    editGeofence,
    editOrbit,
    agentsData,
    missionDetails,
    splitScreenEnabled,
    videoTopics,
    videoTopicsError,
    eagleModules,
    overlayState,
    isAtEditSession,
  };
};
