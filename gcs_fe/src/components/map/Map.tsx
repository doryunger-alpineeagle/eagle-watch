import React, { useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { NestedStoreObject } from "../../store/appDataSlice";
import type { SwarmDataType } from "../../types";
import { useDispatch } from "react-redux";
import { useMap } from "../../contexts/MapContext";
import { DeckGLLayerManager, DeckGLAnimationEngine } from "./map-utils/deckgl";
import { ContextMenu } from "../context-menu";
import UnifiedTextOverlay from "./UnifiedTextOverlay";
import { useContextMenu } from "./map-utils/contextMenuUtils";
import {
  useMapSelectors,
  useAnimationState,
  useScanningMarker,
  usePIPManagement,
  useMarkerLayers,
  useMapEventHandlers,
  useMapInitialization,
  useMapCleanup,
  useOverlayState,
  useMapEffects,
} from "./map-utils/hooks";
import PIP from "../video-player/PIP";
import { ScannerDisplay } from "../scanner-display";
import DebugTool from "../debug-tool/DebugTool";
import DetectionClusterOverlay from "./DetectionClusterOverlay";
import TutorialMapAnchors from "../../tutorial/TutorialMapAnchors";

export const zoomToObject = (
  mapObject: maplibregl.Map | null,
  coordinates: [number, number],
  zoom: number = 12,
) => {
  if (!mapObject) return;

  mapObject.flyTo({
    center: coordinates,
    zoom: zoom,
    essential: true,
  });
};

declare global {
  interface Window {
    map: maplibregl.Map;
    swarmData: SwarmDataType;
    appState: Record<
      string,
      string | number | boolean | NestedStoreObject | null
    >;
  }
}

const Map: React.FC = () => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapInitialized = useRef(false);
  const { map, setMap } = useMap();
  const storeDispatch = useDispatch();

  const {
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
  } = useMapSelectors();

  const {
    animatedPositions,
    effectiveYaws,
    animatedDetectionPositions,
    detectionIconMapTransforms,
    detectionExtrapolationOpacity,
    animatedVisnavPositions,
    effectiveVisnavYaws,
    handlePositionUpdate,
    handleYawUpdate,
    handleVisnavPositionUpdate,
    handleVisnavYawUpdate,
    handleDetectionPositionUpdate,
    handleDetectionIconMapTransform,
  } = useAnimationState();

  useScanningMarker(scanningMarker, mapMarkers, swarmDetections);

  const {
    contextMenuVisible,
    contextMenuPosition,
    markerContextMenuVisible,
    markerContextMenuPosition,
    setContextMenuVisible,
    setContextMenuPosition,
    setMarkerContextMenuVisible,
    setMarkerContextMenuPosition,
    handleContextMenu,
    handleContextMenuClose,
    handleMarkerContextMenu,
    handleMarkerContextMenuClose,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    getContextMenuItems,
    getUnifiedContextMenuItems,
  } = useContextMenu(
    mapRef,
    mapMarkers,
    scanningMarker,
    featureFlags,
    storeDispatch,
  );

  const hasVideoFeeding =
    eagleModules &&
    eagleModules
      .split(",")
      .map((m) => m.trim())
      .includes("video_feeding");

  const hasActiveVideoStreams = Boolean(
    hasVideoFeeding &&
      videoTopics &&
      videoTopics.length > 0 &&
      !videoTopicsError,
  );

  const { pipTransitioning, handleOpenFullscreen } = usePIPManagement(
    Boolean(splitScreenEnabled),
    isPIPOpen as boolean | string | null,
    hasActiveVideoStreams,
  );

  const safeOverlayState = useOverlayState(overlayState);

  useMarkerLayers(mapRef, mapMarkers);

  useMapEffects(
    mapRef,
    mapMarkers,
    scanningMarker,
    swarmDetections,
    isMapLoaded as boolean | string | null,
    orbitLayer as NestedStoreObject | null,
    geofenceLayer as NestedStoreObject | null,
    editOrbit as NestedStoreObject | null,
    editGeofence as NestedStoreObject | null,
    missionDetails as NestedStoreObject | null,
    agentsData,
    isSwarmMode as boolean | string | null,
  );

  useMapEventHandlers(
    mapRef,
    map,
    currentMenuItem as string | null,
    missionDetails as NestedStoreObject | null,
    storeDispatch,
  );

  useMapInitialization(
    mapContainerRef,
    mapRef,
    mapInitialized,
    setMap,
    handleMarkerContextMenu,
  );

  useMapCleanup(
    setContextMenuVisible,
    setContextMenuPosition,
    setMarkerContextMenuVisible,
    setMarkerContextMenuPosition,
  );

  const mapEvents = featureFlags.useMapMarkers
    ? {
        onContextMenu: handleContextMenu,
        onTouchStart: handleTouchStart,
        onTouchMove: handleTouchMove,
        onTouchEnd: handleTouchEnd,
        onTouchCancel: handleTouchEnd,
      }
    : {};

  return (
    <div
      ref={mapContainerRef}
      className="map-container"
      data-tutorial="map"
      style={{ width: "100%", height: "100vh" }}
      {...mapEvents}
    >
      <DeckGLAnimationEngine
        onPositionUpdate={handlePositionUpdate}
        onYawUpdate={handleYawUpdate}
        onDetectionPositionUpdate={handleDetectionPositionUpdate}
        onDetectionIconMapTransform={handleDetectionIconMapTransform}
        onVisnavPositionUpdate={handleVisnavPositionUpdate}
        onVisnavYawUpdate={handleVisnavYawUpdate}
      />

      <DeckGLLayerManager
        map={mapRef.current}
        animatedPositions={animatedPositions}
        effectiveYaws={effectiveYaws}
        animatedDetectionPositions={animatedDetectionPositions}
        detectionIconMapTransforms={detectionIconMapTransforms}
        detectionExtrapolationOpacity={detectionExtrapolationOpacity}
        animatedVisnavPositions={animatedVisnavPositions}
        effectiveVisnavYaws={effectiveVisnavYaws}
      />
      {featureFlags.useMapMarkers && (
        <>
          <UnifiedTextOverlay
            type="resize"
            isVisible={safeOverlayState.resize.isVisible}
            position={safeOverlayState.resize.position}
            text={safeOverlayState.resize.text}
            color={safeOverlayState.resize.color}
            isDisabled={safeOverlayState.disabledStates.resize}
          />

          <UnifiedTextOverlay
            type="altitude"
            isVisible={safeOverlayState.altitude.isVisible}
            position={safeOverlayState.altitude.position}
            text={safeOverlayState.altitude.text}
            color={safeOverlayState.altitude.color}
            isDisabled={safeOverlayState.disabledStates.altitude}
          />

          <UnifiedTextOverlay
            type="hover"
            isVisible={safeOverlayState.hover.isVisible}
            position={safeOverlayState.hover.position}
            text={safeOverlayState.hover.text}
            isDisabled={safeOverlayState.disabledStates.hover}
            isAtEditSession={isAtEditSession}
          />

          <ContextMenu
            isVisible={contextMenuVisible}
            position={contextMenuPosition}
            items={getContextMenuItems()}
            onClose={handleContextMenuClose}
          />

          <ContextMenu
            isVisible={markerContextMenuVisible}
            position={markerContextMenuPosition}
            items={
              markerContextMenuPosition?.markerId
                ? getUnifiedContextMenuItems(markerContextMenuPosition.markerId)
                : []
            }
            onClose={handleMarkerContextMenuClose}
            wrapperClassName="marker-context-menu-wrapper"
          />
        </>
      )}
      {hasActiveVideoStreams &&
        isPIPOpen &&
        (!splitScreenEnabled || pipTransitioning) && (
          <PIP onFullscreenClick={handleOpenFullscreen} />
        )}
      {featureFlags.useDetectionClusterPopup && <DetectionClusterOverlay />}
      {isScannerDisplayOpen && <ScannerDisplay width={650} height={400} />}
      {isDebugToolOpen && <DebugTool />}
      <TutorialMapAnchors />
    </div>
  );
};

export default Map;
