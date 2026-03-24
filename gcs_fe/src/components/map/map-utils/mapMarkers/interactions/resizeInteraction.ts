import { store } from "../../../../../store";
import {
  updateMapMarkers,
  setLatestEditedMarker,
} from "../../../../../store/mapMarkersSlice";
import { ResizeState, DocumentEventHandlers } from "../types";
import { stateManager } from "../managers/stateManager";
import { cursorManager } from "../managers/cursorManager";
import { overlayManager } from "../managers/overlayManager";
import { eventManager } from "../managers/eventManager";
import { UPDATE_THRESHOLDS } from "../constants";
import maplibregl from "maplibre-gl";
import {
  calculateDistance,
  calculateConstrainedRadius,
  createCirclePolygon,
  snapRadiusToSteps,
} from "../../../../../utils/geometryUtils";

export class ResizeInteraction {
  private mapRef: maplibregl.Map | null = null;
  private tempRadius: number = 0;
  private lastUpdateRadius: number = 0;
  private lastWheelTime: number = 0;

  setMapRef(mapRef: maplibregl.Map) {
    this.mapRef = mapRef;
  }

  async enterResizeMode(markerId: string) {
    if (!this.mapRef) return;

    if (stateManager.hasYAxisDragState(markerId)) {
      return;
    }

    store.dispatch(setLatestEditedMarker(markerId));

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const resizeState: ResizeState = {
      isActive: true,
      startPosition: null,
      currentPosition: null,
      startValue: marker.radius || 150,
      currentValue: marker.radius || 150,
      originalRadius: marker.radius || 150,
      currentRadius: marker.radius || 150,
      textContent: "",
      textColor: "#FFFFFF",
      textPosition: null,
    };

    stateManager.setResizeState(markerId, resizeState);
    cursorManager.setResizeCursor();

    this.mapRef.dragPan.disable();
    this.mapRef.scrollZoom.disable();
    this.mapRef.boxZoom.disable();
    this.mapRef.doubleClickZoom.disable();
    this.mapRef.touchZoomRotate.disable();

    const screenPoint = this.mapRef.project(
      new maplibregl.LngLat(marker.position[0], marker.position[1]),
    );

    const { text, color } = overlayManager.generateRadiusText(
      marker.radius || 150,
    );
    const zoomLevel = this.mapRef?.getZoom() || 13;
    overlayManager.showResizeOverlay(
      { x: screenPoint.x, y: screenPoint.y },
      text,
      color,
      zoomLevel,
    );

    this.setResizeModeCircleColor(markerId, true);

    this.addClickOutsideHandler(markerId);

    this.addZoomHandler(markerId);
    this.addWheelHandler(markerId);
    this.addKeyboardHandler(markerId);
  }

  startResize(markerId: string, startPosition: [number, number]) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const resizeState = stateManager.getResizeState(markerId);
    if (!resizeState) return;

    resizeState.startPosition = startPosition;
    resizeState.currentPosition = startPosition;
    stateManager.setResizeState(markerId, resizeState);

