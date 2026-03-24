import { useRef } from "react";
import type { SwarmAgentsDataType } from "../../../../../../types";
import {
  VisnavAnimationCallbacks,
  VisnavAnimationProcessor,
  StoreData,
} from "../types";
import { POSITION_SMOOTHING_FACTOR } from "../constants";
import {
  getAdaptiveYawSmoothingFactor,
  normalizeAngle,
} from "../utils/animationHelpers";

export const createVisnavAnimationProcessor = (
  callbacks: VisnavAnimationCallbacks,
  getStoreData: () => StoreData,
): VisnavAnimationProcessor => {
  const smoothedVisnavPositions = useRef<Record<string, [number, number]>>({});
  const lastVisnavEffectiveYaw = useRef<Record<string, number>>({});

  const processVisnav = () => {
    const storeData = getStoreData();

    if (!storeData.activeNodes || storeData.activeNodes.length === 0) {
      smoothedVisnavPositions.current = {};
      lastVisnavEffectiveYaw.current = {};
      return;
    }

    storeData.activeNodes.forEach((agentId) => {
      const agentData = storeData.agentsData[agentId] as SwarmAgentsDataType;

      if (!agentData || !agentData.visnav_position) {
        return;
      }

      const visnavPosData = agentData.visnav_position as {
        lat: number;
        lon: number;
        alt: number;
        timestamp: number;
      };

      if (!visnavPosData.lon || !visnavPosData.lat) {
        return;
      }

      const currentPosition: [number, number] = [
        visnavPosData.lon,
        visnavPosData.lat,
      ];

      let smoothedPosition: [number, number];

      if (smoothedVisnavPositions.current[agentId] === undefined) {
        smoothedPosition = currentPosition;
      } else {
        const lastSmoothedPosition = smoothedVisnavPositions.current[agentId];
        smoothedPosition = [
          lastSmoothedPosition[0] +
            (currentPosition[0] - lastSmoothedPosition[0]) *
              POSITION_SMOOTHING_FACTOR,
          lastSmoothedPosition[1] +
            (currentPosition[1] - lastSmoothedPosition[1]) *
              POSITION_SMOOTHING_FACTOR,
        ];
      }

      smoothedVisnavPositions.current[agentId] = smoothedPosition;
      callbacks.onVisnavPositionUpdate(agentId, smoothedPosition);

      const imuData = agentData.imu_data as { yaw: number } | undefined;

      if (imuData && typeof imuData.yaw === "number" && !isNaN(imuData.yaw)) {
        const isSim = process.env.REACT_APP_IS_SIM === "true";
        const currentYaw = isSim ? imuData.yaw : imuData.yaw * -1 + 90;

        const lastEffectiveYaw = lastVisnavEffectiveYaw.current[agentId];

        if (lastEffectiveYaw !== undefined) {
          let angleDifference = currentYaw - lastEffectiveYaw;
          while (angleDifference > 180) angleDifference -= 360;
          while (angleDifference < -180) angleDifference += 360;

          const adaptiveSmoothingFactor =
            getAdaptiveYawSmoothingFactor(angleDifference);
          const effectiveYaw =
            lastEffectiveYaw + angleDifference * adaptiveSmoothingFactor;

          const normalizedYaw = normalizeAngle(effectiveYaw);
          lastVisnavEffectiveYaw.current[agentId] = normalizedYaw;
          callbacks.onVisnavYawUpdate(agentId, normalizedYaw);
        } else {
          lastVisnavEffectiveYaw.current[agentId] = currentYaw;
          callbacks.onVisnavYawUpdate(agentId, currentYaw);
        }
      }
    });
  };

  const cleanup = () => {
    smoothedVisnavPositions.current = {};
    lastVisnavEffectiveYaw.current = {};
  };

  return {
    processVisnav,
    cleanup,
  };
};
