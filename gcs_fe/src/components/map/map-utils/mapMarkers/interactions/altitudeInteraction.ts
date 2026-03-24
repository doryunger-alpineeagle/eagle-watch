import { store } from "../../../../../store";
import {
  YAxisDragState,
  DocumentEventHandlers,
  AltitudeTouchEventHandlers,
} from "../types";
import {
  MapMarker,
  updateMapMarkers,
  setLatestEditedMarker,
} from "../../../../../store/mapMarkersSlice";
import { stateManager } from "../managers/stateManager";
import { cursorManager } from "../managers/cursorManager";
import { overlayManager } from "../managers/overlayManager";

import { DEFAULT_MARKER_CONFIG, UPDATE_THRESHOLDS } from "../constants";
import maplibregl from "maplibre-gl";
import {
  calculateConstrainedAltitude,
  calculateDistance,
} from "../../../../../utils/geometryUtils";
import {
  updateExtrusionLayer,
  updateExtrusionLayerHeight,
  createExtrusionSource,
  createExtrusionLayer,
} from "../layers/mapMarkersLayers";
import { eventManager } from "../managers/eventManager";
import { createCirclePolygon } from "../../../../../utils/geometryUtils";
import { updateMarkerDistanceLine } from "../services/distanceLineService";

export class AltitudeInteraction {
  private mapRef: maplibregl.Map | null = null;
  private tempAltitude: number = 0;
  private tempModifiedAltitude: number = 0;
  private lastUpdateAltitude: number = 0;
  private shadowLayerId: string | null = null;
  private lastWheelTime: number = 0;

  private resizeHandler: (() => void) | null = null;
  private currentShadowPosition: [number, number] | null = null;

  setMapRef(mapRef: maplibregl.Map) {
    this.mapRef = mapRef;
  }

  async enterAltitudeMode(markerId: string) {
    if (!this.mapRef) return;

    store.dispatch(setLatestEditedMarker(markerId));

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const baseAltitude = marker.altitude || 200;
    const currentPitch = this.mapRef.getPitch();
    const currentBearing = this.mapRef.getBearing();

    const screenPoint = this.mapRef.project(
      new maplibregl.LngLat(marker.position[0], marker.position[1]),
    );

    const yAxisDragState: YAxisDragState = {
      isActive: false,
      startY: null,
      startYWorld: marker.position[1],
      baseAltitude,
      currentValue: baseAltitude,
      startPosition: marker.position,
      currentPosition: marker.position,
      savedPosition: [...marker.position] as [number, number],
      originalPitch: currentPitch,
      originalBearing: currentBearing,
      textColor: "#FFFFFF",
      textPosition: { x: screenPoint.x, y: screenPoint.y },
      textContent: this.generateAltitudeText(
        marker.altitudeDisplay || this.calculateDisplayAltitude(baseAltitude),
      ),
      startValue: baseAltitude,
      isFirstDrag: true,
    };

    this.currentShadowPosition = [...marker.position] as [number, number];

    stateManager.setYAxisDragState(markerId, yAxisDragState);
    cursorManager.setAltitudeCursor();

    this.mapRef.dragPan.disable();
    this.mapRef.scrollZoom.disable();
    this.mapRef.boxZoom.disable();
    this.mapRef.doubleClickZoom.disable();
    this.mapRef.touchZoomRotate.disable();

    overlayManager.hideHoverOverlay();
    overlayManager.disableOverlays();

    this.hideMarkerLayers(markerId);

    this.hideDeleteButton(markerId);

    this.hideMainMarker(markerId);

    await this.createExtrusionLayers(marker);

    this.createShadowLayer(marker);

    this.addClickOutsideHandler(markerId);

    this.addMapMoveHandler(markerId);

    this.addZoomHandler(markerId);
    this.addKeyboardHandler(markerId);

    const touchHandlers = this.createTouchEventHandlers(markerId);
    this.registerTouchEvents(markerId, touchHandlers);

    const documentHandlers = this.createDocumentEventHandlers(markerId);
    this.registerDocumentEvents(markerId, documentHandlers);

    this.updateAltitudeOverlay(markerId, marker.position, baseAltitude);

    this.addResizeHandler(markerId);
  }

