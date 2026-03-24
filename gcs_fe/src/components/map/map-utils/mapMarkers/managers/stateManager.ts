import { store } from "../../../../../store";
import { updateMapMarkers } from "../../../../../store/mapMarkersSlice";
import {
  ResizeState,
  YAxisDragState,
  DragState,
  MarkerEventHandlers,
  DocumentEventHandlers,
  TouchEventHandlers,
  AltitudeTouchEventHandlers,
} from "../types";
import { MapMarker } from "../../../../../store/mapMarkersSlice";
import { UPDATE_THRESHOLDS } from "../constants";
import maplibregl from "maplibre-gl";
import { eventManager } from "./eventManager";

export class StateManager {
  private resizeStates: Map<string, ResizeState> = new Map();
  private yAxisDragStates: Map<string, YAxisDragState> = new Map();
  private dragStates: Map<string, DragState> = new Map();
  private markerEventHandlers: Map<string, MarkerEventHandlers> = new Map();
  private documentEventHandlers: Map<string, DocumentEventHandlers> = new Map();
  private yAxisDocumentEventHandlers: Map<string, DocumentEventHandlers> =
    new Map();
  private doubleClickHandlers: Map<
    string,
    (e: maplibregl.MapMouseEvent) => void
  > = new Map();
  private contextMenuHandlers: Map<
    string,
    (e: maplibregl.MapMouseEvent) => void
  > = new Map();
  private touchEventHandlers: Map<string, TouchEventHandlers> = new Map();
  private altitudeTouchEventHandlers: Map<string, AltitudeTouchEventHandlers> =
    new Map();
  private shadowLayerHandlers: Map<
    string,
    { mousedown: (event: maplibregl.MapMouseEvent) => void }
  > = new Map();
  private outerTransparentEventHandlers: Map<
    string,
    {
      doubleClickHandler: (e: maplibregl.MapMouseEvent) => void;
      mouseDownHandler: (e: maplibregl.MapMouseEvent) => void;
      mouseEnterHandler: () => void;
      mouseLeaveHandler: () => void;
    }
  > = new Map();
  private resizeWheelHandlers: Map<string, (event: WheelEvent) => void> =
    new Map();
  private resizeKeyboardHandlers: Map<string, (event: KeyboardEvent) => void> =
    new Map();
  private globalDragCleanupHandlers: Map<
    string,
    {
      windowBlur: () => void;
      mouseLeave: () => void;
    }
  > = new Map();
  private altitudeKeyboardHandlers: Map<
    string,
    (event: KeyboardEvent) => void
  > = new Map();

  setResizeState(markerId: string, state: ResizeState) {
    this.resizeStates.set(markerId, state);
  }

  getResizeState(markerId: string): ResizeState | undefined {
    return this.resizeStates.get(markerId);
  }

  deleteResizeState(markerId: string) {
    this.resizeStates.delete(markerId);
  }

  hasResizeState(markerId: string): boolean {
    return this.resizeStates.has(markerId);
  }

  setYAxisDragState(markerId: string, state: YAxisDragState) {
    this.yAxisDragStates.set(markerId, state);
  }

  getYAxisDragState(markerId: string): YAxisDragState | undefined {
    return this.yAxisDragStates.get(markerId);
  }

  deleteYAxisDragState(markerId: string) {
    this.yAxisDragStates.delete(markerId);
  }

  hasYAxisDragState(markerId: string): boolean {
    return this.yAxisDragStates.has(markerId);
  }

  setDragState(markerId: string, state: DragState) {
    this.dragStates.set(markerId, state);
  }

  getDragState(markerId: string): DragState | undefined {
    return this.dragStates.get(markerId);
  }

  deleteDragState(markerId: string) {
    this.dragStates.delete(markerId);
  }

  hasDragState(markerId: string): boolean {
    return this.dragStates.has(markerId);
  }

  setMarkerEventHandlers(markerId: string, handlers: MarkerEventHandlers) {
    this.markerEventHandlers.set(markerId, handlers);
  }

  getMarkerEventHandlers(markerId: string): MarkerEventHandlers | undefined {
    return this.markerEventHandlers.get(markerId);
  }

  deleteMarkerEventHandlers(markerId: string) {
    this.markerEventHandlers.delete(markerId);
  }

  setDocumentEventHandlers(markerId: string, handlers: DocumentEventHandlers) {
    this.documentEventHandlers.set(markerId, handlers);
  }

  getDocumentEventHandlers(
    markerId: string,
  ): DocumentEventHandlers | undefined {
    return this.documentEventHandlers.get(markerId);
  }

  deleteDocumentEventHandlers(markerId: string) {
    this.documentEventHandlers.delete(markerId);
  }

  setYAxisDocumentEventHandlers(
    markerId: string,
    handlers: DocumentEventHandlers,
  ) {
    this.yAxisDocumentEventHandlers.set(markerId, handlers);
  }

