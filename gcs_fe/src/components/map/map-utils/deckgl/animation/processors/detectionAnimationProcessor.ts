import { useRef } from "react";
import {
  DetectionAnimationCallbacks,
  DetectionAnimationProcessor,
  StoreData,
} from "../types";
import { DETECTION_SMOOTHING_FACTOR } from "../constants";
import {
  getAdaptiveYawSmoothingFactor,
  normalizeAngle,
} from "../utils/animationHelpers";
import { getDetectionIconMapTransform } from "../../layers/detection/detectionIconAngle";

export const createDetectionAnimationProcessor = (
  callbacks: DetectionAnimationCallbacks,
  getStoreData: () => StoreData,
): DetectionAnimationProcessor => {
  const smoothedDetectionPositions = useRef<Record<string, [number, number]>>(
    {},
  );
  const lastKnownDetectionPositions = useRef<Record<string, [number, number]>>(
    {},
  );
  const lastSmoothedGeographicHeading = useRef<Record<string, number>>({});

  const processDetections = () => {
    const storeData = getStoreData();

    if (
      !storeData.swarmDetections ||
      Object.keys(storeData.swarmDetections).length === 0
    ) {
      lastKnownDetectionPositions.current = {};
      smoothedDetectionPositions.current = {};
      lastSmoothedGeographicHeading.current = {};
      return;
    }

    const currentDetectionIds = Object.keys(storeData.swarmDetections);
    Object.keys(lastKnownDetectionPositions.current).forEach((detectionId) => {
      if (!currentDetectionIds.includes(detectionId)) {
        delete lastKnownDetectionPositions.current[detectionId];
        delete smoothedDetectionPositions.current[detectionId];
        delete lastSmoothedGeographicHeading.current[detectionId];
      }
    });

    Object.entries(storeData.swarmDetections).forEach(
      ([detectionId, detection]) => {
        if (
          !detection ||
          typeof detection !== "object" ||
          !("longitude" in detection) ||
          !("latitude" in detection)
        ) {
          return;
        }

        const detectionData = detection as {
          longitude: number;
          latitude: number;
          heading?: number;
          potentially_stale?: boolean;
          source?: string;
          object_class?: string;
        };

        if (
          typeof detectionData.longitude !== "number" ||
          typeof detectionData.latitude !== "number" ||
          Number.isNaN(detectionData.longitude) ||
          Number.isNaN(detectionData.latitude)
        ) {
          return;
        }

        const currentPosition: [number, number] = [
          detectionData.longitude,
          detectionData.latitude,
        ];
        const lastKnownPosition =
          lastKnownDetectionPositions.current[detectionId];
        const lastSmoothedPosition =
          smoothedDetectionPositions.current[detectionId] || lastKnownPosition;
        let smoothedPosition: [number, number];
        if (lastSmoothedPosition) {
          const deltaLon = currentPosition[0] - lastSmoothedPosition[0];
          const deltaLat = currentPosition[1] - lastSmoothedPosition[1];
          const distance = Math.sqrt(deltaLon * deltaLon + deltaLat * deltaLat);
          if (distance > 0.00001) {
            smoothedPosition = [
              lastSmoothedPosition[0] + deltaLon * DETECTION_SMOOTHING_FACTOR,
              lastSmoothedPosition[1] + deltaLat * DETECTION_SMOOTHING_FACTOR,
            ];
          } else {
            smoothedPosition = currentPosition;
          }
        } else {
          smoothedPosition = currentPosition;
        }

        smoothedDetectionPositions.current[detectionId] = smoothedPosition;
        lastKnownDetectionPositions.current[detectionId] = currentPosition;

        const opacity = detectionData.potentially_stale ? 0.6 : 1.0;
        callbacks.onDetectionPositionUpdate(
          detectionId,
          smoothedPosition,
          opacity,
        );

        const rawHeading = detectionData.heading ?? 0;
        const currentGeographicHeading = Number.isFinite(rawHeading)
          ? normalizeAngle(rawHeading)
          : 0;
        let smoothedGeographic = currentGeographicHeading;
        const prevGeographic =
          lastSmoothedGeographicHeading.current[detectionId];

        if (prevGeographic !== undefined) {
          let angleDifference = currentGeographicHeading - prevGeographic;

          while (angleDifference > 180) angleDifference -= 360;
          while (angleDifference < -180) angleDifference += 360;

          const adaptiveSmoothingFactor =
            getAdaptiveYawSmoothingFactor(angleDifference);
          smoothedGeographic = normalizeAngle(
            prevGeographic + angleDifference * adaptiveSmoothingFactor,
          );
        }

        lastSmoothedGeographicHeading.current[detectionId] = smoothedGeographic;

        const objectClass = detectionData.object_class ?? "drone";
        const source = detectionData.source ?? "sentinel";
        const mapTransform = getDetectionIconMapTransform(
          objectClass,
          smoothedGeographic,
          source,
        );

        callbacks.onDetectionIconMapTransform(detectionId, mapTransform);
      },
    );
  };

  const cleanup = () => {
    smoothedDetectionPositions.current = {};
    lastKnownDetectionPositions.current = {};
    lastSmoothedGeographicHeading.current = {};
  };

  return {
    processDetections,
    cleanup,
  };
};
