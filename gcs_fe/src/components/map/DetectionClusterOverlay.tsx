import React, { useMemo, useState, useCallback, useEffect } from "react";
import { useSelector } from "react-redux";
import { useMap } from "../../contexts/MapContext";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";
import { DetectionCluster, DetectionData } from "../../types";

const MIN_ZOOM_LEVEL = 13;
const BASE_DIAGONAL_X = 60;
const BASE_DIAGONAL_Y = -80;
const BASE_HORIZONTAL = 40;

const getZoomScale = (zoom: number): number => {
  return 0.6 + (zoom - MIN_ZOOM_LEVEL) * 0.2;
};

const getDetectionIcon = (detection: DetectionData): string => {
  const isConfirmed = detection.is_confirmed;
  const isFollow = detection.is_follow;
  const isApproaching = detection.is_approaching;
  const source = detection.source || "sentinel";

  if (isConfirmed || isFollow) {
    return "/icons/hostile-threats-icon.png";
  }
  if (source === "sentinel") {
    return "/icons/threats-unknown-icon.png";
  }
  if (isApproaching) {
    return "/icons/approached-threats-icon.png";
  }
  return "/icons/threats-external-icon.png";
};

interface ClusterEntryProps {
  detectionKey: string;
  detection: DetectionData;
  scale: number;
  isSelected: boolean;
  onClick: (detectionKey: string) => void;
}

const ClusterEntry: React.FC<ClusterEntryProps> = ({
  detectionKey,
  detection,
  scale,
  isSelected,
  onClick,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const icon = getDetectionIcon(detection);
  const iconSize = Math.round(18 * scale);
  const fontSize = Math.round(13 * scale);
  const gap = Math.round(8 * scale);
  const paddingV = Math.round(5 * scale);
  const paddingH = Math.round(10 * scale);

  let backgroundColor = "transparent";
  let textColor = "#B0B0B0";
  if (isSelected) {
    textColor = "#FFFFFF";
  }
  if (isHovered) {
    backgroundColor = "rgba(255, 255, 255, 0.1)";
    textColor = "#FFFFFF";
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: `${gap}px`,
        padding: `${paddingV}px ${paddingH}px`,
        cursor: "pointer",
        borderRadius: "4px",
        backgroundColor,
        color: textColor,
        transition: "background-color 150ms, color 150ms",
        borderLeft: isSelected ? "2px solid #FFFFFF" : "2px solid transparent",
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => onClick(detectionKey)}
    >
      <img
        src={icon}
        alt=""
        style={{
          width: `${iconSize}px`,
          height: `${iconSize}px`,
          objectFit: "contain",
          opacity: isSelected ? 1 : 0.7,
          transition: "opacity 150ms",
        }}
      />
      <span
        style={{
          fontSize: `${fontSize}px`,
          fontWeight: 600,
          fontFamily: "Roboto, sans-serif",
          letterSpacing: "0.5px",
          whiteSpace: "nowrap",
        }}
      >
        {detection.track_id || detectionKey}
      </span>
    </div>
  );
};

interface SingleClusterPopupProps {
  cluster: DetectionCluster;
  detections: Record<string, DetectionData>;
  mapProjection: (lngLat: [number, number]) => { x: number; y: number } | null;
  scale: number;
  selectedDetection: string | null;
}

