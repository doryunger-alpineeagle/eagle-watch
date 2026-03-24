import React, { useMemo, useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { RadarScope } from "./RadarScope";
import type { RootState } from "../../store";

interface RadarScopeContainerProps {
  agentId: string;
  width?: number;
  height?: number;
}

const RadarScopeContainerComponent: React.FC<RadarScopeContainerProps> = ({
  agentId,
  width,
  height,
}) => {
  const [debouncedFovConfig, setDebouncedFovConfig] =
    useState<FovConfig | null>(null);
  const [debouncedAttitudeData, setDebouncedAttitudeData] = useState({
    pitch: 0,
    roll: 0,
  });
  const [isInitialized, setIsInitialized] = useState(false);
  interface Beam {
    azimuth_deg: number;
    elevation_deg: number;
    start_alt?: number;
    end_alt?: number;
  }

  interface FovConfig {
    timestamp?: number;
    beams?: Beam[];
    min_azimuth_deg?: number;
    max_azimuth_deg?: number;
    min_elevation_deg?: number;
    max_elevation_deg?: number;
  }

  const rawFovConfig = useSelector((state: RootState) => {
    const agentData = state.swarmData.agentsData[agentId];
    if (
      agentData &&
      typeof agentData === "object" &&
      "radar_fov_configuration" in agentData
    ) {
      return (agentData as Record<string, unknown>).radar_fov_configuration as
        | FovConfig
        | undefined;
    }
    return null;
  });

  const fovConfig: FovConfig | null = useMemo(() => {
    if (!rawFovConfig) return null;

    if (rawFovConfig.timestamp) {
      const now = Date.now() / 1000;
      const age = now - rawFovConfig.timestamp;

      if (age > 3.0) {
        console.log(
          `[RadarScope] Data is stale (${age.toFixed(1)}s old), ignoring`,
        );
        return null;
      }
    }

    return rawFovConfig;
  }, [
    rawFovConfig?.beams,
    rawFovConfig?.min_azimuth_deg,
    rawFovConfig?.max_azimuth_deg,
    rawFovConfig?.min_elevation_deg,
    rawFovConfig?.max_elevation_deg,
    rawFovConfig?.timestamp,
  ]);

  const rawAttitudeData = useSelector((state: RootState) => {
    const agentData = state.swarmData.agentsData[agentId];
    if (agentData && typeof agentData === "object" && "imu_data" in agentData) {
      return (agentData as Record<string, unknown>).imu_data as
        | {
            pitch?: number;
            roll?: number;
          }
        | undefined;
    }
    return null;
  });

  const attitudeData = useMemo(() => {
    if (!rawAttitudeData) return { pitch: 0, roll: 0 };
    return {
      pitch: rawAttitudeData.pitch || 0,
      roll: rawAttitudeData.roll || 0,
    };
  }, [rawAttitudeData?.pitch, rawAttitudeData?.roll]);

  useEffect(() => {
    if (!isInitialized) {
      setDebouncedFovConfig(fovConfig);
      setDebouncedAttitudeData(attitudeData);
      setIsInitialized(true);
    } else {
      const timer = setTimeout(() => {
        setDebouncedFovConfig(fovConfig);
        setDebouncedAttitudeData(attitudeData);
      }, 16);
      return () => {
        if (timer) {
          clearTimeout(timer);
        }
      };
    }
  }, [fovConfig, attitudeData, isInitialized]);

  if (
    !debouncedFovConfig ||
    !debouncedFovConfig.beams ||
    debouncedFovConfig.beams.length === 0
  ) {
    return (
      <div
        style={{
          background: "#1a1a1a",
          padding: "15px",
          borderRadius: "8px",
          width: width ? width + "px" : "auto",
          height: height ? height + "px" : "auto",
          display: "flex",
          flexDirection: "column",
          color: "#FFFFFF",
        }}
      >
        <small
          style={{
            opacity: 0.7,
            color: "#FFFFFF",
            fontSize: "12px",
            fontFamily: "monospace",
          }}
        >
          Agent: {agentId}
        </small>
        <small
          style={{
            opacity: 0.5,
            marginTop: "10px",
            color: "#FFFFFF",
            fontSize: "12px",
            fontFamily: "monospace",
          }}
        >
          Waiting for radar data
        </small>
      </div>
    );
  }

  let targetAzimuth: number | undefined;
  let targetElevation: number | undefined;

  const scopeWidth = width || 370;
  const scopeHeight = height || 350;

  return (
    <RadarScope
      beams={debouncedFovConfig.beams}
      minAzimuth={debouncedFovConfig.min_azimuth_deg || -60}
      maxAzimuth={debouncedFovConfig.max_azimuth_deg || 60}
      minElevation={debouncedFovConfig.min_elevation_deg || -40}
      maxElevation={debouncedFovConfig.max_elevation_deg || 40}
      dronePitch={debouncedAttitudeData.pitch}
      droneRoll={debouncedAttitudeData.roll}
      targetAzimuth={targetAzimuth}
      targetElevation={targetElevation}
      currentBeamIndex={undefined}
      width={scopeWidth}
      height={scopeHeight}
    />
  );
};

export const RadarScopeContainer = React.memo(RadarScopeContainerComponent);