    const handlers = this.createDocumentEventHandlers(markerId);
    this.registerDocumentEvents(markerId, handlers);
  }

  private createDocumentEventHandlers(markerId: string): DocumentEventHandlers {
    return {
      mousemove: (e: MouseEvent) => this.handleResizeMove(markerId, e),
      mouseup: () => this.handleResizeEnd(markerId),
    };
  }

  private handleResizeMove(markerId: string, event: MouseEvent) {
    const resizeState = stateManager.getResizeState(markerId);
    if (!resizeState?.isActive || !resizeState.startPosition) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const newPosition = this.convertScreenToMapCoordinates(event);
    if (!newPosition) return;

    resizeState.currentPosition = newPosition;

    const distance = calculateDistance(marker.position, newPosition);
    const constrainedRadius = calculateConstrainedRadius(distance);
    const newRadius = snapRadiusToSteps(constrainedRadius);

    if (
      Math.abs(newRadius - this.lastUpdateRadius) < UPDATE_THRESHOLDS.radius
    ) {
      return;
    }

    resizeState.currentRadius = newRadius;
    resizeState.currentValue = newRadius;
    this.tempRadius = newRadius;
    this.lastUpdateRadius = newRadius;

    this.updateResizeOverlay(markerId, newPosition, newRadius);

    this.updateCircleLayer(markerId, newRadius);

    stateManager.setResizeState(markerId, resizeState);
  }

  private async handleResizeEnd(markerId: string) {
    const resizeState = stateManager.getResizeState(markerId);
    if (!resizeState?.isActive) return;

    const finalRadius = resizeState.currentRadius;
    stateManager.updateMarkerRadius(markerId, finalRadius);
    await this.updateCircleLayer(markerId, finalRadius);

    await this.exitResizeMode(markerId);
  }

  async exitResizeMode(markerId: string) {
    const resizeState = stateManager.getResizeState(markerId);
    if (!resizeState) return;

    const finalRadius = resizeState.currentValue || resizeState.startValue;
    stateManager.updateMarkerRadius(markerId, finalRadius);
    await this.updateCircleLayer(markerId, finalRadius);

    store.dispatch(setLatestEditedMarker(markerId));

    resizeState.isActive = false;
    stateManager.setResizeState(markerId, resizeState);

    cursorManager.resetCursor();
    overlayManager.hideResizeOverlay();
    overlayManager.enableOverlays();
    this.setResizeModeCircleColor(markerId, false);
    this.unregisterDocumentEvents(markerId);
    this.unregisterWheelHandler(markerId);
    this.unregisterKeyboardHandler(markerId);

    stateManager.deleteResizeState(markerId);

    if (this.mapRef) {
      this.mapRef.dragPan.enable();
      this.mapRef.scrollZoom.enable();
      this.mapRef.boxZoom.enable();
      this.mapRef.doubleClickZoom.enable();
      this.mapRef.touchZoomRotate.enable();
    }

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (marker) {
      eventManager.hideDeleteLayer(marker);
      overlayManager.hideHoverOverlay();
    }
  }

  private updateResizeOverlay(
    markerId: string,
    position: [number, number],
    radius: number,
  ) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const markerScreenPoint = this.mapRef.project(
      new maplibregl.LngLat(marker.position[0], marker.position[1]),
    );

    const { text, color } = overlayManager.generateRadiusText(radius);
    const zoomLevel = this.mapRef?.getZoom() || 13;
    overlayManager.updateResizeOverlay(
      { x: markerScreenPoint.x, y: markerScreenPoint.y },
      text,
      color,
      zoomLevel,
    );
  }

  private async updateCircleLayer(markerId: string, newRadius: number) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    const circleSourceId = `lookout-circle-source-${markerId}`;
    const circleSource = this.mapRef.getSource(
      circleSourceId,
    ) as maplibregl.GeoJSONSource;
    if (circleSource) {
      const circlePolygon = createCirclePolygon(
        { lat: marker.position[1], lon: marker.position[0] },
        newRadius,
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

    stateManager.setDocumentEventHandlers(markerId, handlers);
  }

  private unregisterDocumentEvents(markerId: string) {
    const handlers = stateManager.getDocumentEventHandlers(markerId);
    if (handlers) {
      document.removeEventListener("mousemove", handlers.mousemove);
      document.removeEventListener("mouseup", handlers.mouseup);

      stateManager.deleteDocumentEventHandlers(markerId);
    }
  }

  private unregisterWheelHandler(markerId: string) {
    const wheelHandler = stateManager.getResizeWheelHandler(markerId);
    if (wheelHandler && this.mapRef) {
      const mapContainer = this.mapRef.getContainer();
      mapContainer.removeEventListener("wheel", wheelHandler);
      stateManager.deleteResizeWheelHandler(markerId);
    }
  }

  private unregisterKeyboardHandler(markerId: string) {
    const keyboardHandler = stateManager.getResizeKeyboardHandler(markerId);
    if (keyboardHandler) {
      document.removeEventListener("keydown", keyboardHandler);
      stateManager.deleteResizeKeyboardHandler(markerId);
    }
  }

  isResizeActive(markerId: string): boolean {
    const resizeState = stateManager.getResizeState(markerId);
    return resizeState?.isActive || false;
  }

  private setResizeModeCircleColor(markerId: string, isResizeMode: boolean) {
    if (!this.mapRef) return;

    const currentMarkers = store.getState().mapMarkers.markers;
    const marker = currentMarkers.find((m) => m.id === markerId);
    if (!marker) return;

    if (isResizeMode) {
      const cyanOutlineLayerId = `lookout-circle-layer-${markerId}-cyan-outline`;
      const circleSourceId = `lookout-circle-source-${markerId}`;

      if (!this.mapRef.getLayer(cyanOutlineLayerId)) {
        this.mapRef.addLayer({
          id: cyanOutlineLayerId,
          type: "line",
          source: circleSourceId,
          paint: {
            "line-color": "#41FDFE",
            "line-width": 5,
          },
          minzoom: 12,
        });
      }
    } else {
      const cyanOutlineLayerId = `lookout-circle-layer-${markerId}-cyan-outline`;
      if (this.mapRef.getLayer(cyanOutlineLayerId)) {
        this.mapRef.removeLayer(cyanOutlineLayerId);
      }
    }
  }

  async cancelResize(markerId: string) {
    const resizeState = stateManager.getResizeState(markerId);
    if (!resizeState) return;

    stateManager.updateMarkerRadius(markerId, resizeState.originalRadius);
    await this.updateCircleLayer(markerId, resizeState.originalRadius);

    await this.exitResizeMode(markerId);
  }

  private addClickOutsideHandler(markerId: string) {
    const handleClickOutside = async (event: MouseEvent) => {
      const target = event.target as HTMLElement;

      if (target && !target.closest(".maplibregl-marker")) {
        const currentMarkers = store.getState().mapMarkers.markers;
        const marker = currentMarkers.find((m) => m.id === markerId);
        if (!marker) return;

        if (!this.mapRef) return;

        const rect = this.mapRef.getContainer().getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const point = new maplibregl.Point(x, y);
        const lngLat = this.mapRef.unproject(point);
        const clickPosition: [number, number] = [lngLat.lng, lngLat.lat];

        const distance = calculateDistance(marker.position, clickPosition);
        const circleRadius = marker.radius || 150;

        if (distance > circleRadius) {
          await this.exitResizeMode(markerId);
          document.removeEventListener("click", handleClickOutside);
        }
      }
    };

    setTimeout(() => {
      document.addEventListener("click", handleClickOutside);
    }, 100);
  }

  private addZoomHandler(markerId: string) {
    if (!this.mapRef) return;

    const handleZoom = async () => {
      if (stateManager.getResizeState(markerId)?.isActive) {
        await this.exitResizeMode(markerId);
        this.mapRef!.off("zoom", handleZoom);
      }
    };

    this.mapRef.on("zoom", handleZoom);
  }

  cancelAllResizes() {
    const currentMarkers = store.getState().mapMarkers.markers;
    currentMarkers.forEach((marker) => {
      if (this.isResizeActive(marker.id)) {
        this.cancelResize(marker.id);
      }
    });
  }

  private addWheelHandler(markerId: string) {
    if (!this.mapRef) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const now = Date.now();
      if (now - this.lastWheelTime < 150) {
        return;
      }
      this.lastWheelTime = now;

      const resizeState = stateManager.getResizeState(markerId);
      if (!resizeState?.isActive) return;

      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (!marker) return;

      const currentRadius = resizeState.currentValue || resizeState.startValue;
      const wheelSensitivity = 10;
      const radiusChange =
        event.deltaY > 0 ? -wheelSensitivity : wheelSensitivity;
      const targetRadius = currentRadius + radiusChange;

      const newRadius = Math.max(50, Math.min(1000, targetRadius));

      if (
        Math.abs(newRadius - this.lastUpdateRadius) < UPDATE_THRESHOLDS.radius
      ) {
        return;
      }

      if (newRadius === this.lastUpdateRadius) {
        return;
      }

      resizeState.currentRadius = newRadius;
      resizeState.currentValue = newRadius;
      this.tempRadius = newRadius;
      this.lastUpdateRadius = newRadius;

      this.updateResizeOverlay(markerId, marker.position, newRadius);
      this.updateCircleLayer(markerId, newRadius);

      stateManager.setResizeState(markerId, resizeState);
    };

    const mapContainer = this.mapRef.getContainer();
    mapContainer.addEventListener("wheel", handleWheel, { passive: false });

    stateManager.setResizeWheelHandler(markerId, handleWheel);
  }

  private addKeyboardHandler(markerId: string) {
    const existingHandler = stateManager.getResizeKeyboardHandler(markerId);
    if (existingHandler) {
      document.removeEventListener("keydown", existingHandler);
      stateManager.deleteResizeKeyboardHandler(markerId);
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

      const resizeState = stateManager.getResizeState(markerId);
      if (!resizeState?.isActive) return;

      const currentMarkers = store.getState().mapMarkers.markers;
      const marker = currentMarkers.find((m) => m.id === markerId);
      if (!marker) return;

      switch (event.key) {
        case "Enter":
          await this.exitResizeMode(markerId);
          return;
        case "ArrowLeft":
        case "ArrowRight":
          if (event.ctrlKey) {
            event.preventDefault();
            const radiusChange = event.key === "ArrowRight" ? 10 : -10;
            const currentRadius = marker.radius || 150;
            const newRadius = Math.max(
              50,
              Math.min(1000, currentRadius + radiusChange),
            );

            const updatedMarkers = currentMarkers.map((m) =>
              m.id === markerId ? { ...m, radius: newRadius } : m,
            );
            store.dispatch(updateMapMarkers(updatedMarkers));

            resizeState.currentRadius = newRadius;
            resizeState.currentValue = newRadius;
            stateManager.setResizeState(markerId, resizeState);

            this.updateResizeOverlay(markerId, marker.position, newRadius);
            this.updateCircleLayer(markerId, newRadius);
          }
          return;
        default:
          return;
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    stateManager.setResizeKeyboardHandler(markerId, handleKeyDown);
  }
}

export const resizeInteraction = new ResizeInteraction();
