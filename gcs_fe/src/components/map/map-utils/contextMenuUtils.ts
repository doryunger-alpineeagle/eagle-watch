import { useRef, useState, useCallback } from "react";
import maplibregl from "maplibre-gl";
import { Dispatch } from "@reduxjs/toolkit";
import { updateMarkerScanning } from "../../../store/mapMarkersSlice";
import { mapMarkersMessages } from "../../../services/commands/mapMarkers";
import { addLookoutMarker, removeAllMarkers } from "./mapMarkers";
import { ContextMenuItem } from "../../context-menu";
import { MapMarker } from "../../../store/mapMarkersSlice";

export interface ContextMenuPosition {
  x: number;
  y: number;
  lngLat?: maplibregl.LngLat;
}

export interface MarkerContextMenuPosition {
  x: number;
  y: number;
  markerId?: string;
}

export interface UseContextMenuReturn {
  contextMenuVisible: boolean;
  contextMenuPosition: ContextMenuPosition | null;
  markerContextMenuVisible: boolean;
  markerContextMenuPosition: MarkerContextMenuPosition | null;
  setContextMenuVisible: (visible: boolean) => void;
  setContextMenuPosition: (position: ContextMenuPosition | null) => void;
  setMarkerContextMenuVisible: (visible: boolean) => void;
  setMarkerContextMenuPosition: (
    position: MarkerContextMenuPosition | null,
  ) => void;
  handleContextMenu: (event: React.MouseEvent) => void;
  handleContextMenuClose: () => void;
  handleMarkerContextMenu: (event: MouseEvent, markerId: string) => void;
  handleMarkerContextMenuClose: () => void;
  handleTouchStart: (event: React.TouchEvent) => void;
  handleTouchMove: (event: React.TouchEvent) => void;
  handleTouchEnd: () => void;
  getContextMenuItems: () => ContextMenuItem[];
  getUnifiedContextMenuItems: (entityId: string) => ContextMenuItem[];
}

const LONG_PRESS_DURATION = 800;
const TOUCH_MOVE_THRESHOLD = 20;
const CONTEXT_MENU_TIMEOUT = 5000;
const DEFAULT_CONTEXT_MENU_DELAY = 250;