  getYAxisDocumentEventHandlers(
    markerId: string,
  ): DocumentEventHandlers | undefined {
    return this.yAxisDocumentEventHandlers.get(markerId);
  }

  deleteYAxisDocumentEventHandlers(markerId: string) {
    this.yAxisDocumentEventHandlers.delete(markerId);
  }

  updateMarkerPosition(markerId: string, newPosition: [number, number]) {
    const currentMarkers = store.getState().mapMarkers.markers;
    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === markerId ? { ...marker, position: newPosition } : marker,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));
  }

  updateMarkerRadius(markerId: string, newRadius: number) {
    const currentMarkers = store.getState().mapMarkers.markers;
    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === markerId ? { ...marker, radius: newRadius } : marker,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));

    eventManager.refreshHoverText(markerId);
  }

  updateMarkerAltitude(
    markerId: string,
    newAltitude: number,
    newAltitudeDisplay?: number,
  ) {
    const currentMarkers = store.getState().mapMarkers.markers;
    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === markerId
        ? {
            ...marker,
            altitude: newAltitude,
            altitudeDisplay: newAltitudeDisplay || newAltitude,
          }
        : marker,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));
  }

  batchUpdateMarker(markerId: string, updates: Partial<MapMarker>) {
    const currentMarkers = store.getState().mapMarkers.markers;
    const updatedMarkers = currentMarkers.map((marker) =>
      marker.id === markerId ? { ...marker, ...updates } : marker,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));
  }

  cleanupMarkerState(markerId: string) {
    this.deleteResizeState(markerId);
    this.deleteYAxisDragState(markerId);
    this.deleteDragState(markerId);
    this.deleteMarkerEventHandlers(markerId);
    this.deleteDocumentEventHandlers(markerId);
    this.deleteYAxisDocumentEventHandlers(markerId);
    this.deleteDoubleClickHandler(markerId);
    this.deleteContextMenuHandler(markerId);
    this.deleteTouchEventHandlers(markerId);
    this.deleteYAxisTouchEventHandlers(markerId);
  }

  cleanupAllStates() {
    this.resizeStates.clear();
    this.yAxisDragStates.clear();
    this.dragStates.clear();
    this.markerEventHandlers.clear();
    this.documentEventHandlers.clear();
    this.yAxisDocumentEventHandlers.clear();
    this.doubleClickHandlers.clear();
    this.contextMenuHandlers.clear();
    this.touchEventHandlers.clear();
    this.altitudeTouchEventHandlers.clear();
  }

  isAnyResizeActive(): boolean {
    return Array.from(this.resizeStates.values()).some(
      (state) => state.isActive,
    );
  }

  isAnyYAxisDragActive(): boolean {
    return Array.from(this.yAxisDragStates.values()).some(
      (state) => state.isActive,
    );
  }

  isAnyDragActive(): boolean {
    return Array.from(this.dragStates.values()).some(
      (state) => state.isDragging,
    );
  }

  isAnyInteractionActive(): boolean {
    return (
      this.isAnyResizeActive() ||
      this.isAnyYAxisDragActive() ||
      this.isAnyDragActive()
    );
  }

  getActiveInteractionCount(): number {
    let count = 0;
    if (this.isAnyResizeActive()) count++;
    if (this.isAnyYAxisDragActive()) count++;
    if (this.isAnyDragActive()) count++;
    return count;
  }

  shouldUpdatePosition(lastUpdateTime: number): boolean {
    return Date.now() - lastUpdateTime >= UPDATE_THRESHOLDS.time;
  }

  shouldUpdateValue(
    lastValue: number,
    currentValue: number,
    threshold: number,
  ): boolean {
    return Math.abs(currentValue - lastValue) >= threshold;
  }

  getStateSnapshot() {
    return {
      resizeStates: Object.fromEntries(this.resizeStates),
      yAxisDragStates: Object.fromEntries(this.yAxisDragStates),
      dragStates: Object.fromEntries(this.dragStates),
    };
  }

  restoreStateSnapshot(snapshot: {
    resizeStates: Record<string, ResizeState>;
    yAxisDragStates: Record<string, YAxisDragState>;
    dragStates: Record<string, DragState>;
  }) {
    this.resizeStates = new Map(Object.entries(snapshot.resizeStates || {}));
    this.yAxisDragStates = new Map(
      Object.entries(snapshot.yAxisDragStates || {}),
    );
    this.dragStates = new Map(Object.entries(snapshot.dragStates || {}));
  }

  setDoubleClickHandler(
    markerId: string,
    handler: (e: maplibregl.MapMouseEvent) => void,
  ) {
    this.doubleClickHandlers.set(markerId, handler);
  }

  getDoubleClickHandler(
    markerId: string,
  ): ((e: maplibregl.MapMouseEvent) => void) | undefined {
    return this.doubleClickHandlers.get(markerId);
  }

  deleteDoubleClickHandler(markerId: string) {
    this.doubleClickHandlers.delete(markerId);
  }

  setContextMenuHandler(
    markerId: string,
    handler: (e: maplibregl.MapMouseEvent) => void,
  ) {
    this.contextMenuHandlers.set(markerId, handler);
  }

  getContextMenuHandler(markerId: string) {
    return this.contextMenuHandlers.get(markerId);
  }

  deleteContextMenuHandler(markerId: string) {
    this.contextMenuHandlers.delete(markerId);
  }

  setTouchEventHandlers(markerId: string, handlers: TouchEventHandlers) {
    this.touchEventHandlers.set(markerId, handlers);
  }

  getTouchEventHandlers(markerId: string): TouchEventHandlers | undefined {
    return this.touchEventHandlers.get(markerId);
  }

  deleteTouchEventHandlers(markerId: string) {
    this.touchEventHandlers.delete(markerId);
  }

  setYAxisTouchEventHandlers(
    markerId: string,
    handlers: AltitudeTouchEventHandlers,
  ) {
    this.altitudeTouchEventHandlers.set(markerId, handlers);
  }

  getYAxisTouchEventHandlers(
    markerId: string,
  ): AltitudeTouchEventHandlers | undefined {
    return this.altitudeTouchEventHandlers.get(markerId);
  }

  deleteYAxisTouchEventHandlers(markerId: string) {
    this.altitudeTouchEventHandlers.delete(markerId);
  }

  setShadowLayerHandlers(
    markerId: string,
    handlers: { mousedown: (event: maplibregl.MapMouseEvent) => void },
  ) {
    this.shadowLayerHandlers.set(markerId, handlers);
  }

  getShadowLayerHandlers(
    markerId: string,
  ): { mousedown: (event: maplibregl.MapMouseEvent) => void } | undefined {
    return this.shadowLayerHandlers.get(markerId);
  }

  deleteShadowLayerHandlers(markerId: string) {
    this.shadowLayerHandlers.delete(markerId);
  }

  setOuterTransparentEventHandlers(
    markerId: string,
    handlers: {
      doubleClickHandler: (e: maplibregl.MapMouseEvent) => void;
      mouseDownHandler: (e: maplibregl.MapMouseEvent) => void;
      mouseEnterHandler: () => void;
      mouseLeaveHandler: () => void;
    },
  ) {
    this.outerTransparentEventHandlers.set(markerId, handlers);
  }

  getOuterTransparentEventHandlers(markerId: string):
    | {
        doubleClickHandler: (e: maplibregl.MapMouseEvent) => void;
        mouseDownHandler: (e: maplibregl.MapMouseEvent) => void;
        mouseEnterHandler: () => void;
        mouseLeaveHandler: () => void;
      }
    | undefined {
    return this.outerTransparentEventHandlers.get(markerId);
  }

  deleteOuterTransparentEventHandlers(markerId: string) {
    this.outerTransparentEventHandlers.delete(markerId);
  }

  setResizeWheelHandler(
    markerId: string,
    handler: (event: WheelEvent) => void,
  ) {
    this.resizeWheelHandlers.set(markerId, handler);
  }

  getResizeWheelHandler(
    markerId: string,
  ): ((event: WheelEvent) => void) | undefined {
    return this.resizeWheelHandlers.get(markerId);
  }

  deleteResizeWheelHandler(markerId: string) {
    this.resizeWheelHandlers.delete(markerId);
  }

  setResizeKeyboardHandler(
    markerId: string,
    handler: (event: KeyboardEvent) => void,
  ) {
    this.resizeKeyboardHandlers.set(markerId, handler);
  }

  getResizeKeyboardHandler(
    markerId: string,
  ): ((event: KeyboardEvent) => void) | undefined {
    return this.resizeKeyboardHandlers.get(markerId);
  }

  deleteResizeKeyboardHandler(markerId: string) {
    this.resizeKeyboardHandlers.delete(markerId);
  }

  setAltitudeKeyboardHandler(
    markerId: string,
    handler: (event: KeyboardEvent) => void,
  ) {
    this.altitudeKeyboardHandlers.set(markerId, handler);
  }

  getAltitudeKeyboardHandler(
    markerId: string,
  ): ((event: KeyboardEvent) => void) | undefined {
    return this.altitudeKeyboardHandlers.get(markerId);
  }

  deleteAltitudeKeyboardHandler(markerId: string) {
    this.altitudeKeyboardHandlers.delete(markerId);
  }

  setGlobalDragCleanupHandlers(
    markerId: string,
    handlers: {
      windowBlur: () => void;
      mouseLeave: () => void;
    },
  ) {
    this.globalDragCleanupHandlers.set(markerId, handlers);
  }

  getGlobalDragCleanupHandlers(markerId: string):
    | {
        windowBlur: () => void;
        mouseLeave: () => void;
      }
    | undefined {
    return this.globalDragCleanupHandlers.get(markerId);
  }

  deleteGlobalDragCleanupHandlers(markerId: string) {
    this.globalDragCleanupHandlers.delete(markerId);
  }
}

export const stateManager = new StateManager();
