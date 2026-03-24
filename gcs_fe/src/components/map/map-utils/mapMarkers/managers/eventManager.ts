import { MapMarker } from "../../../../../store/mapMarkersSlice";
import { store } from "../../../../../store";
import {
  MarkerEventHandlers,
  DocumentEventHandlers,
  ExtendedMapRef,
} from "../types";
import { stateManager } from "./stateManager";
import { cursorManager } from "./cursorManager";
import { overlayManager } from "./overlayManager";
import { resizeInteraction } from "../interactions/resizeInteraction";
import { dragInteraction } from "../interactions/dragInteraction";
import { altitudeInteraction } from "../interactions/altitudeInteraction";
import { deleteInteraction } from "../interactions/deleteInteraction";
import { updateDeleteIconProgress } from "../layers/mapMarkersLayers";
import maplibregl from "maplibre-gl";
import { DEFAULT_MARKER_CONFIG } from "../constants";

interface MouseTrackingTimeout {
  cleanup: () => void;
}

export class EventManager {
  private mapRef: ExtendedMapRef | null = null;
  private hideDeleteLayerTimeouts: Map<string, NodeJS.Timeout> = new Map();
  private dragStartTimeouts: Map<
    string,
    NodeJS.Timeout | MouseTrackingTimeout
  > = new Map();
  private globalClickPreventionHandler: ((e: MouseEvent) => void) | null = null;
  private mouseDownPositions: Map<string, { x: number; y: number }> = new Map();
  private mouseMoveThreshold = 5;
  private deleteHoldStates: Map<
    string,
    {
      startTime: number;
      animationFrame: number | null;
      holdDuration: number;
      documentMouseUpHandler: (() => void) | null;
    }
  > = new Map();

  setMapRef(mapRef: maplibregl.Map) {
    this.mapRef = mapRef as ExtendedMapRef;
    cursorManager.setMapRef(mapRef);
    this.setupGlobalTouchHandlers();
  }

  private setupGlobalTouchHandlers() {
    if (!this.mapRef) return;

    const globalTouchMoveHandler = async () => {
      const markerId = this.mapRef?._longPressMarkerId;
      if (!markerId) return;

      if (stateManager.hasYAxisDragState(markerId)) {
        return;
      }

      const longPressTimer = this.mapRef?._longPressTimer;
      if (longPressTimer && this.mapRef) {
        clearTimeout(longPressTimer);
        this.mapRef._longPressTimer = null;

        dragInteraction.startTouchDrag(markerId);

        this.mapRef._longPressMarkerId = null;
        this.mapRef._initialMarkerPosition = null;
        this.mapRef._touchStartPosition = null;
      }
    };

    this.mapRef.on("touchmove", globalTouchMoveHandler);
    if (this.mapRef) {
      this.mapRef._globalTouchMoveHandler = globalTouchMoveHandler;
    }
  }

  registerMarkerEvents(marker: MapMarker) {
    if (!this.mapRef) return;

    const handlers = this.createMarkerEventHandlers(marker);
    stateManager.setMarkerEventHandlers(marker.id, handlers);

    const doubleClickHandler = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      this.handleMarkerDoubleClick(marker);
    };

    const touchTargetId = `touch-target-${marker.id}`;

    this.mapRef.on("mouseenter", marker.layerId, handlers.mouseenter);
    this.mapRef.on("mouseleave", marker.layerId, handlers.mouseleave);
    this.mapRef.on("mousedown", marker.layerId, handlers.mousedown);
    this.mapRef.on("dblclick", marker.layerId, doubleClickHandler);
    this.mapRef.on("mouseenter", marker.layerId, handlers.hoverMouseenter);
    this.mapRef.on("mouseleave", marker.layerId, handlers.hoverMouseleave);

    this.mapRef.on("mouseenter", touchTargetId, handlers.mouseenter);
    this.mapRef.on("mouseleave", touchTargetId, handlers.mouseleave);
    this.mapRef.on("mousedown", touchTargetId, handlers.mousedown);
    this.mapRef.on("dblclick", touchTargetId, doubleClickHandler);
    this.mapRef.on("mouseenter", touchTargetId, handlers.hoverMouseenter);
    this.mapRef.on("mouseleave", touchTargetId, handlers.hoverMouseleave);

    let longPressTimer: NodeJS.Timeout | null = null;

