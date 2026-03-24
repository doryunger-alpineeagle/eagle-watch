import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import { calculateRadarPosition } from "./scannerUtils";
import { SentinelData, ScannerPosition } from "./types";
import { ScannerDetection } from "./ScannerDetection";
import { ScannerMarker } from "./ScannerMarker";
import { ScannerFrustum } from "./ScannerFrustum";
import { DynamicScannerFrustum } from "./DynamicScannerFrustum";
import ClosestDetectionContainer from "./ClosestDetectionContainer";
import ClosestMarkerContainer from "./ClosestMarkerContainer";
import SentinelDataContainer from "./SentinelDataContainer";
import ArtificialHorizonData from "./ArtificialHorizonData";
import DraggableWindow from "../../components-factory/layout/DraggableWindow";
import Dropdown from "../../components-factory/input/Dropdown";
import store from "../../store";
import { setAppState } from "../../store/appDataSlice";
import "./scanner-display.css";

export interface ScannerDisplayProps {
  agentId?: string;
  width?: number;
  height?: number;
  className?: string;
}

export const ScannerDisplay: React.FC<ScannerDisplayProps> = ({
  agentId,
  width = 850,
  height = 700,
  className = "",
}) => {
  const [showRadarLayers, setShowRadarLayers] = useState(true);

  const checkAgentHasRadar = (agentId: string): boolean => {
    const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
    if (!radarPayload) return false;
    if (radarPayload === "*") return true;
    const allowedAgents = radarPayload.split(",").map((agent) => agent.trim());
    return allowedAgents.includes(agentId);
  };

  const swarmDetections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );

  const mapMarkers = useSelector(
    (state: RootState) => state.mapMarkers.markers,
  );

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );

  const scannerDisplayAgentId = useSelector(
    (state: RootState) =>
      state.appData.appState.scannerDisplayAgentId as string | null,
  );

  const selectedDetection = useSelector(
    (state: RootState) => state.appData.appState.selectedDetection,
  ) as string | null;

  const availableAgents = useMemo(() => {
    if (!agentsData) return [];

    return Object.keys(agentsData).filter((id) => {
      const agent = agentsData[id] as Record<string, unknown>;
      return agent.global_position && agent.imu_data;
    });
  }, [agentsData]);

  const [selectedAgentId, setSelectedAgentId] = useState<string>(() => {
    const agentIdToUse = scannerDisplayAgentId || agentId;
    if (agentIdToUse && availableAgents.includes(agentIdToUse)) {
      return agentIdToUse;
    }
    return availableAgents[0] || "";
  });

  useEffect(() => {
    if (
      scannerDisplayAgentId &&
      availableAgents.includes(scannerDisplayAgentId)
    ) {
      setSelectedAgentId(scannerDisplayAgentId);
    } else if (!selectedAgentId && availableAgents.length > 0) {
      setSelectedAgentId(availableAgents[0]);
    }
  }, [scannerDisplayAgentId, availableAgents, selectedAgentId]);

  useEffect(() => {
    if (selectedAgentId && !availableAgents.includes(selectedAgentId)) {
      if (availableAgents.length > 0) {
        setSelectedAgentId(availableAgents[0]);
      }
    }
  }, [availableAgents, selectedAgentId]);

  const agentType = useMemo(() => {
    if (!agentsData || !selectedAgentId || !agentsData[selectedAgentId])
      return "uav";
    const agent = agentsData[selectedAgentId] as Record<string, unknown>;
    return (agent.agent_type as string) || "uav";
  }, [agentsData, selectedAgentId]);

  const scanningMarker = useSelector(
    (state: RootState) => state.mapMarkers.scanningMarker,
  );

  const sentinelData = useMemo((): SentinelData | null => {
    if (!agentsData || !selectedAgentId) {
      return null;
    }
    const agentType = store.getState().appData.appState.agentType as string;

    const targetAgent = agentsData[selectedAgentId] as Record<string, unknown>;

    if (!targetAgent || !targetAgent.global_position || !targetAgent.imu_data) {
      return null;
    }

    const position = targetAgent.global_position as {
      lat: number;
      lon: number;
      alt?: number;
      hgl?: number;
    };

    const imuData = targetAgent.imu_data as {
      yaw?: number;
      pitch?: number;
      roll?: number;
    };

    const homePosition = targetAgent.home_position as {
      latitude: number;
      longitude: number;
      altitude?: number;
    };

    const agentStatus = targetAgent.agent_status as {
      home_position?: { altitude?: number };
    };

    if (!position.lat || !position.lon) {
      return null;
    }

    const rawYaw = imuData.yaw || 0;

    const homeAlt =
      homePosition?.altitude ?? agentStatus?.home_position?.altitude ?? 0;

    const result = {
      latitude: position.lat,
      longitude: position.lon,
      altitude: position.alt || 0,
      hgl: position.hgl,
      yaw: rawYaw,
      pitch: imuData.pitch || 0,
      roll: imuData.roll || 0,
      speed: (targetAgent.speed as number) || 0,
      homeAltitude: homeAlt,
      agentType: agentType,
    };

    return result;
  }, [agentsData, selectedAgentId]);

  const beamData = useMemo(() => {
    if (!agentsData || !selectedAgentId) {
      return null;
    }

    const targetAgent = agentsData[selectedAgentId] as Record<string, unknown>;

    if (!targetAgent || !targetAgent.radar_fov_configuration) {
      return null;
    }

    const radarConfig = targetAgent.radar_fov_configuration as {
      timestamp?: number;
      beams?: Array<{
        azimuth_deg: number;
        elevation_deg: number;
        start_alt?: number;
        end_alt?: number;
      }>;
      min_azimuth_deg?: number;
      max_azimuth_deg?: number;
      min_elevation_deg?: number;
      max_elevation_deg?: number;
    };

    if (radarConfig.timestamp) {
      const now = Date.now() / 1000;
      const age = now - radarConfig.timestamp;
      if (age > 3.0) {
        return null;
      }
    }

    if (!radarConfig.beams || radarConfig.beams.length === 0) {
      return null;
    }

    let minAzimuth = radarConfig.min_azimuth_deg;
    let maxAzimuth = radarConfig.max_azimuth_deg;
    let minElevation = radarConfig.min_elevation_deg;
    let maxElevation = radarConfig.max_elevation_deg;

    if (
      minAzimuth === undefined ||
      maxAzimuth === undefined ||
      minElevation === undefined ||
      maxElevation === undefined
    ) {
      const azimuths = radarConfig.beams.map((b) => b.azimuth_deg);
      const elevations = radarConfig.beams.map((b) => b.elevation_deg);

      minAzimuth = minAzimuth ?? Math.min(...azimuths);
      maxAzimuth = maxAzimuth ?? Math.max(...azimuths);
      minElevation = minElevation ?? Math.min(...elevations);
      maxElevation = maxElevation ?? Math.max(...elevations);
    }

    return {
      beams: radarConfig.beams,
      minAzimuth,
      maxAzimuth,
      minElevation,
      maxElevation,
    };
  }, [agentsData, selectedAgentId]);

  const scannerDetections = useMemo(() => {
    if (!sentinelData || !swarmDetections) {
      return [];
    }

    const detections = Object.entries(swarmDetections)
      .map(([detectionId, detection]) => {
        const position = calculateRadarPosition(sentinelData, detection);

        if (!position) return null;

        const isScanning = scanningMarker === `detection-${detectionId}`;
        const isSelected = selectedDetection === detectionId;

        return {
          detectionId,
          detection,
          position,
          isScanning,
          isSelected,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return detections;
  }, [sentinelData, swarmDetections, scanningMarker]);

  const frustumData = useMemo(() => {
    if (!selectedAgentId || !sentinelData) {
      return null;
    }

    const processedFOVData =
      store.getState().swarmData.processedFOVData[selectedAgentId];
    if (!processedFOVData) {
      return null;
    }

    const droneAltitude = sentinelData.altitude;
    const minAltitude = processedFOVData.minAltitude ?? 0;
    const maxAltitude = processedFOVData.maxAltitude ?? 0;
    const frustumMinAltitude = droneAltitude + minAltitude;
    const frustumMaxAltitude = droneAltitude + maxAltitude;

    const firstNormalizedAngle = processedFOVData.firstNormalizedAngle;
    const lastNormalizedAngle = processedFOVData.lastNormalizedAngle;
    const bearingMidpoint = (firstNormalizedAngle + lastNormalizedAngle) / 2;
    const bearingMidpointNormalized = ((bearingMidpoint % 360) + 360) % 360;

    let startAngleRelative = firstNormalizedAngle - bearingMidpointNormalized;
    let endAngleRelative = lastNormalizedAngle - bearingMidpointNormalized;

    while (startAngleRelative > 180) startAngleRelative -= 360;
    while (startAngleRelative < -180) startAngleRelative += 360;
    while (endAngleRelative > 180) endAngleRelative -= 360;
    while (endAngleRelative < -180) endAngleRelative += 360;

    const minAzimuth = Math.min(startAngleRelative, endAngleRelative);
    const maxAzimuth = Math.max(startAngleRelative, endAngleRelative);
    const maxRangeM = Math.min(processedFOVData.maxDistance, 2000);

    return {
      minAltitude: frustumMinAltitude,
      maxAltitude: frustumMaxAltitude,
      minAzimuth,
      maxAzimuth,
      maxRange: maxRangeM,
    };
  }, [selectedAgentId, sentinelData]);

  const dynamicFrustumData = useMemo(() => {
    if (!selectedAgentId || !sentinelData) {
      return null;
    }

    const processedFOVData =
      store.getState().swarmData.processedFOVData[selectedAgentId];
    if (!processedFOVData) {
      return null;
    }

    const agentsData = store.getState().swarmData.agentsData;
    if (!agentsData || !agentsData[selectedAgentId]) {
      return null;
    }

    const targetAgent = agentsData[selectedAgentId] as Record<string, unknown>;
    const radarConfig = targetAgent?.radar_fov_configuration as
      | {
          min_azimuth_deg?: number;
          max_azimuth_deg?: number;
          min_elevation_deg?: number;
          max_elevation_deg?: number;
          beams?: Array<{
            azimuth_deg: number;
            elevation_deg: number;
          }>;
        }
      | undefined;

    if (!radarConfig || !radarConfig.beams || radarConfig.beams.length === 0) {
      return null;
    }

    const azimuths = radarConfig.beams.map((b) => b.azimuth_deg);
    const minAzRaw = Math.min(...azimuths);
    const maxAzRaw = Math.max(...azimuths);
    const spread = maxAzRaw - minAzRaw;

    let minAz = minAzRaw;
    let maxAz = maxAzRaw;

    if (spread > 180) {
      const normalizedAzimuths = azimuths.map((a) => {
        let normalized = a;
        while (normalized < 0) normalized += 360;
        while (normalized >= 360) normalized -= 360;
        return normalized;
      });

      const sorted = [...normalizedAzimuths].sort((a, b) => a - b);
      let maxGap = 0;
      let gapStart = 0;
      for (let i = 0; i < sorted.length; i++) {
        const next = sorted[(i + 1) % sorted.length];
        const gap = (next - sorted[i] + 360) % 360;
        if (gap > maxGap) {
          maxGap = gap;
          gapStart = next;
        }
      }

      minAz = gapStart;
      maxAz = (gapStart + 360 - maxGap) % 360;
    }

    const maxRangeM = processedFOVData
      ? Math.min(processedFOVData.maxDistance, 2000)
      : 2000;

    const droneAltitude = sentinelData.altitude;
    const FRUSTUM_ALTITUDE_RANGE_M = 50;
    const frustumMinAltitude = droneAltitude - FRUSTUM_ALTITUDE_RANGE_M;
    const frustumMaxAltitude = droneAltitude + FRUSTUM_ALTITUDE_RANGE_M;

    const radarYawOffset = process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET
      ? parseInt(process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET)
      : 0;

    return {
      minAzimuth: minAz,
      maxAzimuth: maxAz,
      maxRange: maxRangeM,
      minAltitude: frustumMinAltitude,
      maxAltitude: frustumMaxAltitude,
      radarYawOffset,
    };
  }, [selectedAgentId, sentinelData]);

  const scannerMarkers = useMemo(() => {
    if (!sentinelData || !mapMarkers) {
      return [];
    }

    const markers = mapMarkers
      .map((marker) => {
        const markerAsDetection = {
          track_id: marker.id,
          latitude: marker.position[1],
          longitude: marker.position[0],
          altitude: marker.altitudeDisplay ?? marker.altitude ?? 0,
        };

        const position = calculateRadarPosition(
          sentinelData,
          markerAsDetection,
        );

        if (!position) return null;

        const isScanning = scanningMarker === marker.id;

        return {
          markerId: marker.id,
          marker,
          position,
          isScanning,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return markers;
  }, [sentinelData, mapMarkers, scanningMarker]);

  const closestDetection = useMemo(() => {
    if (!scannerDetections.length) return null;

    return scannerDetections.reduce((closest, current) => {
      const closestDistance = closest.position.distance;
      const currentDistance = current.position.distance;
      return currentDistance < closestDistance ? current : closest;
    });
  }, [scannerDetections]);

  const displayItemPriority = useMemo(() => {
    if (closestDetection) {
      return { type: "detection", data: closestDetection };
    }

    const scanningMarkerData = scannerMarkers.find((m) => m.isScanning);
    if (scanningMarkerData) {
      return { type: "marker", data: scanningMarkerData };
    }

    return null;
  }, [closestDetection, scannerMarkers]);

  const markerGeo = useMemo(() => {
    if (displayItemPriority?.type !== "marker") {
      return undefined;
    }
    const priorityMarker = displayItemPriority.data as {
      markerId: string;
      marker: {
        position: [number, number];
        altitudeDisplay?: number;
        altitude?: number;
      };
      position: ScannerPosition;
      isScanning: boolean;
    };
    return {
      latitude: priorityMarker.marker.position[1],
      longitude: priorityMarker.marker.position[0],
      altitude:
        priorityMarker.marker.altitudeDisplay ??
        priorityMarker.marker.altitude ??
        0,
    };
  }, [displayItemPriority]);

  const getInitialPosition = useCallback(() => {
    const mapContainer = document.querySelector(
      ".map-container",
    ) as HTMLElement;

    if (!mapContainer) {
      return { leftPercent: 2, bottomPercent: 2.2 };
    }

    const containerWidth = mapContainer.clientWidth;
    const containerHeight = mapContainer.clientHeight;

    const marginX = containerWidth * 0.02;
    const marginY = containerHeight * 0.022;
    const maxX = containerWidth - width - marginX;

    const leftPercent = Math.min(4, (maxX / containerWidth) * 100);
    const bottomPercent = (marginY / containerHeight) * 100;

    return {
      leftPercent,
      bottomPercent,
    };
  }, [width, height]);

  const [initialPosition, setInitialPosition] = useState(() =>
    getInitialPosition(),
  );

  useEffect(() => {
    const updatePosition = () => {
      setInitialPosition(getInitialPosition());
    };

    const timer = setTimeout(updatePosition, 100);
    window.addEventListener("resize", updatePosition);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", updatePosition);
    };
  }, [getInitialPosition]);

  if (availableAgents.length === 0) {
    return (
      <DraggableWindow
        onClose={() =>
          store.dispatch(setAppState({ isScannerDisplayOpen: false }))
        }
        title="SCANNER DISPLAY"
        className={className}
        initialPosition={initialPosition}
      >
        <div
          className="scanner-empty-state"
          style={{
            width: `${width}px`,
            height: `${height}px`,
          }}
        >
          No agents available
        </div>
      </DraggableWindow>
    );
  }

  return (
    <DraggableWindow
      onClose={() =>
        store.dispatch(
          setAppState({
            isScannerDisplayOpen: false,
            scannerDisplayAgentId: null,
          }),
        )
      }
      title="SCANNER DISPLAY"
      className={className}
      initialPosition={initialPosition}
    >
      <div
        id="scanner-display-window"
        className="scanner-display-window"
        style={{
          width: `${width}px`,
          height: `${height}px`,
        }}
      >
        <Dropdown
          items={availableAgents}
          selectedItem={selectedAgentId}
          onChange={setSelectedAgentId}
          placeholder="Select Agent"
          className="scanner-agent-dropdown-wrapper"
          dropdownClassName="scanner-agent-dropdown"
        />

        <div
          id="scanner-content-container"
          className="relative w-full top-[4.5%]"
          style={{ height: `${height - 46}px` }}
        >
          {scannerDetections.map(
            ({ detectionId, detection, position, isScanning, isSelected }) => (
              <ScannerDetection
                key={detectionId}
                detection={detection}
                position={position}
                isScanning={isScanning}
                isSelected={isSelected}
                dynamicFrustumData={dynamicFrustumData}
              />
            ),
          )}

          {scannerMarkers.map(({ markerId, marker, position, isScanning }) => (
            <ScannerMarker
              key={markerId}
              markerId={markerId}
              label={marker.label}
              position={position}
              isScanning={isScanning}
              frustumData={frustumData}
              dynamicFrustumData={dynamicFrustumData}
            />
          ))}
          <div
            id="scanner-perspective-container"
            className="scanner-perspective-container"
          >
            <div id="scanner-3d-container" className="scanner-3d-container">
              <div
                id="scanner-outer-ring"
                className="scanner-outer-ring"
                style={{
                  width: "375px",
                  height: "375px",
                }}
              >
                <div
                  id="scanner-ring-5"
                  className="scanner-ring scanner-ring-5"
                  style={{ width: "300px", height: "300px" }}
                />
                <div
                  id="scanner-ring-4"
                  className="scanner-ring scanner-ring-4"
                  style={{ width: "240px", height: "240px" }}
                />
                <div
                  id="scanner-ring-3"
                  className="scanner-ring scanner-ring-3"
                  style={{ width: "180px", height: "180px" }}
                />
                <div
                  id="scanner-ring-2"
                  className="scanner-ring scanner-ring-2"
                  style={{ width: "120px", height: "120px" }}
                />
                <div
                  id="scanner-ring-1"
                  className="scanner-ring scanner-ring-1"
                  style={{ width: "60px", height: "60px" }}
                />

                <div
                  id="scanner-agent-icon-container"
                  className="scanner-agent-icon-container"
                >
                  <img
                    id="scanner-agent-icon"
                    src={`/icons/${agentType === "mr" ? "agent-mr-icon.png" : "agent-icon.png"}`}
                    alt="Agent"
                    className="scanner-agent-icon"
                  />
                </div>

                <div
                  id="scanner-line-of-sight-left"
                  className="scanner-line-of-sight scanner-line-of-sight-left"
                />

                <div
                  id="scanner-line-of-sight-right"
                  className="scanner-line-of-sight scanner-line-of-sight-right"
                />
              </div>
              {showRadarLayers && (
                <>
                  <ScannerFrustum
                    minAzimuth={beamData?.minAzimuth}
                    maxAzimuth={beamData?.maxAzimuth}
                    minElevation={beamData?.minElevation}
                    maxElevation={beamData?.maxElevation}
                    maxRange={2000}
                  />
                  {selectedAgentId && (
                    <DynamicScannerFrustum
                      agentId={selectedAgentId}
                      markerGeo={markerGeo}
                      detections={scannerDetections}
                      sentinelData={sentinelData}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {displayItemPriority?.type === "detection" ? (
          <ClosestDetectionContainer
            detection={
              "detection" in displayItemPriority.data
                ? displayItemPriority.data.detection
                : null
            }
            agentData={sentinelData}
          />
        ) : displayItemPriority?.type === "marker" ? (
          <ClosestMarkerContainer
            marker={
              "marker" in displayItemPriority.data
                ? displayItemPriority.data.marker
                : null
            }
            agentData={sentinelData}
            isScanning={
              "isScanning" in displayItemPriority.data
                ? displayItemPriority.data.isScanning
                : false
            }
          />
        ) : null}

        <SentinelDataContainer
          agentData={sentinelData}
          agentId={selectedAgentId}
        />

        {sentinelData && checkAgentHasRadar(selectedAgentId) && (
          <ArtificialHorizonData
            beams={beamData?.beams || []}
            pitch={sentinelData.pitch || 0}
            roll={sentinelData.roll || 0}
            minAzimuth={beamData?.minAzimuth}
            maxAzimuth={beamData?.maxAzimuth}
            minElevation={beamData?.minElevation}
            maxElevation={beamData?.maxElevation}
            isTargetBubbleMode={
              (displayItemPriority?.type === "marker" &&
                "isScanning" in displayItemPriority.data &&
                displayItemPriority.data.isScanning) ||
              (displayItemPriority?.type === "detection" &&
                "isScanning" in displayItemPriority.data &&
                displayItemPriority.data.isScanning) ||
              (scannerMarkers.some((m) => m.isScanning) &&
                displayItemPriority?.type === "detection")
            }
          />
        )}

        <div
          style={{
            position: "absolute",
            bottom: "10px",
            right: "10px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            zIndex: 100,
          }}
        >
          <input
            type="checkbox"
            id="radar-layers-checkbox"
            checked={showRadarLayers}
            onChange={(e) => setShowRadarLayers(e.target.checked)}
            style={{
              cursor: "pointer",
              width: "16px",
              height: "16px",
            }}
          />
          <label
            htmlFor="radar-layers-checkbox"
            style={{
              color: "white",
              cursor: "pointer",
              fontSize: "14px",
              userSelect: "none",
            }}
          >
            Radar Layers
          </label>
        </div>
      </div>
    </DraggableWindow>
  );
};

export default ScannerDisplay;
