import { store } from "../store";
import { updateOverlappedDetections } from "../store/mapMarkersSlice";
import { updateDetectionClusters } from "../store/swarmStoreSlice";
import {
  getAllMarkerDetectionIntersections,
  CircleIntersection,
  findDetectionClusters,
} from "../utils/geometryUtils";

class IntersectionDetectionService {
  private isActive = false;
  private updateInterval: NodeJS.Timeout | null = null;
  private readonly UPDATE_FREQUENCY_MS = 1000;

  start(): void {
    if (this.isActive) {
      return;
    }

    this.isActive = true;
    this.updateIntersections();

    this.updateInterval = setInterval(() => {
      this.updateIntersections();
    }, this.UPDATE_FREQUENCY_MS);
  }

  stop(): void {
    if (!this.isActive) {
      return;
    }

    this.isActive = false;

    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }
  }

  private updateIntersections(): void {
    const state = store.getState();
    const markers = state.mapMarkers.markers;
    const detections = state.swarmData.swarmDetections;

    if (!markers || markers.length === 0 || !detections) {
      store.dispatch(updateOverlappedDetections([]));
    } else {
      const intersections = getAllMarkerDetectionIntersections(
        markers,
        detections,
      );
      store.dispatch(updateOverlappedDetections(intersections));
    }

    this.updateDetectionClusters();
  }

  private updateDetectionClusters(): void {
    const state = store.getState();
    const useClusterPopup = state.featureFlags.useDetectionClusterPopup;

    if (!useClusterPopup) {
      const currentClusters = state.swarmData.detectionClusters;
      if (currentClusters.length > 0) {
        store.dispatch(updateDetectionClusters([]));
      }
      return;
    }

    const detections = state.swarmData.swarmDetections;
    if (!detections || Object.keys(detections).length < 2) {
      const currentClusters = state.swarmData.detectionClusters;
      if (currentClusters.length > 0) {
        store.dispatch(updateDetectionClusters([]));
      }
      return;
    }

    const ringRadius = parseInt(
      process.env.REACT_APP_DETECTION_RING_RADIUS || "150",
      10,
    );
    const clusters = findDetectionClusters(detections, ringRadius);
    store.dispatch(updateDetectionClusters(clusters));
  }

  updateIntersectionsImmediately(): void {
    this.updateIntersections();
  }

  isDetectionOverlapped(detectionId: string): boolean {
    const state = store.getState();
    const overlappedDetections = state.mapMarkers.overlappedDetections;

    return overlappedDetections.some(
      (intersection) => intersection.detectionId === detectionId,
    );
  }

  getOverlappedDetections(): CircleIntersection[] {
    const state = store.getState();
    return state.mapMarkers.overlappedDetections;
  }

  getOverlappedDetectionsForMarker(markerId: string): CircleIntersection[] {
    const state = store.getState();
    return state.mapMarkers.overlappedDetections.filter(
      (intersection) => intersection.markerId === markerId,
    );
  }

  getOverlappedMarkersForDetection(detectionId: string): CircleIntersection[] {
    const state = store.getState();
    return state.mapMarkers.overlappedDetections.filter(
      (intersection) => intersection.detectionId === detectionId,
    );
  }

  getMostRecentlyOverlappedDetection(): string | null {
    const state = store.getState();
    const overlappedDetections = state.mapMarkers.overlappedDetections;

    if (overlappedDetections.length === 0) {
      return null;
    }

    const uniqueDetectionIds = [
      ...new Set(overlappedDetections.map((i) => i.detectionId)),
    ];

    const swarmDetections = state.swarmData.swarmDetections;
    let mostRecentDetectionId = uniqueDetectionIds[0];
    let newestTimestamp = 0;

    uniqueDetectionIds.forEach((detectionId) => {
      const detection = swarmDetections[detectionId];
      if (detection) {
        const timestamp =
          detection.first_detected || detection.creation_timestamp || 0;
        if (timestamp > newestTimestamp) {
          newestTimestamp = timestamp;
          mostRecentDetectionId = detectionId;
        }
      }
    });

    return mostRecentDetectionId;
  }

  getMostRecentPickableDetection(): string | null {
    const state = store.getState();
    const swarmDetections = state.swarmData.swarmDetections;
    const detectionIds = Object.keys(swarmDetections);

    const pickableDetectionIds = detectionIds.filter(
      (detectionId) => !this.isDetectionOverlapped(detectionId),
    );

    if (pickableDetectionIds.length === 0) {
      return null;
    }

    let mostRecentDetectionId = pickableDetectionIds[0];
    let newestTimestamp = 0;

    pickableDetectionIds.forEach((detectionId) => {
      const detection = swarmDetections[detectionId];
      if (detection) {
        const timestamp =
          detection.first_detected || detection.creation_timestamp || 0;
        if (timestamp > newestTimestamp) {
          newestTimestamp = timestamp;
          mostRecentDetectionId = detectionId;
        }
      }
    });

    return mostRecentDetectionId;
  }
}

export const intersectionDetectionService = new IntersectionDetectionService();