    const touchStartHandler = (e: maplibregl.MapTouchEvent) => {
      this.disableMapInteractions();

      const touch = e.originalEvent.touches[0];

      if (this.mapRef) {
        this.mapRef._longPressMarkerId = marker.id;
        this.mapRef._initialMarkerPosition = [...marker.position] as [
          number,
          number,
        ];
        this.mapRef._touchStartPosition = {
          x: touch.clientX,
          y: touch.clientY,
        };
      }

      if (stateManager.hasYAxisDragState(marker.id)) {
        const touchPosition = this.getTouchPosition(e);
        if (touchPosition) {
          altitudeInteraction.startAltitudeChange(marker.id, touchPosition);
        }
        return;
      }

      longPressTimer = setTimeout(() => {
        const currentMarkers = store.getState().mapMarkers.markers;
        const currentMarker = currentMarkers.find((m) => m.id === marker.id);
        const initialPos = this.mapRef?._initialMarkerPosition;
        const touchStartPos = this.mapRef?._touchStartPosition;

        if (touchStartPos) {
          const currentTouch = e.originalEvent.touches[0];
          const deltaX = Math.abs(currentTouch.clientX - touchStartPos.x);
          const deltaY = Math.abs(currentTouch.clientY - touchStartPos.y);
          const DRAG_THRESHOLD = 15;

          if (deltaX > DRAG_THRESHOLD || deltaY > DRAG_THRESHOLD) {
            if (this.mapRef) {
              this.mapRef._longPressMarkerId = null;
              this.mapRef._initialMarkerPosition = null;
              this.mapRef._touchStartPosition = null;
            }
            return;
          }
        }

        if (currentMarker && initialPos) {
          const positionChanged =
            Math.abs(currentMarker.position[0] - initialPos[0]) > 0.0001 ||
            Math.abs(currentMarker.position[1] - initialPos[1]) > 0.0001;

          if (positionChanged) {
            if (this.mapRef) {
              this.mapRef._longPressMarkerId = null;
              this.mapRef._initialMarkerPosition = null;
              this.mapRef._touchStartPosition = null;
            }
            return;
          }
        }

        const currentZoom = this.mapRef?.getZoom();
        if (
          currentZoom === undefined ||
          currentZoom < DEFAULT_MARKER_CONFIG.zoomThreshold
        ) {
          return;
        }

        longPressTriggered = true;

        longPressTimer = null;
        if (this.mapRef) {
          this.mapRef._longPressMarkerId = null;
          this.mapRef._initialMarkerPosition = null;
          this.mapRef._touchStartPosition = null;
        }
      }, 800);

      if (this.mapRef) {
        this.mapRef._longPressTimer = longPressTimer;
      }
    };

    let lastTapTime = 0;
    const DOUBLE_TAP_DELAY = 300;
    let longPressTriggered = false;

    const touchEndHandler = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
      if (this.mapRef) {
        this.mapRef._longPressMarkerId = null;
        this.mapRef._initialMarkerPosition = null;
        this.mapRef._longPressTimer = null;
        this.mapRef._touchStartPosition = null;
      }

      if (longPressTriggered) {
        longPressTriggered = false;
        this.restoreMapInteractionsWithDelay();
        return;
      }

      const currentTime = Date.now();
      if (currentTime - lastTapTime < DOUBLE_TAP_DELAY) {
        if (!marker.scanning) {
          if (this.mapRef) {
            this.mapRef.doubleClickZoom.disable();
            setTimeout(() => {
              if (this.mapRef) {
                this.mapRef.doubleClickZoom.enable();
              }
            }, 100);
          }
          this.handleMarkerDoubleClick(marker);
        }
        lastTapTime = 0;
      } else {
        lastTapTime = currentTime;
      }

