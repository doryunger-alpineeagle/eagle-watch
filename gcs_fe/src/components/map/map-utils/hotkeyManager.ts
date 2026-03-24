import { store } from "../../../store";
import {
  updateMapMarkers,
  setLatestEditedMarker,
  updateMarkerScanning,
} from "../../../store/mapMarkersSlice";
import { setAppState } from "../../../store/appDataSlice";
import { destination } from "@turf/turf";
import { stateManager } from "./mapMarkers/managers/stateManager";
import { resizeInteraction } from "./mapMarkers/interactions/resizeInteraction";
import { altitudeInteraction } from "./mapMarkers/interactions/altitudeInteraction";
import { intersectionDetectionService } from "../../../services/intersectionDetectionService";
import { dataUtils } from "../../../utils/dataUtils";

export class HotkeyManager {
  private mapRef: maplibregl.Map | null = null;
  private lastEnterTimeRef: { current: number } = { current: 0 };
  private lastNKeyPress: number = 0;
  private lastWKeyPress: number = 0;
  private radiusEditTimerRef: { current: NodeJS.Timeout | null } = {
    current: null,
  };
  private altitudeEditTimerRef: { current: NodeJS.Timeout | null } = {
    current: null,
  };

  private readonly DOUBLE_ENTER_DELAY = 500;
  private readonly DOUBLE_N_DELAY = 300;
  private readonly DOUBLE_W_DELAY = 300;
  private readonly RADIUS_EDIT_TIMEOUT = 2000;
  private readonly ALTITUDE_EDIT_TIMEOUT = 2000;

  setMapRef(mapRef: maplibregl.Map) {
    this.mapRef = mapRef;
  }

  setDefaultLatestEditedMarker() {
    const currentState = store.getState().mapMarkers;
    const currentMarkers = currentState.markers;
    const latestEditedMarkerId = currentState.latestEditedMarker;

    if (!latestEditedMarkerId && currentMarkers.length > 0) {
      const lastMarker = currentMarkers[currentMarkers.length - 1];
      store.dispatch(setLatestEditedMarker(lastMarker.id));
    }
  }

  private startRadiusEditTimer() {
    if (this.radiusEditTimerRef.current) {
      clearTimeout(this.radiusEditTimerRef.current);
    }

    this.radiusEditTimerRef.current = setTimeout(() => {
      const latestEditedMarkerId =
        store.getState().mapMarkers.latestEditedMarker;
      if (latestEditedMarkerId) {
        resizeInteraction.exitResizeMode(latestEditedMarkerId);
      }
    }, this.RADIUS_EDIT_TIMEOUT);
  }

  private clearRadiusEditTimer() {
    if (this.radiusEditTimerRef.current) {
      clearTimeout(this.radiusEditTimerRef.current);
      this.radiusEditTimerRef.current = null;
    }
  }

  private startAltitudeEditTimer() {
    if (this.altitudeEditTimerRef.current) {
      clearTimeout(this.altitudeEditTimerRef.current);
    }

    this.altitudeEditTimerRef.current = setTimeout(() => {
      const latestEditedMarkerId =
        store.getState().mapMarkers.latestEditedMarker;
      if (latestEditedMarkerId) {
        altitudeInteraction.exitAltitudeMode(latestEditedMarkerId);
      }
    }, this.ALTITUDE_EDIT_TIMEOUT);
  }

  private clearAltitudeEditTimer() {
    if (this.altitudeEditTimerRef.current) {
      clearTimeout(this.altitudeEditTimerRef.current);
      this.altitudeEditTimerRef.current = null;
    }
  }

  private async handleDoubleEnterScanToggle() {
    const currentState = store.getState().mapMarkers;
    const currentMarkers = currentState.markers;
    const currentScanningMarker = currentState.scanningMarker;
    const latestEditedMarkerId = currentState.latestEditedMarker;

    let targetMarkerId = latestEditedMarkerId;
    if (!targetMarkerId && currentMarkers.length > 0) {
      targetMarkerId = currentMarkers[currentMarkers.length - 1].id;
    }

    if (!targetMarkerId) return;

    const targetMarker = currentMarkers.find((m) => m.id === targetMarkerId);

    if (targetMarker) {
      const isCurrentlyScanning = currentScanningMarker === targetMarker.id;

      if (isCurrentlyScanning) {
        store.dispatch(
          updateMarkerScanning({
            markerId: targetMarker.id,
            scanning: false,
          }),
        );
      } else {
        store.dispatch(
          updateMarkerScanning({
            markerId: targetMarker.id,
            scanning: true,
          }),
        );
      }
    }
  }

