import { useEffect, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  regenerateMarkerLayers,
  updateMarkerScanningState,
} from "../mapMarkers";
import {
  clearAllLookoutLayers,
  updateMarkerLayer,
} from "../mapMarkers/layers/mapMarkersLayers";
import { MapMarker } from "../../../../store/mapMarkersSlice";

export const useMarkerLayers = (
  mapRef: React.RefObject<maplibregl.Map | null>,
  mapMarkers: MapMarker[] | undefined,
) => {
  const [previousMarkers, setPreviousMarkers] = useState<MapMarker[]>([]);

  useEffect(() => {
    if (mapRef.current && mapMarkers) {
      if (mapMarkers.length > 0) {
        const mapStyle = mapRef.current.getStyle();
        if (!mapStyle) return;

        const currentLayers = mapStyle.layers || [];
        const existingLookoutLayers = currentLayers.filter(
          (layer) => layer.id && layer.id.startsWith("lookout-layer-"),
        );

        if (existingLookoutLayers.length === 0) {
          setTimeout(() => {
            regenerateMarkerLayers(mapMarkers, mapRef.current);
          }, 10);
        } else if (existingLookoutLayers.length !== mapMarkers.length) {
          setTimeout(() => {
            regenerateMarkerLayers(mapMarkers, mapRef.current);
          }, 10);
        } else {
          mapMarkers.forEach((marker) => {
            if (marker.isRemoved) {
              return;
            }
            const prevMarker = previousMarkers.find((p) => p.id === marker.id);
            if (prevMarker) {
              if (prevMarker.scanning !== marker.scanning) {
                updateMarkerScanningState(marker.id, mapRef.current);
              }
              const positionChanged =
                prevMarker.position[0] !== marker.position[0] ||
                prevMarker.position[1] !== marker.position[1];
              const radiusChanged = prevMarker.radius !== marker.radius;

              if (positionChanged || radiusChanged) {
                updateMarkerLayer(
                  marker.id,
                  marker.position,
                  marker.radius || 150,
                  mapRef.current,
                );
              }
            }
          });
        }
      } else {
        clearAllLookoutLayers(mapRef.current);
      }
    }
    setPreviousMarkers(mapMarkers || []);
  }, [mapMarkers, mapRef, previousMarkers]);
};