      this.restoreMapInteractionsWithDelay();
    };

    const touchHandlers = {
      touchstart: touchStartHandler,
      touchmove: null,
      touchend: touchEndHandler,
      touchcancel: touchEndHandler,
    };

    this.mapRef.on("touchstart", marker.layerId, touchStartHandler);
    this.mapRef.on("touchend", marker.layerId, touchEndHandler);
    this.mapRef.on("touchcancel", marker.layerId, touchEndHandler);

    this.mapRef.on("touchstart", touchTargetId, touchStartHandler);
    this.mapRef.on("touchend", touchTargetId, touchEndHandler);
    this.mapRef.on("touchcancel", touchTargetId, touchEndHandler);
    stateManager.setTouchEventHandlers(marker.id, touchHandlers);

    stateManager.setDoubleClickHandler(marker.id, doubleClickHandler);
  }

  private createMarkerEventHandlers(marker: MapMarker): MarkerEventHandlers {
    const handlers = {
      mouseenter: () => this.handleMarkerMouseEnter(marker),
      mouseleave: () => this.handleMarkerMouseLeave(),
      mousedown: async (event: maplibregl.MapMouseEvent) =>
        await this.handleMarkerMouseDown(marker, event),
      hoverMouseenter: () => this.handleMarkerHoverEnter(marker),
      hoverMouseleave: () => this.handleMarkerHoverLeave(marker),
    };
    return handlers;
  }

  private handleMarkerMouseEnter(marker: MapMarker) {
    if (stateManager.hasYAxisDragState(marker.id)) {
      cursorManager.setAltitudeCursor();
    } else {
      cursorManager.setDragCursor();
    }

    if (this.mapRef) {
      this.mapRef.dragPan.disable();
    }
  }

  private handleMarkerMouseLeave() {
    cursorManager.resetCursor();

    if (this.mapRef) {
      this.mapRef.dragPan.enable();
    }
  }

  private async handleMarkerMouseDown(
    marker: MapMarker,
    event: maplibregl.MapMouseEvent,
  ) {
    if (event.originalEvent.button === 2) {
      return;
    }

    const currentZoom = this.mapRef?.getZoom();
    if (
      currentZoom === undefined ||
      currentZoom < DEFAULT_MARKER_CONFIG.zoomThreshold
    ) {
      return;
    }

    const deleteLayerId = `delete-layer-${marker.layerId}`;
    const features = this.mapRef?.queryRenderedFeatures(event.point, {
      layers: [deleteLayerId],
    });

    if (features && features.length > 0) {
      return;
    }

    if (stateManager.hasYAxisDragState(marker.id)) {
      const shadowLayerId = `shadow-layer-${marker.id}`;
      const shadowFeatures = this.mapRef?.queryRenderedFeatures(event.point, {
        layers: [shadowLayerId],
      });

      if (shadowFeatures && shadowFeatures.length > 0) {
        return;
      }

      await altitudeInteraction.exitAltitudeMode(marker.id);
    }

    this.mouseDownPositions.set(marker.id, {
      x: event.originalEvent.clientX,
      y: event.originalEvent.clientY,
    });

    this.setupMouseMoveTracking(marker.id);
  }

  private setupMouseMoveTracking(markerId: string) {
    const handleMouseMove = (event: MouseEvent) => {
      const initialPosition = this.mouseDownPositions.get(markerId);
      if (!initialPosition) return;

      const deltaX = Math.abs(event.clientX - initialPosition.x);
      const deltaY = Math.abs(event.clientY - initialPosition.y);
      const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

      if (distance >= this.mouseMoveThreshold) {
        cursorManager.setDraggingCursor();
        dragInteraction.startDrag(markerId);
        this.cleanupMouseTracking(markerId);
      }
    };

    const handleMouseUp = () => {
      this.cleanupMouseTracking(markerId);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    this.dragStartTimeouts.set(markerId, {
      cleanup: () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      },
    });
  }

  private cleanupMouseTracking(markerId: string) {
    const timeout = this.dragStartTimeouts.get(markerId);
    if (timeout && "cleanup" in timeout) {
      timeout.cleanup();
    }
    this.dragStartTimeouts.delete(markerId);
    this.mouseDownPositions.delete(markerId);
  }

  private getMousePosition(
    event: maplibregl.MapMouseEvent,
  ): [number, number] | null {
    if (!this.mapRef) return null;

    return [event.lngLat.lng, event.lngLat.lat];
  }

  private getTouchPosition(
    event: maplibregl.MapTouchEvent,
  ): [number, number] | null {
    if (!this.mapRef) return null;

    return [event.lngLat.lng, event.lngLat.lat];
  }

  private handleMarkerHoverEnter(marker: MapMarker) {
    if (overlayManager.isOverlayDisabled()) {
      return;
    }

    const currentZoom = this.mapRef?.getZoom();
    if (
      currentZoom === undefined ||
      currentZoom < DEFAULT_MARKER_CONFIG.zoomThreshold
    ) {
      return;
    }

    const currentMarkers = store.getState().mapMarkers.markers;
    const currentMarker = currentMarkers.find((m) => m.id === marker.id);
    if (!currentMarker) {
      return;
    }

    const dragState = stateManager.getDragState(currentMarker.id);
    const isInYAxisMode = stateManager.hasYAxisDragState(currentMarker.id);
    const resizeState = stateManager.getResizeState(currentMarker.id);

    if (isInYAxisMode || dragState?.isDragging || resizeState?.isActive) {
      this.hideDeleteLayer(currentMarker);
    } else {
      this.showDeleteLayer(currentMarker);
    }

    if (isInYAxisMode || dragState?.isDragging || resizeState?.isActive) {
      return;
    }

    const screenPoint = this.mapRef?.project(
      new maplibregl.LngLat(
        currentMarker.position[0],
        currentMarker.position[1],
      ),
    );

    if (screenPoint) {
      const text = overlayManager.generateMarkerInfoText(
        currentMarker.radius || 150,
        currentMarker.altitudeDisplay || currentMarker.altitude || 200,
      );
      const zoomLevel = this.mapRef?.getZoom() || 13;
      overlayManager.showHoverOverlay(
        { x: screenPoint.x, y: screenPoint.y },
        text,
        zoomLevel,
      );
    }

    const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }
    const timeout = setTimeout(() => {
      const currentMarkers = store.getState().mapMarkers.markers;
      const markerStillExists = currentMarkers.some((m) => m.id === marker.id);
      if (markerStillExists) {
        this.hideDeleteLayer(currentMarker);
      }
      this.hideDeleteLayerTimeouts.delete(marker.id);
    }, 2000);
    this.hideDeleteLayerTimeouts.set(marker.id, timeout);
  }

  private handleMarkerHoverLeave(marker: MapMarker) {
    const dragState = stateManager.getDragState(marker.id);
    const isInYAxisMode = stateManager.hasYAxisDragState(marker.id);
    const resizeState = stateManager.getResizeState(marker.id);
    const isDeleteHoldActive = this.deleteHoldStates.has(marker.id);

    if (isInYAxisMode || dragState?.isDragging || resizeState?.isActive) {
      return;
    }

    if (isDeleteHoldActive) {
      return;
    }

    const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    const timeout = setTimeout(() => {
      this.hideDeleteLayer(marker);
      overlayManager.hideHoverOverlay();
      this.hideDeleteLayerTimeouts.delete(marker.id);
    }, 500);

    this.hideDeleteLayerTimeouts.set(marker.id, timeout);
  }

  refreshHoverText(markerId: string) {
    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const overlayState = store.getState().mapMarkers.overlayState;
    if (overlayState?.hover?.isVisible) {
      if (this.mapRef) {
        const screenPoint = this.mapRef.project(
          new maplibregl.LngLat(marker.position[0], marker.position[1]),
        );

        const text = overlayManager.generateMarkerInfoText(
          marker.radius || 150,
          marker.altitudeDisplay || marker.altitude || 200,
        );
        const zoomLevel = this.mapRef?.getZoom() || 13;
        overlayManager.showHoverOverlay(
          { x: screenPoint.x, y: screenPoint.y },
          text,
          zoomLevel,
        );
      }
    }
  }

  private showDeleteLayer(marker: MapMarker) {
    if (!this.mapRef) return;

    const deleteLayerId = `delete-layer-${marker.layerId}`;

    if (this.mapRef.getLayer(deleteLayerId)) {
      this.mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 1);
    }
  }

  hideDeleteLayer(marker: MapMarker) {
    if (!this.mapRef) return;

    const deleteLayerId = `delete-layer-${marker.layerId}`;

    if (this.mapRef.getLayer(deleteLayerId)) {
      this.mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 0);
    }
  }

  registerInnerTransparentEvents(
    marker: MapMarker,
    innerTransparentLayerId: string,
  ) {
    if (!this.mapRef) return;

    const handlers = this.createMarkerEventHandlers(marker);

    const doubleClickHandler = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      this.handleMarkerDoubleClick(marker);
    };

    this.mapRef.on("mouseenter", innerTransparentLayerId, handlers.mouseenter);
    this.mapRef.on("mouseleave", innerTransparentLayerId, handlers.mouseleave);
    this.mapRef.on("mousedown", innerTransparentLayerId, handlers.mousedown);
    this.mapRef.on("dblclick", innerTransparentLayerId, doubleClickHandler);
    this.mapRef.on(
      "mouseenter",
      innerTransparentLayerId,
      handlers.hoverMouseenter,
    );
    this.mapRef.on(
      "mouseleave",
      innerTransparentLayerId,
      handlers.hoverMouseleave,
    );
  }

  registerOuterTransparentEvents(
    marker: MapMarker,
    outerTransparentLayerId: string,
  ) {
    if (!this.mapRef) return;

    const doubleClickHandler = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      this.handleResizeDoubleClick(marker);
    };

    const mouseDownHandler = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      this.handleResizeMouseDown(marker, e);
    };

    const mouseEnterHandler = () => {
      this.handleResizeMouseEnter(marker);
      if (this.mapRef) {
        this.mapRef.dragPan.disable();
      }
    };

    const mouseLeaveHandler = () => {
      this.handleResizeMouseLeave();
      if (this.mapRef) {
        this.mapRef.dragPan.enable();
      }
    };

    this.mapRef.on("dblclick", outerTransparentLayerId, doubleClickHandler);
    this.mapRef.on("mousedown", outerTransparentLayerId, mouseDownHandler);
    this.mapRef.on("mouseenter", outerTransparentLayerId, mouseEnterHandler);
    this.mapRef.on("mouseleave", outerTransparentLayerId, mouseLeaveHandler);

    stateManager.setOuterTransparentEventHandlers(marker.id, {
      doubleClickHandler,
      mouseDownHandler,
      mouseEnterHandler,
      mouseLeaveHandler,
    });
  }

  registerResizeEvents(marker: MapMarker, circleLayerId: string) {
    if (!this.mapRef) return;

    const outlineLayerId = `${circleLayerId}-outline`;
    const blackOutlineLayerId = `${circleLayerId}-black-outline`;

    this.mapRef.on(
      "dblclick",
      outlineLayerId,
      (e: maplibregl.MapMouseEvent) => {
        e.preventDefault();
        this.handleResizeDoubleClick(marker);
      },
    );

    this.mapRef.on(
      "dblclick",
      blackOutlineLayerId,
      (e: maplibregl.MapMouseEvent) => {
        e.preventDefault();
        this.handleResizeDoubleClick(marker);
      },
    );

    this.mapRef.on(
      "mousedown",
      outlineLayerId,
      (e: maplibregl.MapMouseEvent) => {
        e.preventDefault();
        this.handleResizeMouseDown(marker, e);
      },
    );

    this.mapRef.on(
      "mousedown",
      blackOutlineLayerId,
      (e: maplibregl.MapMouseEvent) => {
        e.preventDefault();
        this.handleResizeMouseDown(marker, e);
      },
    );

    this.mapRef.on("mouseenter", outlineLayerId, () => {
      this.handleResizeMouseEnter(marker);
      if (this.mapRef) {
        this.mapRef.dragPan.disable();
      }
    });

    this.mapRef.on("mouseleave", outlineLayerId, () => {
      this.handleResizeMouseLeave();
      if (this.mapRef) {
        this.mapRef.dragPan.enable();
      }
    });
  }

  private handleResizeDoubleClick(marker: MapMarker) {
    const currentZoom = this.mapRef?.getZoom();
    if (
      currentZoom === undefined ||
      currentZoom < DEFAULT_MARKER_CONFIG.radiusEditThreshold
    )
      return;

    overlayManager.disableOverlays();
    resizeInteraction.enterResizeMode(marker.id);
  }

  private handleResizeMouseDown(
    marker: MapMarker,
    event: maplibregl.MapMouseEvent,
  ) {
    const resizeState = stateManager.getResizeState(marker.id);
    if (resizeState?.isActive && event?.lngLat) {
      resizeInteraction.startResize(marker.id, [
        event.lngLat.lng,
        event.lngLat.lat,
      ]);
    }
  }

  private handleResizeMouseEnter(marker: MapMarker) {
    const resizeState = stateManager.getResizeState(marker.id);
    if (resizeState?.isActive) {
      cursorManager.setResizeCursor();
    }
  }

  private handleResizeMouseLeave() {
    cursorManager.resetCursor();
  }

  registerDeleteEvents(marker: MapMarker, deleteLayerId: string) {
    if (!this.mapRef) return;

    const HOLD_DURATION_MS = 1200;

    const startHold = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      e.originalEvent.stopPropagation();

      const startTime = Date.now();
      this.deleteHoldStates.set(marker.id, {
        startTime,
        animationFrame: null,
        holdDuration: HOLD_DURATION_MS,
        documentMouseUpHandler: null,
      });

      this.showDeleteLayer(marker);

      const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
        this.hideDeleteLayerTimeouts.delete(marker.id);
      }

      updateDeleteIconProgress(marker, 0, this.mapRef);

      const documentMouseUpHandler = () => {
        cancelHold();
      };
      document.addEventListener("mouseup", documentMouseUpHandler);

      const holdState = this.deleteHoldStates.get(marker.id);
      if (holdState) {
        holdState.documentMouseUpHandler = documentMouseUpHandler;
      }

      const updateProgress = () => {
        const holdState = this.deleteHoldStates.get(marker.id);
        if (!holdState) return;

        const elapsed = Date.now() - holdState.startTime;
        const progress = Math.min(elapsed / HOLD_DURATION_MS, 1);

        updateDeleteIconProgress(marker, progress, this.mapRef);

        if (progress < 1) {
          holdState.animationFrame = requestAnimationFrame(updateProgress);
        } else {
          this.cancelDeleteHold(marker, true);
          this.handleDeleteClick(marker);
        }
      };

      if (holdState) {
        holdState.animationFrame = requestAnimationFrame(updateProgress);
      }
    };

    const cancelHold = () => {
      this.cancelDeleteHold(marker);
    };

    const handleMouseLeave = () => {
      cancelHold();
      cursorManager.resetCursor();
      if (this.mapRef) {
        this.mapRef.dragPan.enable();
      }
    };

    this.mapRef.on("mousedown", deleteLayerId, startHold);
    this.mapRef.on("mouseup", deleteLayerId, cancelHold);

    this.mapRef.on("mouseenter", deleteLayerId, () => {
      cursorManager.setPointerCursor();
      if (this.mapRef) {
        this.mapRef.dragPan.disable();
      }
      this.showDeleteLayer(marker);
      const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
        this.hideDeleteLayerTimeouts.delete(marker.id);
      }
    });

    this.mapRef.on("mouseleave", deleteLayerId, () => {
      handleMouseLeave();
      const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
      }
      const timeout = setTimeout(() => {
        const currentMarkers = store.getState().mapMarkers.markers;
        const markerStillExists = currentMarkers.some(
          (m) => m.id === marker.id,
        );
        if (markerStillExists) {
          this.hideDeleteLayer(marker);
          overlayManager.hideHoverOverlay();
        }
        this.hideDeleteLayerTimeouts.delete(marker.id);
      }, 1500);
      this.hideDeleteLayerTimeouts.set(marker.id, timeout);
    });
  }

  private cancelDeleteHold(marker: MapMarker, wasCompleted: boolean = false) {
    const holdState = this.deleteHoldStates.get(marker.id);
    if (holdState) {
      if (holdState.animationFrame !== null) {
        cancelAnimationFrame(holdState.animationFrame);
      }
      if (holdState.documentMouseUpHandler) {
        document.removeEventListener(
          "mouseup",
          holdState.documentMouseUpHandler,
        );
      }
      this.deleteHoldStates.delete(marker.id);
      if (this.mapRef) {
        updateDeleteIconProgress(marker, 1, this.mapRef);
      }

      if (!wasCompleted) {
        const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
        if (existingTimeout) {
          clearTimeout(existingTimeout);
        }

        const timeout = setTimeout(() => {
          const currentMarkers = store.getState().mapMarkers.markers;
          const markerStillExists = currentMarkers.some(
            (m) => m.id === marker.id,
          );
          if (markerStillExists) {
            this.hideDeleteLayer(marker);
            overlayManager.hideHoverOverlay();
          }
          this.hideDeleteLayerTimeouts.delete(marker.id);
        }, 1000);

        this.hideDeleteLayerTimeouts.set(marker.id, timeout);
      }
    }
  }

  private async handleMarkerDoubleClick(marker: MapMarker) {
    this.cleanupMouseTracking(marker.id);

    const currentZoom = this.mapRef?.getZoom();
    if (
      currentZoom === undefined ||
      currentZoom < DEFAULT_MARKER_CONFIG.altitudeEditThreshold
    )
      return;

    await altitudeInteraction.enterAltitudeMode(marker.id);
  }

  private async handleDeleteClick(marker: MapMarker) {
    await deleteInteraction.handleDeleteClick(marker);
  }

  registerDocumentEvents(markerId: string, handlers: DocumentEventHandlers) {
    stateManager.setDocumentEventHandlers(markerId, handlers);
    document.addEventListener("mousemove", handlers.mousemove);
    document.addEventListener("mouseup", handlers.mouseup);
  }

  registerYAxisDocumentEvents(
    markerId: string,
    handlers: DocumentEventHandlers,
  ) {
    stateManager.setYAxisDocumentEventHandlers(markerId, handlers);
    document.addEventListener("mousemove", handlers.mousemove);
    document.addEventListener("mouseup", handlers.mouseup);
  }

  unregisterInnerTransparentEvents(
    marker: MapMarker,
    innerTransparentLayerId: string,
  ) {
    if (!this.mapRef) return;

    const handlers = stateManager.getMarkerEventHandlers(marker.id);

    if (handlers) {
      this.mapRef.off(
        "mouseenter",
        innerTransparentLayerId,
        handlers.mouseenter,
      );
      this.mapRef.off(
        "mouseleave",
        innerTransparentLayerId,
        handlers.mouseleave,
      );
      this.mapRef.off("mousedown", innerTransparentLayerId, handlers.mousedown);
      this.mapRef.off(
        "mouseenter",
        innerTransparentLayerId,
        handlers.hoverMouseenter,
      );
      this.mapRef.off(
        "mouseleave",
        innerTransparentLayerId,
        handlers.hoverMouseleave,
      );
    }

    const doubleClickHandler = stateManager.getDoubleClickHandler(marker.id);
    if (doubleClickHandler) {
      this.mapRef.off("dblclick", innerTransparentLayerId, doubleClickHandler);
    }
  }

  unregisterOuterTransparentEvents(
    marker: MapMarker,
    outerTransparentLayerId: string,
  ) {
    if (!this.mapRef) return;

    const handlers = stateManager.getOuterTransparentEventHandlers(marker.id);
    if (handlers) {
      this.mapRef.off(
        "dblclick",
        outerTransparentLayerId,
        handlers.doubleClickHandler,
      );
      this.mapRef.off(
        "mousedown",
        outerTransparentLayerId,
        handlers.mouseDownHandler,
      );
      this.mapRef.off(
        "mouseenter",
        outerTransparentLayerId,
        handlers.mouseEnterHandler,
      );
      this.mapRef.off(
        "mouseleave",
        outerTransparentLayerId,
        handlers.mouseLeaveHandler,
      );
    }

    stateManager.deleteOuterTransparentEventHandlers(marker.id);
  }

  unregisterMarkerEvents(marker: MapMarker) {
    if (!this.mapRef) return;

    const existingTimeout = this.hideDeleteLayerTimeouts.get(marker.id);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
      this.hideDeleteLayerTimeouts.delete(marker.id);
    }

    this.cancelDeleteHold(marker);
    this.cleanupMouseTracking(marker.id);

    const handlers = stateManager.getMarkerEventHandlers(marker.id);
    const touchTargetId = `touch-target-${marker.id}`;

    if (handlers) {
      this.mapRef.off("mouseenter", marker.layerId, handlers.mouseenter);
      this.mapRef.off("mouseleave", marker.layerId, handlers.mouseleave);
      this.mapRef.off("mousedown", marker.layerId, handlers.mousedown);
      this.mapRef.off("mouseenter", marker.layerId, handlers.hoverMouseenter);
      this.mapRef.off("mouseleave", marker.layerId, handlers.hoverMouseleave);

      this.mapRef.off("mouseenter", touchTargetId, handlers.mouseenter);
      this.mapRef.off("mouseleave", touchTargetId, handlers.mouseleave);
      this.mapRef.off("mousedown", touchTargetId, handlers.mousedown);
      this.mapRef.off("mouseenter", touchTargetId, handlers.hoverMouseenter);
      this.mapRef.off("mouseleave", touchTargetId, handlers.hoverMouseleave);
    }

    const doubleClickHandler = stateManager.getDoubleClickHandler(marker.id);
    if (doubleClickHandler) {
      this.mapRef.off("dblclick", marker.layerId, doubleClickHandler);
      this.mapRef.off("dblclick", touchTargetId, doubleClickHandler);
    }

    const contextMenuHandler = stateManager.getContextMenuHandler(marker.id);
    if (contextMenuHandler) {
      this.mapRef.off("contextmenu", marker.layerId, contextMenuHandler);
      this.mapRef.off("contextmenu", touchTargetId, contextMenuHandler);
    }

    const touchHandlers = stateManager.getTouchEventHandlers(marker.id);
    if (touchHandlers) {
      this.mapRef.off("touchstart", marker.layerId, touchHandlers.touchstart);
      this.mapRef.off("touchend", marker.layerId, touchHandlers.touchend);
      this.mapRef.off("touchcancel", marker.layerId, touchHandlers.touchcancel);

      this.mapRef.off("touchstart", touchTargetId, touchHandlers.touchstart);
      this.mapRef.off("touchend", touchTargetId, touchHandlers.touchend);
      this.mapRef.off("touchcancel", touchTargetId, touchHandlers.touchcancel);
    }

    stateManager.deleteMarkerEventHandlers(marker.id);
    stateManager.deleteDoubleClickHandler(marker.id);
    stateManager.deleteContextMenuHandler(marker.id);
    stateManager.deleteTouchEventHandlers(marker.id);
  }

  unregisterDocumentEvents(markerId: string) {
    const handlers = stateManager.getDocumentEventHandlers(markerId);
    if (handlers) {
      document.removeEventListener("mousemove", handlers.mousemove);
      document.removeEventListener("mouseup", handlers.mouseup);
    }
    stateManager.deleteDocumentEventHandlers(markerId);

    const yAxisHandlers = stateManager.getYAxisDocumentEventHandlers(markerId);
    if (yAxisHandlers) {
      document.removeEventListener("mousemove", yAxisHandlers.mousemove);
      document.removeEventListener("mouseup", yAxisHandlers.mouseup);
    }
    stateManager.deleteYAxisDocumentEventHandlers(markerId);
  }

  unregisterAllEvents() {
    if (!this.mapRef) return;

    this.cleanupHideDeleteLayerTimeouts();
    this.cleanupDragStartTimeouts();
    this.disableGlobalClickPrevention();

    const snapshot = stateManager.getStateSnapshot();
    Object.keys(snapshot.resizeStates).forEach((markerId) => {
      this.unregisterDocumentEvents(markerId);
    });

    Object.keys(snapshot.yAxisDragStates).forEach((markerId) => {
      this.unregisterDocumentEvents(markerId);
    });

    const currentMarkers = store.getState().mapMarkers.markers;
    currentMarkers.forEach((marker: MapMarker) => {
      this.unregisterMarkerEvents(marker);
    });

    if (this.mapRef && this.mapRef._globalTouchMoveHandler) {
      this.mapRef.off("touchmove", this.mapRef._globalTouchMoveHandler);
      this.mapRef._globalTouchMoveHandler = null;
    }

    stateManager.cleanupAllStates();
  }

  private disableMapInteractions() {
    if (!this.mapRef) return;
    this.mapRef.dragPan.disable();
    this.mapRef.touchZoomRotate.disable();
    this.mapRef.scrollZoom.disable();
  }

  private enableMapInteractions() {
    if (!this.mapRef) return;
    this.mapRef.dragPan.enable();
    this.mapRef.touchZoomRotate.enable();
    this.mapRef.scrollZoom.enable();
  }

  private restoreMapInteractionsWithDelay(delay: number = 100) {
    setTimeout(() => {
      this.enableMapInteractions();
    }, delay);
  }

  private cleanupHideDeleteLayerTimeouts() {
    this.hideDeleteLayerTimeouts.forEach((timeout: NodeJS.Timeout) => {
      clearTimeout(timeout);
    });
    this.hideDeleteLayerTimeouts.clear();
  }

  private cleanupDragStartTimeouts() {
    this.dragStartTimeouts.forEach((timeout) => {
      if ("cleanup" in timeout) {
        timeout.cleanup();
      } else if (typeof timeout === "number") {
        clearTimeout(timeout);
      }
    });
    this.dragStartTimeouts.clear();
    this.mouseDownPositions.clear();
  }

  enableGlobalClickPrevention() {
    if (this.globalClickPreventionHandler) {
      return;
    }

    this.globalClickPreventionHandler = (e: MouseEvent) => {
      if (e.button === 0 && stateManager.isAnyDragActive()) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    document.addEventListener("click", this.globalClickPreventionHandler, true);
  }

  disableGlobalClickPrevention() {
    if (this.globalClickPreventionHandler) {
      document.removeEventListener(
        "click",
        this.globalClickPreventionHandler,
        true,
      );
      this.globalClickPreventionHandler = null;
    }
  }
}

export const eventManager = new EventManager();