  private async handleDoubleNToggleDetectionPopup() {
    const currentState = store.getState().appData.appState;
    const isPopupOpen = currentState.isOpenPopUp;
    const currentSelectedDetection = currentState.selectedDetection;

    if (isPopupOpen && currentSelectedDetection) {
      store.dispatch(
        setAppState({
          selectedDetection: null,
          isOpenPopUp: false,
        }),
      );
    } else {
      const swarmDetections = store.getState().swarmData.swarmDetections;
      const detectionIds = Object.keys(swarmDetections);

      if (detectionIds.length > 0) {
        let mostRecentDetectionId =
          intersectionDetectionService.getMostRecentlyOverlappedDetection();

        if (!mostRecentDetectionId) {
          mostRecentDetectionId =
            intersectionDetectionService.getMostRecentPickableDetection();
        }

        if (mostRecentDetectionId) {
          store.dispatch(
            setAppState({
              selectedDetection: mostRecentDetectionId,
              isOpenPopUp: true,
            }),
          );
        }
      }
    }
  }

  private async handleShiftDScanToggle() {
    const swarmDetections = store.getState().swarmData.swarmDetections;
    const detectionIds = Object.keys(swarmDetections);
    const currentScanningMarker = store.getState().mapMarkers.scanningMarker;

    if (detectionIds.length === 0) {
      return;
    }

    let mostRecentDetectionId =
      intersectionDetectionService.getMostRecentlyOverlappedDetection();

    if (!mostRecentDetectionId) {
      mostRecentDetectionId =
        intersectionDetectionService.getMostRecentPickableDetection();
    }

    if (!mostRecentDetectionId) {
      return;
    }

    const detectionMarkerId = `detection-${mostRecentDetectionId}`;
    const isCurrentlyScanning = currentScanningMarker === detectionMarkerId;

    store.dispatch(
      updateMarkerScanning({
        markerId: detectionMarkerId,
        scanning: !isCurrentlyScanning,
      }),
    );
  }

  private async handleShiftRRemoveAllDetections() {
    dataUtils.removeAllDetections();
  }

  private async handleCtrlArrowKeys(event: KeyboardEvent) {
    const latestEditedMarkerId = store.getState().mapMarkers.latestEditedMarker;
    if (!latestEditedMarkerId) return;

    event.preventDefault();

    const currentMarkers = store.getState().mapMarkers.markers;
    const latestMarker = currentMarkers.find(
      (m) => m.id === latestEditedMarkerId,
    );
    if (!latestMarker) return;

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const resizeState = stateManager.getResizeState(latestEditedMarkerId);
      if (!resizeState?.isActive) {
        resizeInteraction.enterResizeMode(latestEditedMarkerId);
      }

      const radiusChange = event.key === "ArrowRight" ? 10 : -10;
      const currentRadius = latestMarker.radius || 150;
      const newRadius = Math.max(
        50,
        Math.min(1000, currentRadius + radiusChange),
      );

      const updatedMarkers = currentMarkers.map((m) =>
        m.id === latestEditedMarkerId ? { ...m, radius: newRadius } : m,
      );
      store.dispatch(updateMapMarkers(updatedMarkers));
      store.dispatch(setLatestEditedMarker(latestEditedMarkerId));

      this.startRadiusEditTimer();
    }

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const yAxisDragState =
        stateManager.getYAxisDragState(latestEditedMarkerId);
      if (!yAxisDragState) {
        altitudeInteraction.enterAltitudeMode(latestEditedMarkerId);
      }

      const altitudeChange = event.key === "ArrowUp" ? 5 : -5;
      const currentAltitude = latestMarker.altitude || 0;
      const newAltitude = Math.max(
        0,
        Math.min(1000, currentAltitude + altitudeChange),
      );

      const updatedMarkers = currentMarkers.map((m) =>
        m.id === latestEditedMarkerId ? { ...m, altitude: newAltitude } : m,
      );
      store.dispatch(updateMapMarkers(updatedMarkers));
      store.dispatch(setLatestEditedMarker(latestEditedMarkerId));

