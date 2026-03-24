import { useRef } from "react";
import type { SwarmAgentsDataType } from "../../../../../../types";
import {
  AnimationCallbacks,
  AgentAnimationProcessor,
  StoreData,
} from "../types";
import {
  DEVIATION_LOG_THRESHOLD,
  POSITION_SMOOTHING_FACTOR,
} from "../constants";
import {
  getAdaptiveYawSmoothingFactor,
  normalizeAngleDifference,
  normalizeAngle,
  calculateDistanceInMeters,
} from "../utils/animationHelpers";

export const createAgentAnimationProcessor = (
  callbacks: AnimationCallbacks,
  getStoreData: () => StoreData,
): AgentAnimationProcessor => {
  const animatedPositions = useRef<Record<string, [number, number]>>({});
  const lastDeviationLog = useRef<Record<string, number>>({});
  const deviationValues = useRef<Record<string, number>>({});
  const smoothedPositions = useRef<Record<string, [number, number]>>({});
  const lastEffectiveYaw = useRef<Record<string, number>>({});
  const targetYaw = useRef<Record<string, number>>({});
  const yawVelocity = useRef<Record<string, number>>({});
  const usingBearing = useRef<Record<string, boolean>>({});

  const processAgents = () => {
    const now = Date.now();
    const storeData = getStoreData();

    if (!storeData.activeNodes || storeData.activeNodes.length === 0) {
      return;
    }

    if (
      !storeData.agentsData ||
      Object.keys(storeData.agentsData).length === 0
    ) {
      return;
    }

    storeData.activeNodes.forEach((agentId) => {
      const agentData = storeData.agentsData[agentId] as SwarmAgentsDataType;

      if (!agentData || typeof agentData !== "object") {
        return;
      }

      const globalPosition = agentData.global_position as {
        lat: number;
        lon: number;
        alt?: number;
        creation_timestamp?: number;
        timestamp?: number;
      };

      if (
        !globalPosition ||
        typeof globalPosition.lat !== "number" ||
        typeof globalPosition.lon !== "number" ||
        Number.isNaN(globalPosition.lat) ||
        Number.isNaN(globalPosition.lon)
      ) {
        return;
      }

      const currentRealTimePosition: [number, number] = [
        globalPosition.lon,
        globalPosition.lat,
      ];
      let smoothedPosition: [number, number];
      if (smoothedPositions.current[agentId] === undefined) {
        smoothedPosition = currentRealTimePosition;
        smoothedPositions.current[agentId] = smoothedPosition;
      } else {
        const lastSmoothedPosition = smoothedPositions.current[agentId];
        smoothedPosition = [
          lastSmoothedPosition[0] +
            (currentRealTimePosition[0] - lastSmoothedPosition[0]) *
              POSITION_SMOOTHING_FACTOR,
          lastSmoothedPosition[1] +
            (currentRealTimePosition[1] - lastSmoothedPosition[1]) *
              POSITION_SMOOTHING_FACTOR,
        ];
        smoothedPositions.current[agentId] = smoothedPosition;
      }
      callbacks.onPositionUpdate(agentId, smoothedPosition);

      const lastKnownPosition = animatedPositions.current[agentId];

      if (lastKnownPosition) {
        const deviation = calculateDistanceInMeters(
          lastKnownPosition,
          smoothedPosition,
        );

        const lastLog = lastDeviationLog.current[agentId] || 0;

        if (now - lastLog > DEVIATION_LOG_THRESHOLD && deviation > 1) {
          lastDeviationLog.current[agentId] = now;
          deviationValues.current[agentId] = deviation;
        }
      }

      animatedPositions.current[agentId] = smoothedPosition;

      const hasValidImuData =
        agentData.imu_data &&
        typeof agentData.imu_data === "object" &&
        "yaw" in agentData.imu_data &&
        agentData.imu_data.yaw !== undefined &&
        !isNaN(agentData.imu_data.yaw as number);

      let currentYaw = 0;
      const lastKnownYaw =
        typeof agentData.properties?.rotation === "number"
          ? agentData.properties.rotation
          : undefined;

      const reduxYaw = storeData.agentYaws[agentId];

      if (hasValidImuData) {
        const yawValue = agentData.imu_data.yaw as number;
        const isSim = process.env.REACT_APP_IS_SIM === "true";
        const newYaw = isSim ? yawValue : yawValue * -1 + 90;
        currentYaw = newYaw;
      } else if (reduxYaw !== undefined && reduxYaw !== 0 && !isNaN(reduxYaw)) {
        const lastEffective = lastEffectiveYaw.current[agentId];
        if (lastEffective !== undefined) {
          let diff = Math.abs(reduxYaw - lastEffective);
          if (diff > 180) diff = 360 - diff;

          if (diff <= 3) {
            currentYaw = reduxYaw;
          } else {
            currentYaw = lastEffective;
          }
        } else {
          currentYaw = reduxYaw;
        }
      } else if (lastKnownYaw !== undefined && lastKnownYaw !== 0) {
        currentYaw = lastKnownYaw;
      }

      if (lastEffectiveYaw.current[agentId] === undefined) {
        lastEffectiveYaw.current[agentId] = currentYaw;
        targetYaw.current[agentId] = currentYaw;
        yawVelocity.current[agentId] = 0;
        usingBearing.current[agentId] = false;
      }

      let significantMovement = false;
      let distanceInMeters = 0;

      if (lastKnownPosition) {
        distanceInMeters = calculateDistanceInMeters(
          lastKnownPosition,
          currentRealTimePosition,
        );
        significantMovement = distanceInMeters >= 0.1;
      }

      usingBearing.current[agentId] = false;

      const targetAngle = currentYaw;

      const currentDisplayedYaw = lastEffectiveYaw.current[agentId];

      const angleDiff = normalizeAngleDifference(
        targetAngle,
        currentDisplayedYaw,
      );

      const significantAngleChange = Math.abs(angleDiff) > 2;

      targetYaw.current[agentId] = targetAngle;

      if (significantMovement || significantAngleChange) {
        const lastAngleLog = lastDeviationLog.current[`angle_${agentId}`] || 0;
        if (now - lastAngleLog > 3000) {
          lastDeviationLog.current[`angle_${agentId}`] = now;
        }
      }

      const currentEffectiveYaw = lastEffectiveYaw.current[agentId];
      const targetYawValue = targetYaw.current[agentId];

      const interpolationDiff = normalizeAngleDifference(
        targetYawValue,
        currentEffectiveYaw,
      );

      const adaptiveSmoothingFactor =
        getAdaptiveYawSmoothingFactor(interpolationDiff);
      const newYaw =
        currentEffectiveYaw + interpolationDiff * adaptiveSmoothingFactor;
      const effectiveYaw = normalizeAngle(newYaw);

      lastEffectiveYaw.current[agentId] = effectiveYaw;

      callbacks.onYawUpdate(agentId, effectiveYaw);

      lastEffectiveYaw.current[agentId] = effectiveYaw;
    });
  };

  const cleanup = () => {
    animatedPositions.current = {};
    lastDeviationLog.current = {};
    deviationValues.current = {};
    smoothedPositions.current = {};
    lastEffectiveYaw.current = {};
    targetYaw.current = {};
    yawVelocity.current = {};
    usingBearing.current = {};
  };

  return {
    processAgents,
    cleanup,
  };
};
