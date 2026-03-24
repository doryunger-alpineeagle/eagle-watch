import { useEffect } from "react";
import maplibregl from "maplibre-gl";
import { NestedStoreObject } from "../../../../store/appDataSlice";
import { MissionLayerData } from "../utils";
import {
  handleMissionLayerUpdates,
  handleAgentPositionUpdates,
} from "../utils";
import { updateAllMarkerPulseStates } from "../mapMarkers";
import { hotkeyManager } from "../hotkeyManager";
import { intersectionDetectionService } from "../../../../services/intersectionDetectionService";
import { MapMarker } from "../../../../store/mapMarkersSlice";
import { SwarmDataResponseType } from "../../../../types/types";

interface SwarmDetections {
  [key: string]: {
    longitude: number;
    latitude: number;
    altitude: number;
  };
}

export const useMapEffects = (
  mapRef: React.RefObject<maplibregl.Map | null>,
  mapMarkers: MapMarker[] | undefined,
  scanningMarker: string | null,
  swarmDetections: SwarmDetections | undefined,
  isMapLoaded: boolean | string | null,
  orbitLayer: NestedStoreObject | null,
  geofenceLayer: NestedStoreObject | null,
  editOrbit: NestedStoreObject | null,
  editGeofence: NestedStoreObject | null,
  missionDetails: NestedStoreObject | null,
  agentsData: SwarmDataResponseType | Record<string, unknown>,
  isSwarmMode: boolean | string | null,
) => {
  const isMapLoadedBool = Boolean(isMapLoaded);
  const isSwarmModeBool = Boolean(isSwarmMode);
  useEffect(() => {
    if (mapRef.current && mapMarkers) {
      updateAllMarkerPulseStates(mapRef.current);
    }
  }, [scanningMarker, mapMarkers, mapRef]);

  useEffect(() => {
    if (mapMarkers && mapMarkers.length > 0) {
      hotkeyManager.setDefaultLatestEditedMarker();
    }
  }, [mapMarkers]);

  useEffect(() => {
    intersectionDetectionService.start();
    return () => {
      intersectionDetectionService.stop();
    };
  }, []);

  useEffect(() => {
    if (mapMarkers && swarmDetections) {
      intersectionDetectionService.updateIntersectionsImmediately();
    }
  }, [mapMarkers, swarmDetections]);

  useEffect(() => {
    if (!isMapLoadedBool || !mapRef.current) return;
    const missionStatus = missionDetails
      ? (missionDetails as NestedStoreObject).missionStatus
      : null;

    const missionData = {
      orbitLayer: orbitLayer as MissionLayerData["orbitLayer"],
      geofenceLayer: geofenceLayer as MissionLayerData["geofenceLayer"],
      editOrbit: editOrbit as MissionLayerData["editOrbit"],
      editGeofence: editGeofence as MissionLayerData["editGeofence"],
    };

    handleMissionLayerUpdates(
      mapRef.current,
      missionData,
      missionStatus as string,
      isMapLoadedBool,
    );
  }, [
    orbitLayer,
    geofenceLayer,
    editGeofence,
    editOrbit,
    isMapLoadedBool,
    missionDetails,
    agentsData,
    isSwarmModeBool,
    mapRef,
  ]);

  useEffect(() => {
    handleAgentPositionUpdates(mapRef.current, agentsData, isMapLoadedBool);
  }, [agentsData, isMapLoadedBool, mapRef]);
};
