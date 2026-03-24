import { useState, useCallback } from "react";
import type { DetectionIconMapTransform } from "../deckgl/layers/detection/detectionIconAngle";

export interface UseAnimationStateReturn {
  animatedPositions: Record<string, [number, number]>;
  effectiveYaws: Record<string, number>;
  animatedDetectionPositions: Record<string, [number, number]>;
  detectionIconMapTransforms: Record<string, DetectionIconMapTransform>;
  detectionExtrapolationOpacity: Record<string, number>;
  animatedVisnavPositions: Record<string, [number, number]>;
  effectiveVisnavYaws: Record<string, number>;
  handlePositionUpdate: (agentId: string, position: [number, number]) => void;
  handleYawUpdate: (agentId: string, yaw: number) => void;
  handleVisnavPositionUpdate: (
    agentId: string,
    position: [number, number],
  ) => void;
  handleVisnavYawUpdate: (agentId: string, yaw: number) => void;
  handleDetectionPositionUpdate: (
    detectionId: string,
    position: [number, number],
    extrapolationOpacity?: number,
  ) => void;
  handleDetectionIconMapTransform: (
    detectionId: string,
    transform: DetectionIconMapTransform,
  ) => void;
}

export const useAnimationState = (): UseAnimationStateReturn => {
  const [animatedPositions, setAnimatedPositions] = useState<
    Record<string, [number, number]>
  >({});
  const [effectiveYaws, setEffectiveYaws] = useState<Record<string, number>>(
    {},
  );
  const [animatedDetectionPositions, setAnimatedDetectionPositions] = useState<
    Record<string, [number, number]>
  >({});
  const [detectionIconMapTransforms, setDetectionIconMapTransforms] = useState<
    Record<string, DetectionIconMapTransform>
  >({});
  const [detectionExtrapolationOpacity, setDetectionExtrapolationOpacity] =
    useState<Record<string, number>>({});
  const [animatedVisnavPositions, setAnimatedVisnavPositions] = useState<
    Record<string, [number, number]>
  >({});
  const [effectiveVisnavYaws, setEffectiveVisnavYaws] = useState<
    Record<string, number>
  >({});

  const handlePositionUpdate = useCallback(
    (agentId: string, position: [number, number]) => {
      setAnimatedPositions((prev) => ({
        ...prev,
        [agentId]: position,
      }));
    },
    [],
  );

  const handleYawUpdate = useCallback((agentId: string, yaw: number) => {
    setEffectiveYaws((prev) => ({
      ...prev,
      [agentId]: yaw,
    }));
  }, []);

  const handleVisnavPositionUpdate = useCallback(
    (agentId: string, position: [number, number]) => {
      setAnimatedVisnavPositions((prev) => ({
        ...prev,
        [agentId]: position,
      }));
    },
    [],
  );

  const handleVisnavYawUpdate = useCallback((agentId: string, yaw: number) => {
    setEffectiveVisnavYaws((prev) => ({
      ...prev,
      [agentId]: yaw,
    }));
  }, []);

  const handleDetectionPositionUpdate = useCallback(
    (
      detectionId: string,
      position: [number, number],
      extrapolationOpacity?: number,
    ) => {
      setAnimatedDetectionPositions((prev) => ({
        ...prev,
        [detectionId]: position,
      }));

      if (extrapolationOpacity !== undefined) {
        setDetectionExtrapolationOpacity((prev) => ({
          ...prev,
          [detectionId]: extrapolationOpacity,
        }));
      }
    },
    [],
  );

  const handleDetectionIconMapTransform = useCallback(
    (detectionId: string, transform: DetectionIconMapTransform) => {
      setDetectionIconMapTransforms((prev) => ({
        ...prev,
        [detectionId]: transform,
      }));
    },
    [],
  );

  return {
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
  };
};