      this.startAltitudeEditTimer();
    }
  }

  private async handleShiftArrowKeys(event: KeyboardEvent) {
    const latestEditedMarkerId = store.getState().mapMarkers.latestEditedMarker;
    if (!latestEditedMarkerId) return;

    event.preventDefault();

    const currentMarkers = store.getState().mapMarkers.markers;
    const latestMarker = currentMarkers.find(
      (m) => m.id === latestEditedMarkerId,
    );
    if (!latestMarker) return;

    const moveDistance = 70;
    const currentPosition = latestMarker.position;

    const fromPoint = [currentPosition[0], currentPosition[1]] as [
      number,
      number,
    ];

    let targetBearing: number;
    switch (event.key) {
      case "ArrowUp":
        targetBearing = 0;
        break;
      case "ArrowDown":
        targetBearing = 180;
        break;
      case "ArrowRight":
        targetBearing = 90;
        break;
      case "ArrowLeft":
        targetBearing = 270;
        break;
      default:
        return;
    }

    const newPoint = destination(fromPoint, moveDistance, targetBearing, {
      units: "meters",
    });
    const newPosition: [number, number] = [
      newPoint.geometry.coordinates[0],
      newPoint.geometry.coordinates[1],
    ];

    const updatedMarkers = currentMarkers.map((m) =>
      m.id === latestEditedMarkerId ? { ...m, position: newPosition } : m,
    );
    store.dispatch(updateMapMarkers(updatedMarkers));
    store.dispatch(setLatestEditedMarker(latestEditedMarkerId));

    const { dragInteraction } = await import(
      "./mapMarkers/interactions/dragInteraction"
    );
    dragInteraction.updateMarkerLayers(latestEditedMarkerId, newPosition);
  }

  private async handleEnterKey(event: KeyboardEvent) {
    const latestEditedMarkerId = store.getState().mapMarkers.latestEditedMarker;

    if (event.key === "Enter" && latestEditedMarkerId) {
      const resizeState = stateManager.getResizeState(latestEditedMarkerId);
      if (resizeState?.isActive) {
        event.preventDefault();
        resizeInteraction.exitResizeMode(latestEditedMarkerId);
        this.clearRadiusEditTimer();
        return;
      }

      const yAxisDragState =
        stateManager.getYAxisDragState(latestEditedMarkerId);
      if (yAxisDragState) {
        event.preventDefault();
        altitudeInteraction.exitAltitudeMode(latestEditedMarkerId);
        this.clearAltitudeEditTimer();
        return;
      }
    }
  }

  private async handleDoubleWToggleSwarmManagement() {
    const currentState = store.getState().appData.appState;
    const isToggled = currentState.swarmManagementToggled;

    store.dispatch(
      setAppState({
        swarmManagementToggled: !isToggled,
      }),
    );
  }

  async handleKeyDown(event: KeyboardEvent) {
    const useHotKeys = store.getState().featureFlags.useHotKeys;

    if (event.key.toLowerCase() === "d" && !event.shiftKey && useHotKeys) {
      event.preventDefault();

      const currentTime = Date.now();

      if (currentTime - this.lastNKeyPress < this.DOUBLE_N_DELAY) {
        await this.handleDoubleNToggleDetectionPopup();
        this.lastNKeyPress = 0;
      } else {
        this.lastNKeyPress = currentTime;
      }
      return;
    }

    if (event.key.toLowerCase() === "w" && !event.shiftKey && useHotKeys) {
      event.preventDefault();

      const currentTime = Date.now();

      if (currentTime - this.lastWKeyPress < this.DOUBLE_W_DELAY) {
        await this.handleDoubleWToggleSwarmManagement();
        this.lastWKeyPress = 0;
      } else {
        this.lastWKeyPress = currentTime;
      }
      return;
    }

    if (event.key === "Enter") {
      const currentTime = Date.now();
      const timeDiff = currentTime - this.lastEnterTimeRef.current;

      if (timeDiff <= this.DOUBLE_ENTER_DELAY) {
        await this.handleDoubleEnterScanToggle();
        this.lastEnterTimeRef.current = 0;
      } else {
        this.lastEnterTimeRef.current = currentTime;
      }
      return;
    }

    if (
      event.ctrlKey &&
      (event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "ArrowUp" ||
        event.key === "ArrowDown")
    ) {
      await this.handleCtrlArrowKeys(event);
      return;
    }

    if (
      event.shiftKey &&
      (event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight")
    ) {
      await this.handleShiftArrowKeys(event);
      return;
    }

    if (event.shiftKey && event.key.toLowerCase() === "d" && useHotKeys) {
      event.preventDefault();
      await this.handleShiftDScanToggle();
      return;
    }

    if (event.shiftKey && event.key.toLowerCase() === "r" && useHotKeys) {
      event.preventDefault();
      await this.handleShiftRRemoveAllDetections();
      return;
    }

    await this.handleEnterKey(event);
  }

  cleanup() {
    this.clearRadiusEditTimer();
    this.clearAltitudeEditTimer();
  }
}

export const hotkeyManager = new HotkeyManager();