export const useContextMenu = (
  mapRef: React.RefObject<maplibregl.Map | null>,
  mapMarkers: MapMarker[] | undefined,
  scanningMarker: string | null,
  featureFlags: { useTargetBubble: boolean; allowCommands: boolean },
  storeDispatch: Dispatch,
): UseContextMenuReturn => {
  const [contextMenuVisible, setContextMenuVisible] = useState(false);
  const [contextMenuPosition, setContextMenuPosition] =
    useState<ContextMenuPosition | null>(null);
  const [markerContextMenuVisible, setMarkerContextMenuVisible] =
    useState(false);
  const [markerContextMenuPosition, setMarkerContextMenuPosition] =
    useState<MarkerContextMenuPosition | null>(null);

  const contextMenuTimerRef = useRef<NodeJS.Timeout | null>(null);
  const defaultContextMenuTimer = useRef<NodeJS.Timeout | null>(null);
  const detectionContextMenuTriggered = useRef<boolean>(false);
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosition = useRef<{ x: number; y: number } | null>(null);

  const startContextMenuTimer = useCallback(() => {
    if (contextMenuTimerRef.current) {
      clearTimeout(contextMenuTimerRef.current);
    }

    contextMenuTimerRef.current = setTimeout(() => {
      setContextMenuVisible(false);
      setContextMenuPosition(null);
      setMarkerContextMenuVisible(false);
      setMarkerContextMenuPosition(null);
    }, CONTEXT_MENU_TIMEOUT);
  }, []);

  const clearContextMenuTimer = useCallback(() => {
    if (contextMenuTimerRef.current) {
      clearTimeout(contextMenuTimerRef.current);
      contextMenuTimerRef.current = null;
    }
  }, []);

  const handleContextMenu = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();

      if (defaultContextMenuTimer.current) {
        clearTimeout(defaultContextMenuTimer.current);
        defaultContextMenuTimer.current = null;
      }

      detectionContextMenuTriggered.current = false;

      setMarkerContextMenuVisible(false);
      setMarkerContextMenuPosition(null);

      if (mapRef.current) {
        const rect = mapRef.current.getContainer().getBoundingClientRect();
        const point = new maplibregl.Point(
          event.clientX - rect.left,
          event.clientY - rect.top,
        );

        const lookoutFeatures = mapRef.current.queryRenderedFeatures(point, {
          layers: mapMarkers?.map((marker) => marker.layerId) || [],
        });

        if (lookoutFeatures.length > 0) {
          return;
        }

        defaultContextMenuTimer.current = setTimeout(() => {
          if (detectionContextMenuTriggered.current) {
            return;
          }

          const lngLat = mapRef.current?.unproject(point);
          setContextMenuPosition({
            x: event.clientX,
            y: event.clientY,
            lngLat: lngLat,
          });
          setContextMenuVisible(true);
          startContextMenuTimer();
        }, DEFAULT_CONTEXT_MENU_DELAY);
      } else {
        setContextMenuPosition({
          x: event.clientX,
          y: event.clientY,
        });
        setContextMenuVisible(true);
        startContextMenuTimer();
      }
    },
    [mapRef, mapMarkers, startContextMenuTimer],
  );

  const handleContextMenuClose = useCallback(() => {
    setContextMenuVisible(false);
    setContextMenuPosition(null);
    clearContextMenuTimer();
  }, [clearContextMenuTimer]);

  const handleMarkerContextMenu = useCallback(
    (event: MouseEvent, markerId: string) => {
      event.preventDefault();
      event.stopPropagation();

      if (defaultContextMenuTimer.current) {
        clearTimeout(defaultContextMenuTimer.current);
        defaultContextMenuTimer.current = null;
      }

      detectionContextMenuTriggered.current = true;

      setMarkerContextMenuPosition({
        x: event.clientX,
        y: event.clientY,
        markerId: markerId,
      });
      setMarkerContextMenuVisible(true);
      setContextMenuVisible(false);
      setContextMenuPosition(null);
      startContextMenuTimer();
    },
    [startContextMenuTimer],
  );

  const handleMarkerContextMenuClose = useCallback(() => {
    setMarkerContextMenuVisible(false);
    setMarkerContextMenuPosition(null);
    clearContextMenuTimer();
  }, [clearContextMenuTimer]);

  const handleTouchStart = useCallback(
    (event: React.TouchEvent) => {
      const touch = event.touches[0];
      touchStartPosition.current = {
        x: touch.clientX,
        y: touch.clientY,
      };

      if (mapRef.current) {
        const rect = mapRef.current.getContainer().getBoundingClientRect();
        const point = new maplibregl.Point(
          touch.clientX - rect.left,
          touch.clientY - rect.top,
        );

        const features = mapRef.current.queryRenderedFeatures(point, {
          layers: mapMarkers?.map((marker) => marker.layerId) || [],
        });

        const touchTargetFeatures = mapRef.current.queryRenderedFeatures(
          point,
          {
            layers:
              mapMarkers?.map((marker) => `touch-target-${marker.id}`) || [],
          },
        );

        const circleFeatures = mapRef.current.queryRenderedFeatures(point, {
          layers:
            mapMarkers?.flatMap((marker) => [
              `lookout-circle-layer-${marker.id}`,
              `lookout-circle-layer-${marker.id}-outline`,
              `lookout-circle-layer-${marker.id}-black-outline`,
            ]) || [],
        });

        if (
          features.length > 0 ||
          touchTargetFeatures.length > 0 ||
          circleFeatures.length > 0
        ) {
          return;
        }
      }

      longPressTimer.current = setTimeout(() => {
        const syntheticEvent = {
          preventDefault: () => {},
          clientX: touch.clientX,
          clientY: touch.clientY,
        } as React.MouseEvent;

        handleContextMenu(syntheticEvent);
        longPressTimer.current = null;
      }, LONG_PRESS_DURATION);
    },
    [mapRef, mapMarkers, handleContextMenu],
  );

  const handleTouchMove = useCallback((event: React.TouchEvent) => {
    if (longPressTimer.current && touchStartPosition.current) {
      const touch = event.touches[0];
      const deltaX = Math.abs(touch.clientX - touchStartPosition.current.x);
      const deltaY = Math.abs(touch.clientY - touchStartPosition.current.y);

      if (deltaX > TOUCH_MOVE_THRESHOLD || deltaY > TOUCH_MOVE_THRESHOLD) {
        clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
        touchStartPosition.current = null;
      }
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    touchStartPosition.current = null;
  }, []);

  const getContextMenuItems = useCallback((): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];

    const hasMarker = mapMarkers && mapMarkers.length > 0;
    const marker = hasMarker ? mapMarkers[0] : null;
    const isScanning = marker && scanningMarker === marker.id;
    const isOrbiting = marker && marker.orbiting === true;

    const markerSubmenuItems: ContextMenuItem[] = [];

    if (!hasMarker) {
      markerSubmenuItems.push({
        id: "add-lookout-marker",
        label: "Add lookout marker",
        onClick: async () => {
          if (contextMenuPosition?.lngLat && mapRef.current) {
            await addLookoutMarker(
              [contextMenuPosition.lngLat.lng, contextMenuPosition.lngLat.lat],
              mapRef.current,
              mapMarkers || [],
            );
          }
        },
      });
    } else {
      markerSubmenuItems.push({
        id: isScanning ? "stop-scan" : "start-scan",
        label: isScanning ? "Stop Scan" : "Start Scan",
        buttonType: "default",
        onClick: () => {
          if (marker) {
            storeDispatch(
              updateMarkerScanning({
                markerId: marker.id,
                scanning: !isScanning,
              }),
            );
          }
        },
      });

      if (featureFlags.allowCommands) {
        markerSubmenuItems.push({
          id: isOrbiting ? "stop-orbit" : "start-orbit",
          label: isOrbiting ? "Stop Orbit Marker" : "Start Orbit Marker",
          buttonType: "holdToConfirm",
          holdDuration: 2000,
          progressColor: "#10b981",
          progressMode: "fill",
          onClick: () => {
            if (marker) {
              mapMarkersMessages.orbitMarkerArea(marker, !isOrbiting);
            }
          },
        });
      }

      markerSubmenuItems.push({
        id: "remove-marker",
        label: "Remove marker",
        buttonType: "holdToConfirm",
        holdDuration: 2000,
        progressColor: "#ef4444",
        progressMode: "fill",
        onClick: () => {
          removeAllMarkers(mapRef.current);
        },
      });
    }

    items.push({
      id: "markers-category",
      label: "Markers",
      submenu: markerSubmenuItems,
    });

    return items;
  }, [
    mapMarkers,
    scanningMarker,
    contextMenuPosition,
    mapRef,
    storeDispatch,
    featureFlags.allowCommands,
  ]);

  const getUnifiedContextMenuItems = useCallback(
    (entityId: string): ContextMenuItem[] => {
      const isDetection = entityId.startsWith("detection-");

      if (isDetection && !featureFlags.useTargetBubble) {
        return [];
      }

      return [];
    },
    [featureFlags],
  );

  return {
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
  };
};
