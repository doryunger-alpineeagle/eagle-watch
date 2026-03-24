import { useEffect, useState } from "react";
import { mapMarkersMessages } from "../../../../services/commands/mapMarkers";
import { MapMarker } from "../../../../store/mapMarkersSlice";

interface SwarmDetections {
  [key: string]: {
    longitude: number;
    latitude: number;
    altitude: number;
  };
}

export const useScanningMarker = (
  scanningMarker: string | null,
  mapMarkers: MapMarker[] | undefined,
  swarmDetections: SwarmDetections | undefined,
) => {
  const [previousScanningMarker, setPreviousScanningMarker] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (scanningMarker === previousScanningMarker) {
      return;
    }

    if (!scanningMarker && previousScanningMarker) {
      if (previousScanningMarker.startsWith("detection-")) {
        const detectionId = previousScanningMarker.replace("detection-", "");
        const detection = swarmDetections?.[detectionId];
        if (detection) {
          const detectionMarker = {
            id: previousScanningMarker,
            position: [detection.longitude, detection.latitude] as [
              number,
              number,
            ],
            label: 1,
            layerId: `detection-layer-${detectionId}`,
            radius: 300,
            altitude: detection.altitude,
            scanning: false,
          };
          mapMarkersMessages.scanMarkerArea(detectionMarker, false);
        }
      } else {
        const markerStillExists = mapMarkers?.some(
          (m) => m.id === previousScanningMarker && !m.isRemoved,
        );
        if (markerStillExists) {
          const marker = mapMarkers?.find(
            (m) => m.id === previousScanningMarker && !m.isRemoved,
          );
          if (marker) {
            mapMarkersMessages.scanMarkerArea(marker, false);
          }
        }
      }
    }

    if (
      scanningMarker &&
      previousScanningMarker &&
      scanningMarker !== previousScanningMarker
    ) {
      if (previousScanningMarker.startsWith("detection-")) {
        const detectionId = previousScanningMarker.replace("detection-", "");
        const detection = swarmDetections?.[detectionId];
        if (detection) {
          const detectionMarker = {
            id: previousScanningMarker,
            position: [detection.longitude, detection.latitude] as [
              number,
              number,
            ],
            label: 1,
            layerId: `detection-layer-${detectionId}`,
            radius: 300,
            altitude: detection.altitude,
            scanning: false,
          };
          mapMarkersMessages.scanMarkerArea(detectionMarker, false);
        }
      } else {
        const marker = mapMarkers?.find(
          (m) => m.id === previousScanningMarker && !m.isRemoved,
        );
        if (marker) {
          mapMarkersMessages.scanMarkerArea(marker, false);
        }
      }
    }

    if (scanningMarker) {
      if (scanningMarker.startsWith("detection-")) {
        const detectionId = scanningMarker.replace("detection-", "");
        const detection = swarmDetections?.[detectionId];
        if (detection) {
          const detectionMarker = {
            id: scanningMarker,
            position: [detection.longitude, detection.latitude] as [
              number,
              number,
            ],
            label: 1,
            layerId: `detection-layer-${detectionId}`,
            radius: 300,
            altitude: detection.altitude,
            scanning: true,
          };
          mapMarkersMessages.scanMarkerArea(detectionMarker, true);
        }
      } else {
        const marker = mapMarkers?.find(
          (m) => m.id === scanningMarker && !m.isRemoved,
        );
        if (marker) {
          mapMarkersMessages.scanMarkerArea(marker, true);
        }
      }
    }

    setPreviousScanningMarker(scanningMarker);
  }, [scanningMarker, mapMarkers, previousScanningMarker, swarmDetections]);
};
