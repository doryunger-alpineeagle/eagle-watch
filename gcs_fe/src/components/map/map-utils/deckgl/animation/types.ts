export interface AnimationCallbacks {
  onPositionUpdate: (agentId: string, position: [number, number]) => void;
  onYawUpdate: (agentId: string, yaw: number) => void;
}

import type { DetectionIconMapTransform } from "../layers/detection/detectionIconAngle";

export type DetectionIconMapTransformPayload = DetectionIconMapTransform;

export interface DetectionAnimationCallbacks {
  onDetectionPositionUpdate: (
    detectionId: string,
    position: [number, number],
    extrapolationOpacity?: number,
  ) => void;
  onDetectionIconMapTransform: (
    detectionId: string,
    transform: DetectionIconMapTransformPayload,
  ) => void;
}

export interface VisnavAnimationCallbacks {
  onVisnavPositionUpdate: (agentId: string, position: [number, number]) => void;
  onVisnavYawUpdate: (agentId: string, yaw: number) => void;
}

export interface StoreData {
  agentsData: Record<string, unknown>;
  swarmAgents: string[];
  activeNodes: string[];
  swarmDetections: Record<string, unknown>;
  offlineAgents: string[];
  agentYaws: Record<string, number>;
  lastUpdateSource: string | null;
}

export interface AgentAnimationProcessor {
  processAgents: () => void;
  cleanup: () => void;
}

export interface DetectionAnimationProcessor {
  processDetections: () => void;
  cleanup: () => void;
}

export interface VisnavAnimationProcessor {
  processVisnav: () => void;
  cleanup: () => void;
}
