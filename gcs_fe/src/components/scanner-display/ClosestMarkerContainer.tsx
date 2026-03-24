import React from "react";
import { MapMarker } from "../../store/mapMarkersSlice";
import { SentinelData } from "./types";
import {
  MARKER_COLORS,
  SCANNING_COLORS,
} from "../map/map-utils/mapMarkers/constants";
import "./scanner-display.css";

interface ClosestMarkerContainerProps {
  marker: MapMarker | null;
  agentData: SentinelData | null;
  isScanning?: boolean;
}

const getColorClassFromMarkerLabel = (
  label: number,
  isScanning: boolean,
): string => {
  if (isScanning) {
    return "text-detection-color-orange";
  }

  const colorIndex = (label - 1) % MARKER_COLORS.length;
  const markerColor = MARKER_COLORS[colorIndex];

  if (markerColor === "#F52525FF") {
    return "text-detection-color-red";
  }
  if (markerColor === "#EB18CFFF") {
    return "text-detection-color-purple";
  }
  if (markerColor === "#D4E917FF") {
    return "text-detection-color-green";
  }
  return "text-detection-color-purple";
};

const ClosestMarkerContainer: React.FC<ClosestMarkerContainerProps> = ({
  marker,
  agentData,
  isScanning = false,
}) => {
  const colorClass = marker
    ? getColorClassFromMarkerLabel(marker.label, isScanning)
    : "text-detection-color-pink";

  const getMarkerIconColor = () => {
    if (isScanning) {
      return SCANNING_COLORS[0];
    }
    return marker
      ? MARKER_COLORS[(marker.label - 1) % MARKER_COLORS.length]
      : MARKER_COLORS[0];
  };

  const markerColor = getMarkerIconColor();

  // Create a sized version of the pin icon
  const pinIconSized = (color: string, size: number = 24) => {
    const header = `<svg version="1.0" xmlns="http://www.w3.org/2000/svg"`;
    return `${header}
      width="${size}" height="${size * 1.286}" viewBox="0 0 42.000000 54.000000"
      preserveAspectRatio="xMidYMid meet">
     
     <g transform="translate(0.000000,54.000000) scale(0.100000,-0.100000)"
     fill="${color}" stroke="white">
     <path d="M143 521 c-80 -37 -106 -127 -62 -214 22 -43 118 -187 125 -187 10 0
     99 131 126 184 24 47 29 68 25 99 -14 104 -120 162 -214 118z m130 -67 c38
     -38 45 -86 17 -121 -39 -50 -92 -57 -139 -17 -26 21 -31 33 -31 67 0 23 6 49
     13 58 35 46 101 52 140 13z"  stroke-width="7"/>
     </g>
     </svg>`;
  };

  const iconSvg = pinIconSized(markerColor, 24);

  const distanceFromAgent =
    marker && agentData
      ? (() => {
          const metersPerDegreeLat = 111320;
          const metersPerDegreeLon =
            111320 * Math.cos((agentData.latitude * Math.PI) / 180);
          const deltaLat = marker.position[1] - agentData.latitude;
          const deltaLon = marker.position[0] - agentData.longitude;
          const enuX = deltaLon * metersPerDegreeLon;
          const enuY = deltaLat * metersPerDegreeLat;
          const horizontalDistance = Math.sqrt(enuX * enuX + enuY * enuY);
          return `${horizontalDistance.toFixed(0)}m`;
        })()
      : "N/A";

  const altitude = marker
    ? `${(marker.altitudeDisplay ?? marker.altitude ?? 0).toFixed(0)}m`
    : "N/A";

  const radius = marker ? `${(marker.radius ?? 0).toFixed(0)}m` : "N/A";

  const details: Record<string, string> = {
    ALTITUDE: altitude,
    RADIUS: radius,
  };

  if (!marker) {
    return null;
  }

  return (
    <div id="closest-marker-wrapper" className="closest-detection-wrapper">
      <div
        id="closest-marker-container"
        className="closest-detection-container grid grid-cols-2 gap-1"
      >
        <div className="col-span-2">
          <div
            className="closest-detection-icon"
            dangerouslySetInnerHTML={{ __html: iconSvg }}
          />
        </div>

        <div className={`text-detection-title ${colorClass}`}>DISTANCE</div>
        <div className="text-detection-value">{distanceFromAgent}</div>

        {Object.entries(details).map(([title, value]) => (
          <React.Fragment key={title}>
            <div className={`text-detection-title ${colorClass}`}>{title}</div>
            <div className="text-detection-value">{value}</div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

export default ClosestMarkerContainer;