const SingleClusterPopup: React.FC<SingleClusterPopupProps> = ({
  cluster,
  detections,
  mapProjection,
  scale,
  selectedDetection,
}) => {
  const screenPos = useMemo(() => {
    return mapProjection(cluster.center);
  }, [cluster.center, mapProjection]);

  const sortedEntries = useMemo(() => {
    return cluster.detectionIds
      .map((id) => ({ key: id, detection: detections[id] }))
      .filter((entry) => entry.detection)
      .sort((a, b) => {
        const tsA =
          a.detection.first_detected ?? a.detection.creation_timestamp ?? 0;
        const tsB =
          b.detection.first_detected ?? b.detection.creation_timestamp ?? 0;
        return tsB - tsA;
      });
  }, [cluster.detectionIds, detections]);

  const handleEntryClick = useCallback((detectionKey: string) => {
    store.dispatch(
      setAppState({
        selectedDetection: detectionKey,
        isOpenPopUp: true,
      }),
    );
  }, []);

  if (!screenPos || sortedEntries.length < 2) {
    return null;
  }

  const diagonalX = Math.round(BASE_DIAGONAL_X * scale);
  const diagonalY = Math.round(BASE_DIAGONAL_Y * scale);
  const horizontal = Math.round(BASE_HORIZONTAL * scale);
  const dotRadius = Math.max(3, Math.round(4 * scale));
  const strokeWidth = Math.max(2.5, 3 * scale);
  const popupPadding = Math.round(6 * scale);
  const borderRadius = Math.round(6 * scale);
  const minWidth = Math.round(120 * scale);

  const elbowX = screenPos.x + diagonalX;
  const elbowY = screenPos.y + diagonalY;
  const popupX = elbowX + horizontal;
  const popupY = elbowY;

  return (
    <>
      <svg
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 999,
        }}
      >
        <polyline
          points={`${screenPos.x},${screenPos.y} ${elbowX},${elbowY} ${popupX},${popupY}`}
          fill="none"
          stroke="rgba(0, 0, 0, 0.8)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={screenPos.x}
          cy={screenPos.y}
          r={dotRadius}
          fill="rgba(0, 0, 0, 0.8)"
        />
      </svg>
      <div
        style={{
          position: "absolute",
          left: popupX,
          top: popupY,
          transform: "translate(0, -50%)",
          backgroundColor: "rgba(21, 21, 21, 0.85)",
          borderRadius: `${borderRadius}px`,
          border: "1px solid rgba(255, 255, 255, 0.15)",
          padding: `${popupPadding}px ${Math.round(4 * scale)}px`,
          pointerEvents: "auto",
          zIndex: 1000,
          minWidth: `${minWidth}px`,
        }}
      >
        {sortedEntries.map((entry) => (
          <ClusterEntry
            key={entry.key}
            detectionKey={entry.key}
            detection={entry.detection}
            scale={scale}
            isSelected={selectedDetection === entry.key}
            onClick={handleEntryClick}
          />
        ))}
      </div>
    </>
  );
};

const DetectionClusterOverlay: React.FC = () => {
  const { map } = useMap();
  const [renderTick, setRenderTick] = useState(0);

  const clusters = useSelector(
    (state: RootState) => state.swarmData.detectionClusters,
  );
  const detections = useSelector(
    (state: RootState) => state.swarmData.swarmDetections,
  );
  const selectedDetection = useSelector(
    (state: RootState) =>
      state.appData.appState.selectedDetection as string | null,
  );

  useEffect(() => {
    if (!map) return;

    const onMapMove = () => setRenderTick((t) => t + 1);
    map.on("move", onMapMove);
    map.on("zoom", onMapMove);

    return () => {
      map.off("move", onMapMove);
      map.off("zoom", onMapMove);
    };
  }, [map]);

  const currentZoom = map?.getZoom() ?? 0;

  const scale = useMemo(() => {
    return getZoomScale(currentZoom);
  }, [currentZoom]);

  const projectToScreen = useCallback(
    (lngLat: [number, number]): { x: number; y: number } | null => {
      if (!map) return null;
      const projected = map.project(lngLat);
      return projected ? { x: projected.x, y: projected.y } : null;
    },
    [map, renderTick],
  );

  if (!map || clusters.length === 0 || currentZoom < MIN_ZOOM_LEVEL) {
    return null;
  }

  return (
    <>
      {clusters.map((cluster, index) => (
        <SingleClusterPopup
          key={`cluster-${index}-${cluster.detectionIds.join(",")}`}
          cluster={cluster}
          detections={detections}
          mapProjection={projectToScreen}
          scale={scale}
          selectedDetection={selectedDetection}
        />
      ))}
    </>
  );
};

export default DetectionClusterOverlay;