  async startAltitudeChange(markerId: string, startPosition: [number, number]) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState) return;

    yAxisDragState.isActive = true;
    yAxisDragState.originalPitch = this.mapRef.getPitch();
    yAxisDragState.originalBearing = this.mapRef.getBearing();

    this.mapRef.setPitch(0);
    this.mapRef.setBearing(0);

    if (yAxisDragState.isFirstDrag) {
      yAxisDragState.startPosition = startPosition;
      yAxisDragState.startY = startPosition[1];
      yAxisDragState.startYWorld = startPosition[1];
      yAxisDragState.isFirstDrag = false;
    } else {
      const currentShadowPosition =
        this.currentShadowPosition || marker.position;
      yAxisDragState.startPosition = currentShadowPosition;
      yAxisDragState.startY = currentShadowPosition[1];
      yAxisDragState.startYWorld = currentShadowPosition[1];

      this.updateShadowLayer(currentShadowPosition);
    }

    if (yAxisDragState.southernAnchorPosition) {
      updateExtrusionLayer(
        markerId,
        marker.position,
        marker.altitude || 200,
        this.mapRef,
        yAxisDragState.southernAnchorPosition,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);
    }

    stateManager.setYAxisDragState(markerId, yAxisDragState);

    const handlers = this.createDocumentEventHandlers(markerId);
    this.registerDocumentEvents(markerId, handlers);
  }

  private createDocumentEventHandlers(markerId: string): DocumentEventHandlers {
    return {
      mousemove: async (e: MouseEvent) =>
        await this.handleAltitudeMove(markerId, e),
      mouseup: async (e: MouseEvent) =>
        await this.handleAltitudeEnd(markerId, e),
      wheel: async (e: WheelEvent) =>
        await this.handleAltitudeWheel(markerId, e),
    };
  }

  private createTouchEventHandlers(
    markerId: string,
  ): AltitudeTouchEventHandlers {
    return {
      touchmove: async (e: TouchEvent) =>
        await this.handleAltitudeTouchMove(markerId, e),
      touchend: async (e: TouchEvent) =>
        await this.handleAltitudeTouchEnd(markerId, e),
    };
  }

  private async handleAltitudeMove(markerId: string, event: MouseEvent) {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState?.isActive || yAxisDragState.startY === null) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const currentPosition = this.currentShadowPosition || marker.position;
    const markerScreenPoint = this.mapRef!.project(
      new maplibregl.LngLat(currentPosition[0], currentPosition[1]),
    );
    const mapContainer = this.mapRef!.getContainer();
    const containerRect = mapContainer.getBoundingClientRect();

    const margin = 100;
    const isVisible =
      markerScreenPoint.x >= -margin &&
      markerScreenPoint.x <= containerRect.width + margin &&
      markerScreenPoint.y >= -margin &&
      markerScreenPoint.y <= containerRect.height + margin;

    if (!isVisible) {
      return;
    }

    const rect = this.mapRef!.getContainer().getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const screenPoint = new maplibregl.Point(x, y);
    const lngLat = this.mapRef!.unproject(screenPoint);

    const newPosition: [number, number] = [currentPosition[0], lngLat.lat];

    if (yAxisDragState.startYWorld !== null) {
      const distanceInMeters = calculateDistance(
        [currentPosition[0], yAxisDragState.startYWorld],
        [currentPosition[0], lngLat.lat],
      );

      const isNorth = lngLat.lat > yAxisDragState.startYWorld;
      const absDistance = Math.abs(distanceInMeters);

      const maxAltitude = DEFAULT_MARKER_CONFIG.maxAltitude;
      const minAltitude = DEFAULT_MARKER_CONFIG.minAltitude;

      const currentAltitude = yAxisDragState.baseAltitude;
      const maxNorthDistance = maxAltitude - currentAltitude;
      const maxSouthDistance = currentAltitude - minAltitude;

      let constrainedPosition = newPosition;
      if (isNorth && absDistance > maxNorthDistance) {
        const constrainedY =
          yAxisDragState.startYWorld + maxNorthDistance / 111320;
        constrainedPosition = [marker.position[0], constrainedY];
      } else if (!isNorth && absDistance > maxSouthDistance) {
        const constrainedY =
          yAxisDragState.startYWorld - maxSouthDistance / 111320;
        constrainedPosition = [marker.position[0], constrainedY];
      }

      const rawAltitude = calculateConstrainedAltitude(
        yAxisDragState.baseAltitude,
        absDistance,
        isNorth,
        DEFAULT_MARKER_CONFIG,
      );

      const newAltitude = Math.round(rawAltitude);

      if (
        Math.abs(newAltitude - this.lastUpdateAltitude) <
        UPDATE_THRESHOLDS.altitude
      ) {
        return;
      }

      yAxisDragState.currentValue = newAltitude;
      this.tempAltitude = newAltitude;
      this.tempModifiedAltitude = this.calculateDisplayAltitude(newAltitude);
      this.lastUpdateAltitude = newAltitude;

      this.updateAltitudeOverlay(markerId, constrainedPosition, newAltitude);

      this.updateShadowLayer(constrainedPosition);
      yAxisDragState.currentPosition = constrainedPosition;
      this.currentShadowPosition = constrainedPosition;

      if (!yAxisDragState.southernAnchorPosition) {
        const zoomLevel = this.mapRef?.getZoom() || 13;
        const bufferInDegrees = this.getExtrusionOffset(zoomLevel) / 111320;
        const southernLat =
          constrainedPosition[1] - bufferInDegrees - newAltitude / 111320;
        yAxisDragState.southernAnchorPosition = [
          constrainedPosition[0],
          southernLat,
        ];
      }

      updateExtrusionLayer(
        markerId,
        constrainedPosition,
        newAltitude,
        this.mapRef,
        yAxisDragState.southernAnchorPosition,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);

      stateManager.setYAxisDragState(markerId, yAxisDragState);
    }
  }

  private async handleAltitudeEnd(markerId: string, event: MouseEvent) {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState?.isActive) return;

    const newPosition = this.convertScreenToMapCoordinates(event);
    if (newPosition) {
      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (marker && yAxisDragState.startYWorld !== null) {
        const distanceInMeters = calculateDistance(
          [marker.position[0], yAxisDragState.startYWorld],
          [marker.position[0], newPosition[1]],
        );
        const isNorth = newPosition[1] > yAxisDragState.startYWorld;
        const absDistance = Math.abs(distanceInMeters);

        const rawFinalAltitude = calculateConstrainedAltitude(
          yAxisDragState.baseAltitude,
          absDistance,
          isNorth,
          DEFAULT_MARKER_CONFIG,
        );

        const finalAltitude = Math.round(rawFinalAltitude);

        const newPositionForCalculation: [number, number] = [
          marker.position[0],
          newPosition[1],
        ];

        const maxAltitude = DEFAULT_MARKER_CONFIG.maxAltitude;
        const minAltitude = DEFAULT_MARKER_CONFIG.minAltitude;
        const currentAltitude = yAxisDragState.baseAltitude;
        const maxNorthDistance = maxAltitude - currentAltitude;
        const maxSouthDistance = currentAltitude - minAltitude;

        let constrainedPosition = newPositionForCalculation;
        if (yAxisDragState.startYWorld !== null) {
          if (isNorth && distanceInMeters > maxNorthDistance) {
            const constrainedY =
              yAxisDragState.startYWorld + maxNorthDistance / 111320;
            constrainedPosition = [marker.position[0], constrainedY];
          } else if (!isNorth && distanceInMeters > maxSouthDistance) {
            const constrainedY =
              yAxisDragState.startYWorld - maxSouthDistance / 111320;
            constrainedPosition = [marker.position[0], constrainedY];
          }
        }

        stateManager.updateMarkerAltitude(
          markerId,
          finalAltitude,
          this.calculateDisplayAltitude(finalAltitude),
        );

        yAxisDragState.baseAltitude = finalAltitude;
        this.currentShadowPosition = constrainedPosition;

        updateExtrusionLayer(
          markerId,
          this.currentShadowPosition || marker.position,
          finalAltitude,
          this.mapRef,
          yAxisDragState.southernAnchorPosition || undefined,
        );
        updateExtrusionLayerHeight(markerId, this.mapRef);
      }
    }

    yAxisDragState.isActive = false;
    stateManager.setYAxisDragState(markerId, yAxisDragState);
    this.unregisterDocumentEvents(markerId);

    await this.exitAltitudeMode(markerId);
  }

  private async handleAltitudeTouchMove(markerId: string, event: TouchEvent) {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState?.isActive || yAxisDragState.startY === null) return;

    event.preventDefault();
    const touch = event.touches[0];
    if (!touch || !this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const markerScreenPoint = this.mapRef.project(
      new maplibregl.LngLat(marker.position[0], marker.position[1]),
    );
    const mapContainer = this.mapRef.getContainer();
    const containerRect = mapContainer.getBoundingClientRect();

    const margin = 100;
    const isVisible =
      markerScreenPoint.x >= -margin &&
      markerScreenPoint.x <= containerRect.width + margin &&
      markerScreenPoint.y >= -margin &&
      markerScreenPoint.y <= containerRect.height + margin;

    if (!isVisible) {
      return;
    }

    const rect = this.mapRef.getContainer().getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const y = touch.clientY - rect.top;
    const screenPoint = new maplibregl.Point(x, y);
    const lngLat = this.mapRef.unproject(screenPoint);

    const newPosition: [number, number] = [marker.position[0], lngLat.lat];

    if (yAxisDragState.startYWorld !== null) {
      const distanceInMeters = calculateDistance(
        [marker.position[0], yAxisDragState.startYWorld],
        [marker.position[0], lngLat.lat],
      );

      const isNorth = lngLat.lat > yAxisDragState.startYWorld;
      const absDistance = Math.abs(distanceInMeters);

      const maxAltitude = DEFAULT_MARKER_CONFIG.maxAltitude;
      const minAltitude = DEFAULT_MARKER_CONFIG.minAltitude;

      const currentAltitude = yAxisDragState.baseAltitude;
      const maxNorthDistance = maxAltitude - currentAltitude;
      const maxSouthDistance = currentAltitude - minAltitude;

      let constrainedPosition = newPosition;
      if (isNorth && absDistance > maxNorthDistance) {
        const constrainedY =
          yAxisDragState.startYWorld + maxNorthDistance / 111320;
        constrainedPosition = [marker.position[0], constrainedY];
      } else if (!isNorth && absDistance > maxSouthDistance) {
        const constrainedY =
          yAxisDragState.startYWorld - maxSouthDistance / 111320;
        constrainedPosition = [marker.position[0], constrainedY];
      }

      const rawAltitude = calculateConstrainedAltitude(
        yAxisDragState.baseAltitude,
        absDistance,
        isNorth,
        DEFAULT_MARKER_CONFIG,
      );

      const newAltitude = Math.round(rawAltitude);

      if (
        Math.abs(newAltitude - this.lastUpdateAltitude) <
        UPDATE_THRESHOLDS.altitude
      ) {
        return;
      }

      yAxisDragState.currentValue = newAltitude;
      this.tempAltitude = newAltitude;
      this.tempModifiedAltitude = this.calculateDisplayAltitude(newAltitude);
      this.lastUpdateAltitude = newAltitude;

      this.updateAltitudeOverlay(markerId, constrainedPosition, newAltitude);

      this.updateShadowLayer(constrainedPosition);
      yAxisDragState.currentPosition = constrainedPosition;
      this.currentShadowPosition = constrainedPosition;

      if (!yAxisDragState.southernAnchorPosition) {
        const zoomLevel = this.mapRef?.getZoom() || 13;
        const bufferInDegrees = this.getExtrusionOffset(zoomLevel) / 111320;
        const southernLat =
          constrainedPosition[1] - bufferInDegrees - newAltitude / 111320;
        yAxisDragState.southernAnchorPosition = [
          constrainedPosition[0],
          southernLat,
        ];
      }

      updateExtrusionLayer(
        markerId,
        constrainedPosition,
        newAltitude,
        this.mapRef,
        yAxisDragState.southernAnchorPosition,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);

      stateManager.setYAxisDragState(markerId, yAxisDragState);
    }
  }

  private async handleAltitudeTouchEnd(markerId: string, event: TouchEvent) {
    event.stopPropagation();
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState?.isActive) return;

    const touch = event.changedTouches[0];
    if (!touch || !this.mapRef) {
      yAxisDragState.isActive = false;
      stateManager.setYAxisDragState(markerId, yAxisDragState);
      this.unregisterTouchEvents(markerId);
      return;
    }

    const rect = this.mapRef.getContainer().getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const y = touch.clientY - rect.top;
    const screenPoint = new maplibregl.Point(x, y);
    const lngLat = this.mapRef.unproject(screenPoint);

    const newPosition: [number, number] = [lngLat.lng, lngLat.lat];
    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);

    if (marker && yAxisDragState.startYWorld !== null) {
      const distanceInMeters = calculateDistance(
        [marker.position[0], yAxisDragState.startYWorld],
        [marker.position[0], newPosition[1]],
      );
      const isNorth = newPosition[1] > yAxisDragState.startYWorld;
      const absDistance = Math.abs(distanceInMeters);

      const rawFinalAltitude = calculateConstrainedAltitude(
        yAxisDragState.baseAltitude,
        absDistance,
        isNorth,
        DEFAULT_MARKER_CONFIG,
      );

      const finalAltitude = Math.round(rawFinalAltitude);

      const newPositionForCalculation: [number, number] = [
        marker.position[0],
        newPosition[1],
      ];

      const maxAltitude = DEFAULT_MARKER_CONFIG.maxAltitude;
      const minAltitude = DEFAULT_MARKER_CONFIG.minAltitude;
      const currentAltitude = yAxisDragState.baseAltitude;
      const maxNorthDistance = maxAltitude - currentAltitude;
      const maxSouthDistance = currentAltitude - minAltitude;

      let constrainedPosition = newPositionForCalculation;
      if (yAxisDragState.startYWorld !== null) {
        if (isNorth && distanceInMeters > maxNorthDistance) {
          const constrainedY =
            yAxisDragState.startYWorld + maxNorthDistance / 111320;
          constrainedPosition = [marker.position[0], constrainedY];
        } else if (!isNorth && distanceInMeters > maxSouthDistance) {
          const constrainedY =
            yAxisDragState.startYWorld - maxSouthDistance / 111320;
          constrainedPosition = [marker.position[0], constrainedY];
        }
      }

      stateManager.updateMarkerAltitude(
        markerId,
        finalAltitude,
        this.calculateDisplayAltitude(finalAltitude),
      );

      yAxisDragState.baseAltitude = finalAltitude;
      this.currentShadowPosition = constrainedPosition;

      updateExtrusionLayer(
        markerId,
        this.currentShadowPosition || marker.position,
        finalAltitude,
        this.mapRef,
        yAxisDragState.southernAnchorPosition || undefined,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);
    }

    yAxisDragState.isActive = false;
    stateManager.setYAxisDragState(markerId, yAxisDragState);
    this.unregisterTouchEvents(markerId);

    await this.exitAltitudeMode(markerId);
  }

  private async handleAltitudeWheel(markerId: string, event: WheelEvent) {
    event.preventDefault();
    event.stopPropagation();

    const now = Date.now();
    if (now - this.lastWheelTime < 150) {
      return;
    }
    this.lastWheelTime = now;

    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState) {
      return;
    }

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const currentPosition = this.currentShadowPosition || marker.position;
    const currentAltitude =
      yAxisDragState.currentValue || yAxisDragState.baseAltitude;

    const snapInterval = 5;
    let targetAltitude;

    if (event.deltaY > 0) {
      const snappedAltitude =
        Math.floor(currentAltitude / snapInterval) * snapInterval;
      if (snappedAltitude >= currentAltitude) {
        targetAltitude = snappedAltitude - snapInterval;
      } else {
        targetAltitude = snappedAltitude;
      }
    } else {
      const snappedAltitude =
        Math.ceil(currentAltitude / snapInterval) * snapInterval;
      if (snappedAltitude <= currentAltitude) {
        targetAltitude = snappedAltitude + snapInterval;
      } else {
        targetAltitude = snappedAltitude;
      }
    }

    const newAltitude = Math.max(
      DEFAULT_MARKER_CONFIG.minAltitude,
      Math.min(DEFAULT_MARKER_CONFIG.maxAltitude, targetAltitude),
    );

    if (
      Math.abs(newAltitude - this.lastUpdateAltitude) <
      UPDATE_THRESHOLDS.altitude
    ) {
      return;
    }

    if (newAltitude === this.lastUpdateAltitude) {
      return;
    }

    const distanceInMeters = newAltitude - yAxisDragState.baseAltitude;

    if (yAxisDragState.startYWorld === null) {
      return;
    }

    const newLat = yAxisDragState.startYWorld + distanceInMeters / 111320;
    const newPosition: [number, number] = [currentPosition[0], newLat];

    yAxisDragState.currentValue = newAltitude;
    this.tempAltitude = newAltitude;
    this.tempModifiedAltitude = newAltitude;
    this.lastUpdateAltitude = newAltitude;
    yAxisDragState.currentPosition = newPosition;
    this.currentShadowPosition = newPosition;

    const zoomLevel = this.mapRef?.getZoom() || 13;
    const bufferInDegrees = this.getExtrusionOffset(zoomLevel) / 111320;
    const southernLat = newPosition[1] - bufferInDegrees - newAltitude / 111320;
    yAxisDragState.southernAnchorPosition = [newPosition[0], southernLat];

    this.updateShadowLayer(newPosition);
    this.updateAltitudeOverlay(markerId, newPosition, newAltitude);

    updateExtrusionLayer(
      markerId,
      newPosition,
      newAltitude,
      this.mapRef,
      yAxisDragState.southernAnchorPosition,
    );
    updateExtrusionLayerHeight(markerId, this.mapRef);

    stateManager.setYAxisDragState(markerId, yAxisDragState);
  }

  private updateAltitudeOverlay(
    markerId: string,
    position: [number, number],
    altitude: number,
  ) {
    if (!this.mapRef) return;

    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);

    const displayAltitude = marker?.isFollowing
      ? altitude
      : this.calculateDisplayAltitude(altitude);

    const screenPoint = this.mapRef.project(
      new maplibregl.LngLat(position[0], position[1]),
    );

    const text = this.generateAltitudeText(displayAltitude);
    const color = yAxisDragState.textColor;
    const zoomLevel = this.mapRef?.getZoom() || 13;

    yAxisDragState.textContent = text;
    yAxisDragState.textPosition = { x: screenPoint.x, y: screenPoint.y };

    stateManager.setYAxisDragState(markerId, yAxisDragState);

    overlayManager.updateAltitudeOverlay(
      { x: screenPoint.x, y: screenPoint.y },
      text,
      color,
      zoomLevel,
      "top",
    );
  }

  private convertScreenToMapCoordinates(
    event: MouseEvent,
  ): [number, number] | null {
    if (!this.mapRef) return null;

    const rect = this.mapRef.getContainer().getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const point = new maplibregl.Point(x, y);
    const lngLat = this.mapRef.unproject(point);
    return [lngLat.lng, lngLat.lat];
  }

  private registerDocumentEvents(
    markerId: string,
    handlers: DocumentEventHandlers,
  ) {
    document.addEventListener("mousemove", handlers.mousemove);
    document.addEventListener("mouseup", handlers.mouseup);
    if (handlers.wheel && this.mapRef) {
      const mapContainer = this.mapRef.getContainer();
      mapContainer.addEventListener("wheel", handlers.wheel, {
        passive: false,
      });
    }

    stateManager.setYAxisDocumentEventHandlers(markerId, handlers);
  }

  private unregisterDocumentEvents(markerId: string) {
    const handlers = stateManager.getYAxisDocumentEventHandlers(markerId);
    if (handlers) {
      document.removeEventListener("mousemove", handlers.mousemove);
      document.removeEventListener("mouseup", handlers.mouseup);
      if (handlers.wheel && this.mapRef) {
        const mapContainer = this.mapRef.getContainer();
        mapContainer.removeEventListener("wheel", handlers.wheel);
      }
      stateManager.deleteYAxisDocumentEventHandlers(markerId);
    }
  }

  private registerTouchEvents(
    markerId: string,
    handlers: AltitudeTouchEventHandlers,
  ) {
    document.addEventListener("touchmove", handlers.touchmove, {
      passive: false,
    });
    document.addEventListener("touchend", handlers.touchend);

    stateManager.setYAxisTouchEventHandlers(markerId, handlers);
  }

  private unregisterTouchEvents(markerId: string) {
    const handlers = stateManager.getYAxisTouchEventHandlers(markerId);
    if (handlers) {
      document.removeEventListener("touchmove", handlers.touchmove);
      document.removeEventListener("touchend", handlers.touchend);
      stateManager.deleteYAxisTouchEventHandlers(markerId);
    }
  }

  isAltitudeChangeActive(markerId: string): boolean {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    return yAxisDragState?.isActive || false;
  }

  cancelAltitudeChange(markerId: string) {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState) return;

    stateManager.updateMarkerAltitude(markerId, yAxisDragState.baseAltitude);

    this.exitAltitudeMode(markerId);
  }

  cancelAllAltitudeChanges() {
    const currentMarkers = store.getState().mapMarkers.markers;
    currentMarkers.forEach((marker: MapMarker) => {
      if (this.isAltitudeChangeActive(marker.id)) {
        this.cancelAltitudeChange(marker.id);
      }
    });
  }

  private generateAltitudeText(altitude: number): string {
    return `AMSL:\n${Math.round(altitude)}m`;
  }

  private calculateDisplayAltitude(realAltitude: number): number {
    return realAltitude * 10;
  }

  private getExtrusionOffset(zoomLevel: number): number {
    if (zoomLevel <= 11) return 250;
    return Math.max(50, 250 - (zoomLevel - 11) * 50);
  }

  private hideMarkerLayers(markerId: string) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const deleteLayerId = `delete-layer-${marker.layerId}`;
    const circleLayerId = `lookout-circle-layer-${markerId}`;
    const circleOutlineLayerId = `lookout-circle-layer-${markerId}-outline`;
    const circleBlackOutlineLayerId = `lookout-circle-layer-${markerId}-black-outline`;

    if (this.mapRef.getLayer(deleteLayerId)) {
      this.mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 0);
    }
    if (this.mapRef.getLayer(circleLayerId)) {
      this.mapRef.setPaintProperty(circleLayerId, "fill-opacity", 0.6);
    }
    if (this.mapRef.getLayer(circleOutlineLayerId)) {
      this.mapRef.setPaintProperty(circleOutlineLayerId, "line-opacity", 0.6);
    }
    if (this.mapRef.getLayer(circleBlackOutlineLayerId)) {
      this.mapRef.setPaintProperty(
        circleBlackOutlineLayerId,
        "line-opacity",
        0.6,
      );
    }
  }

  private showMarkerLayers(markerId: string) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const deleteLayerId = `delete-layer-${marker.layerId}`;
    const circleLayerId = `lookout-circle-layer-${markerId}`;
    const circleOutlineLayerId = `lookout-circle-layer-${markerId}-outline`;
    const circleBlackOutlineLayerId = `lookout-circle-layer-${markerId}-black-outline`;

    if (this.mapRef.getLayer(deleteLayerId)) {
      this.mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 1);
    }
    if (this.mapRef.getLayer(circleLayerId)) {
      this.mapRef.setPaintProperty(circleLayerId, "fill-opacity", 1);
    }
    if (this.mapRef.getLayer(circleOutlineLayerId)) {
      this.mapRef.setPaintProperty(circleOutlineLayerId, "line-opacity", 1);
    }
    if (this.mapRef.getLayer(circleBlackOutlineLayerId)) {
      this.mapRef.setPaintProperty(
        circleBlackOutlineLayerId,
        "line-opacity",
        1,
      );
    }
  }

  private hideDeleteButton(markerId: string) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const deleteLayerId = `delete-layer-${marker.layerId}`;
    if (this.mapRef.getLayer(deleteLayerId)) {
      this.mapRef.setPaintProperty(deleteLayerId, "icon-opacity", 0);
    }
  }

  private hideMainMarker(markerId: string) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    if (this.mapRef.getLayer(marker.layerId)) {
      this.mapRef.setPaintProperty(marker.layerId, "icon-opacity", 0);
      this.mapRef.setPaintProperty(marker.layerId, "text-opacity", 0);
    }
  }

  private showMainMarker(markerId: string) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    if (this.mapRef.getLayer(marker.layerId)) {
      this.mapRef.setPaintProperty(marker.layerId, "icon-opacity", 1);
    }
  }

  private createShadowLayer(marker: MapMarker) {
    if (!this.mapRef) return;

    this.shadowLayerId = `shadow-layer-${marker.id}`;
    const shadowSourceId = `shadow-source-${marker.id}`;

    if (this.mapRef.getSource(shadowSourceId)) {
      return;
    }

    this.mapRef.addSource(shadowSourceId, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: marker.position,
            },
            properties: {
              label: marker.label,
            },
          },
        ],
      },
    });

    if (this.mapRef.getLayer(this.shadowLayerId)) {
      return;
    }

    this.mapRef.addLayer({
      id: this.shadowLayerId,
      type: "symbol",
      source: shadowSourceId,
      layout: {
        "icon-image": marker.layerId,
        "icon-size": 1,
        "icon-allow-overlap": true,
      },
      paint: {},
    });

    const handlers = {
      mousedown: (event: maplibregl.MapMouseEvent) => {
        if (event.originalEvent.button === 2) return;

        const currentZoom = this.mapRef?.getZoom();
        if (
          currentZoom === undefined ||
          currentZoom < DEFAULT_MARKER_CONFIG.zoomThreshold
        ) {
          return;
        }

        if (stateManager.hasYAxisDragState(marker.id)) {
          cursorManager.setAltitudeCursor();
          const mousePosition = [event.lngLat.lng, event.lngLat.lat] as [
            number,
            number,
          ];
          this.startAltitudeChange(marker.id, mousePosition);
        }
      },
    };

    this.mapRef.on("mousedown", this.shadowLayerId, handlers.mousedown);

    stateManager.setShadowLayerHandlers(marker.id, handlers);
  }

  private updateShadowLayer(position: [number, number]) {
    if (!this.mapRef || !this.shadowLayerId) return;

    const shadowSourceId = `shadow-source-${this.shadowLayerId.replace("shadow-layer-", "")}`;
    const source = this.mapRef.getSource(
      shadowSourceId,
    ) as maplibregl.GeoJSONSource;

    if (source) {
      source.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: position,
            },
            properties: {},
          },
        ],
      });
    }
  }

  private removeShadowLayer() {
    if (!this.mapRef || !this.shadowLayerId) return;

    const shadowSourceId = `shadow-source-${this.shadowLayerId.replace("shadow-layer-", "")}`;
    const markerId = this.shadowLayerId.replace("shadow-layer-", "");

    const handlers = stateManager.getShadowLayerHandlers(markerId);
    if (handlers && this.mapRef) {
      this.mapRef.off("mousedown", this.shadowLayerId, handlers.mousedown);
      stateManager.deleteShadowLayerHandlers(markerId);
    }

    if (this.mapRef.getLayer(this.shadowLayerId)) {
      this.mapRef.removeLayer(this.shadowLayerId);
    }
    if (this.mapRef.getSource(shadowSourceId)) {
      this.mapRef.removeSource(shadowSourceId);
    }

    this.shadowLayerId = null;
  }

  private async createExtrusionLayers(marker: MapMarker) {
    if (!this.mapRef) return;

    createExtrusionSource(marker, this.mapRef);
    createExtrusionLayer(marker, this.mapRef);
  }

  private addClickOutsideHandler(markerId: string) {
    const handleClickOutside = async (event: MouseEvent) => {
      if (!this.mapRef) return;

      if (!stateManager.hasYAxisDragState(markerId)) return;

      const yAxisDragState = stateManager.getYAxisDragState(markerId);
      if (yAxisDragState?.isActive) {
        return;
      }

      if (this.shadowLayerId) {
        const rect = this.mapRef.getContainer().getBoundingClientRect();
        const point = new maplibregl.Point(
          event.clientX - rect.left,
          event.clientY - rect.top,
        );

        const features = this.mapRef.queryRenderedFeatures(point, {
          layers: [this.shadowLayerId],
        });

        if (features && features.length > 0) {
          return;
        }
      }

      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (!marker || !yAxisDragState) return;

      const markerPosition = yAxisDragState.currentPosition || marker.position;
      const markerScreenPoint = this.mapRef.project(
        new maplibregl.LngLat(markerPosition[0], markerPosition[1]),
      );

      const mapContainer = this.mapRef.getContainer();
      const containerRect = mapContainer.getBoundingClientRect();
      const clickX = event.clientX - containerRect.left;
      const clickY = event.clientY - containerRect.top;

      const markerRadius = 150;
      const distanceFromMarker = Math.sqrt(
        Math.pow(clickX - markerScreenPoint.x, 2) +
          Math.pow(clickY - markerScreenPoint.y, 2),
      );

      if (distanceFromMarker <= markerRadius) {
        return;
      }

      await this.exitAltitudeMode(markerId);
      document.removeEventListener("click", handleClickOutside);
    };
    document.addEventListener("click", handleClickOutside);
  }

  private addMapMoveHandler(markerId: string) {
    if (!this.mapRef) return;

    const handleMapMove = async () => {
      if (!stateManager.hasYAxisDragState(markerId)) return;

      const yAxisDragState = stateManager.getYAxisDragState(markerId);
      if (yAxisDragState?.isActive) {
        return;
      }

      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (!marker || !yAxisDragState) return;

      const markerPosition = yAxisDragState.currentPosition || marker.position;
      const markerScreenPoint = this.mapRef!.project(
        new maplibregl.LngLat(markerPosition[0], markerPosition[1]),
      );
      const mapContainer = this.mapRef!.getContainer();
      const containerRect = mapContainer.getBoundingClientRect();

      const margin = 50;
      const isVisible =
        markerScreenPoint.x >= -margin &&
        markerScreenPoint.x <= containerRect.width + margin &&
        markerScreenPoint.y >= -margin &&
        markerScreenPoint.y <= containerRect.height + margin;

      if (!isVisible) {
        await this.exitAltitudeMode(markerId);
        this.mapRef!.off("move", handleMapMove);
      }
    };

    this.mapRef.on("move", handleMapMove);
  }

  private addZoomHandler(markerId: string) {
    if (!this.mapRef) return;

    const handleZoom = async () => {
      if (!stateManager.hasYAxisDragState(markerId)) return;

      await this.exitAltitudeMode(markerId);
      this.mapRef!.off("zoom", handleZoom);
    };

    this.mapRef.on("zoom", handleZoom);
  }

  private addResizeHandler(markerId: string) {
    const handleResize = async () => {
      if (!stateManager.hasYAxisDragState(markerId)) return;

      await this.exitAltitudeMode(markerId);
      window.removeEventListener("resize", handleResize);
    };

    this.resizeHandler = handleResize;
    window.addEventListener("resize", handleResize);
  }

  async exitAltitudeMode(markerId: string) {
    const yAxisDragState = stateManager.getYAxisDragState(markerId);
    if (!yAxisDragState) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (
      marker &&
      yAxisDragState.startYWorld !== null &&
      yAxisDragState.savedPosition
    ) {
      const finalAltitude = yAxisDragState.currentValue;
      const finalModifiedAltitude =
        this.calculateDisplayAltitude(finalAltitude);

      const updatedMarkers = currentMarkers.map((m) =>
        m.id === markerId
          ? {
              ...m,
              altitude: finalAltitude,
              altitudeDisplay: finalModifiedAltitude,
              position: yAxisDragState.savedPosition!,
            }
          : m,
      );
      store.dispatch(updateMapMarkers(updatedMarkers));
      store.dispatch(setLatestEditedMarker(markerId));

      await this.updateMarkerLayers(markerId, yAxisDragState.savedPosition);

      updateExtrusionLayer(
        markerId,
        yAxisDragState.savedPosition,
        finalAltitude,
        this.mapRef,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);
    }

    if (yAxisDragState.originalPitch !== undefined && this.mapRef) {
      this.mapRef.setPitch(yAxisDragState.originalPitch);
    }
    if (yAxisDragState.originalBearing !== undefined && this.mapRef) {
      this.mapRef.setBearing(yAxisDragState.originalBearing);
    }

    yAxisDragState.isActive = false;
    stateManager.setYAxisDragState(markerId, yAxisDragState);

    stateManager.deleteYAxisDragState(markerId);

    cursorManager.resetCursor();
    overlayManager.hideAltitudeOverlay();
    overlayManager.enableOverlays();

    this.showMarkerLayers(markerId);

    this.showMainMarker(markerId);

    this.removeShadowLayer();

    this.removeExtrusionLayers(markerId);

    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
      this.resizeHandler = null;
    }

    if (this.mapRef) {
      this.mapRef.dragPan.enable();
      this.mapRef.scrollZoom.enable();
      this.mapRef.boxZoom.enable();
      this.mapRef.doubleClickZoom.enable();
      this.mapRef.touchZoomRotate.enable();
    }

    this.unregisterDocumentEvents(markerId);
    this.unregisterTouchEvents(markerId);
    this.unregisterKeyboardHandler(markerId);

    const updatedMarkers = store.getState().mapMarkers.markers;
    const updatedMarker = updatedMarkers.find((m) => m.id === markerId);
    if (updatedMarker) {
      eventManager.hideDeleteLayer(updatedMarker);
      overlayManager.hideHoverOverlay();
    }
  }

  private async updateMarkerLayers(
    markerId: string,
    newPosition: [number, number],
  ) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const source = this.mapRef.getSource(
      marker.layerId,
    ) as maplibregl.GeoJSONSource;
    if (source) {
      source.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: newPosition,
            },
            properties: {
              label: marker.label,
            },
          },
        ],
      });
    }

    const deleteSourceId = `delete-source-${marker.layerId}`;
    const deleteSource = this.mapRef.getSource(
      deleteSourceId,
    ) as maplibregl.GeoJSONSource;
    if (deleteSource) {
      deleteSource.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: newPosition,
            },
            properties: {},
          },
        ],
      });
    }

    const circleSourceId = `lookout-circle-source-${markerId}`;
    const circleSource = this.mapRef.getSource(
      circleSourceId,
    ) as maplibregl.GeoJSONSource;
    if (circleSource) {
      const circlePolygon = createCirclePolygon(
        { lat: newPosition[1], lon: newPosition[0] },
        marker.radius || 150,
      );
      circleSource.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: circlePolygon.geometry,
          },
        ],
      });
    }

    updateMarkerDistanceLine(markerId, newPosition);
  }

  private removeExtrusionLayers(markerId: string) {
    if (!this.mapRef) return;

    const extrusionLayerId = `extrusion-layer-${markerId}`;
    const shadowLayerId = `shadow-layer-${markerId}`;
    const extrusionSourceId = `extrusion-source-${markerId}`;
    const shadowSourceId = `shadow-source-${markerId}`;

    if (this.mapRef.getLayer(extrusionLayerId)) {
      this.mapRef.removeLayer(extrusionLayerId);
    }
    if (this.mapRef.getLayer(shadowLayerId)) {
      this.mapRef.removeLayer(shadowLayerId);
    }
    if (this.mapRef.getSource(extrusionSourceId)) {
      this.mapRef.removeSource(extrusionSourceId);
    }
    if (this.mapRef.getSource(shadowSourceId)) {
      this.mapRef.removeSource(shadowSourceId);
    }
  }

  private unregisterKeyboardHandler(markerId: string) {
    const keyboardHandler = stateManager.getAltitudeKeyboardHandler(markerId);
    if (keyboardHandler) {
      document.removeEventListener("keydown", keyboardHandler);
      stateManager.deleteAltitudeKeyboardHandler(markerId);
    }
  }

  private addKeyboardHandler(markerId: string) {
    const existingHandler = stateManager.getAltitudeKeyboardHandler(markerId);
    if (existingHandler) {
      document.removeEventListener("keydown", existingHandler);
      stateManager.deleteAltitudeKeyboardHandler(markerId);
    }

    let lastKeyTime = 0;
    const keyDebounceTime = 200;
    let lastKeyType = "";

    const handleKeyDown = async (event: KeyboardEvent) => {
      const now = Date.now();
      const keyType = event.key;

      if (now - lastKeyTime < keyDebounceTime && lastKeyType === keyType) {
        return;
      }
      lastKeyTime = now;
      lastKeyType = keyType;

      const yAxisDragState = stateManager.getYAxisDragState(markerId);
      if (!yAxisDragState) return;

      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (!marker) return;

      const currentPosition = this.currentShadowPosition || marker.position;
      const currentAltitude =
        yAxisDragState.currentValue || yAxisDragState.baseAltitude;
      let altitudeChange = 0;

      switch (event.key) {
        case "ArrowUp":
          if (event.ctrlKey) {
            altitudeChange = 5;
          } else {
            return;
          }
          break;
        case "ArrowDown":
          if (event.ctrlKey) {
            altitudeChange = -5;
          } else {
            return; // Only CTRL+Up/Down can change altitude
          }
          break;
        case "Enter":
          await this.exitAltitudeMode(markerId);
          return;
        default:
          return;
      }

      event.preventDefault();

      const snapInterval = 5;
      let targetAltitude;

      if (altitudeChange > 0) {
        const snappedAltitude =
          Math.ceil(currentAltitude / snapInterval) * snapInterval;
        if (snappedAltitude <= currentAltitude) {
          targetAltitude = snappedAltitude + snapInterval;
        } else {
          targetAltitude = snappedAltitude;
        }
      } else {
        const snappedAltitude =
          Math.floor(currentAltitude / snapInterval) * snapInterval;
        if (snappedAltitude >= currentAltitude) {
          targetAltitude = snappedAltitude - snapInterval;
        } else {
          targetAltitude = snappedAltitude;
        }
      }

      const newAltitude = Math.max(
        DEFAULT_MARKER_CONFIG.minAltitude,
        Math.min(DEFAULT_MARKER_CONFIG.maxAltitude, targetAltitude),
      );

      if (
        Math.abs(newAltitude - this.lastUpdateAltitude) <
        UPDATE_THRESHOLDS.altitude
      ) {
        return;
      }

      if (newAltitude === this.lastUpdateAltitude) {
        return;
      }

      const distanceInMeters = newAltitude - yAxisDragState.baseAltitude;

      if (yAxisDragState.startYWorld === null) {
        return;
      }

      const newLat = yAxisDragState.startYWorld + distanceInMeters / 111320;
      const newPosition: [number, number] = [currentPosition[0], newLat];

      yAxisDragState.currentValue = newAltitude;
      this.tempAltitude = newAltitude;
      this.tempModifiedAltitude = this.calculateDisplayAltitude(newAltitude);
      this.lastUpdateAltitude = newAltitude;
      yAxisDragState.currentPosition = newPosition;
      this.currentShadowPosition = newPosition;

      const zoomLevel = this.mapRef?.getZoom() || 13;
      const bufferInDegrees = this.getExtrusionOffset(zoomLevel) / 111320;
      const southernLat =
        newPosition[1] - bufferInDegrees - newAltitude / 111320;
      yAxisDragState.southernAnchorPosition = [newPosition[0], southernLat];

      this.updateShadowLayer(newPosition);
      this.updateAltitudeOverlay(markerId, newPosition, newAltitude);

      updateExtrusionLayer(
        markerId,
        newPosition,
        newAltitude,
        this.mapRef,
        yAxisDragState.southernAnchorPosition,
      );
      updateExtrusionLayerHeight(markerId, this.mapRef);

      stateManager.setYAxisDragState(markerId, yAxisDragState);
    };

    document.addEventListener("keydown", handleKeyDown);
    stateManager.setAltitudeKeyboardHandler(markerId, handleKeyDown);
  }
}

export const altitudeInteraction = new AltitudeInteraction();
