import React, { useRef, useEffect } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../../../store";
import { getStoreData } from "./animation/utils/storeDataGetter";
import {
  FRAME_INTERVAL,
  DETECTION_FRAME_INTERVAL,
} from "./animation/constants";
import { createAgentAnimationProcessor } from "./animation/processors/agentAnimationProcessor";
import { createDetectionAnimationProcessor } from "./animation/processors/detectionAnimationProcessor";
import type { DetectionIconMapTransformPayload } from "./animation/types";
import { createVisnavAnimationProcessor } from "./animation/processors/visnavAnimationProcessor";

interface DeckGLAnimationEngineProps {
  onPositionUpdate: (agentId: string, position: [number, number]) => void;
  onYawUpdate: (agentId: string, yaw: number) => void;
  onDetectionPositionUpdate: (
    detectionId: string,
    position: [number, number],
    extrapolationOpacity?: number,
  ) => void;
  onDetectionIconMapTransform: (
    detectionId: string,
    transform: DetectionIconMapTransformPayload,
  ) => void;
  onVisnavPositionUpdate?: (
    agentId: string,
    position: [number, number],
  ) => void;
  onVisnavYawUpdate?: (agentId: string, yaw: number) => void;
}

const DeckGLAnimationEngine: React.FC<DeckGLAnimationEngineProps> = ({
  onPositionUpdate,
  onYawUpdate,
  onDetectionPositionUpdate,
  onDetectionIconMapTransform,
  onVisnavPositionUpdate,
  onVisnavYawUpdate,
}) => {
  const animationFrameRef = useRef<number | null>(null);
  const lastUpdateTime = useRef<number>(0);
  const detectionAnimationFrameRef = useRef<number | null>(null);
  const lastDetectionUpdateTime = useRef<number>(0);

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );
  const agentYaws = useSelector(
    (state: RootState) => state.swarmData.agentYaws,
  );
  const lastUpdateSource = useSelector(
    (state: RootState) => state.swarmData.lastUpdateSource,
  );

  const agentProcessor = createAgentAnimationProcessor(
    { onPositionUpdate, onYawUpdate },
    getStoreData,
  );

  const detectionProcessor = createDetectionAnimationProcessor(
    { onDetectionPositionUpdate, onDetectionIconMapTransform },
    getStoreData,
  );

  const visnavProcessor =
    onVisnavPositionUpdate && onVisnavYawUpdate
      ? createVisnavAnimationProcessor(
          { onVisnavPositionUpdate, onVisnavYawUpdate },
          getStoreData,
        )
      : null;

  const agentAnimationLoop = () => {
    const now = Date.now();

    if (now - lastUpdateTime.current >= FRAME_INTERVAL) {
      agentProcessor.processAgents();
      if (visnavProcessor) {
        visnavProcessor.processVisnav();
      }
      lastUpdateTime.current = now;
    }

    animationFrameRef.current = requestAnimationFrame(agentAnimationLoop);
  };

  const detectionAnimationLoop = () => {
    const now = Date.now();

    if (now - lastDetectionUpdateTime.current >= DETECTION_FRAME_INTERVAL) {
      detectionProcessor.processDetections();
      lastDetectionUpdateTime.current = now;
    }

    detectionAnimationFrameRef.current = requestAnimationFrame(
      detectionAnimationLoop,
    );
  };

  useEffect(() => {
    agentAnimationLoop();
    detectionAnimationLoop();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (detectionAnimationFrameRef.current) {
        cancelAnimationFrame(detectionAnimationFrameRef.current);
      }
      agentProcessor.cleanup();
      detectionProcessor.cleanup();
      if (visnavProcessor) {
        visnavProcessor.cleanup();
      }
    };
  }, []);

  useEffect(() => {}, [agentsData, agentYaws, lastUpdateSource]);

  return null;
};

export default DeckGLAnimationEngine;
