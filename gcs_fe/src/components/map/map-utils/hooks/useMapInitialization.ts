import { useEffect } from "react";
import maplibregl from "maplibre-gl";
import store from "../../../../store";
import { setAppState } from "../../../../store/appDataSlice";
import { moduleRegistry } from "../../../../utils/moduleRegistry";
import { hotkeyManager } from "../hotkeyManager";
import CustomMapControls from "../../MapController";
import {
  restoreMarkersFromRedux,
  setupMapReference,
  cancelAllInteractions,
  updateExtrusionLayerHeight,
} from "../mapMarkers";
import { overlayManager } from "../mapMarkers/managers/overlayManager";
import {
  setupCurrentLocationLayer,
  setupGeolocationWatcher,
  updateCurrentLocation,
  createOnlineMapStyle,
  createOfflineMapStyle,
  loadMapIcons,
} from "../utils";
import { updateOrbitDataLabelSize } from "../layers/missionLayers";

export const useMapInitialization = (
  mapContainerRef: React.RefObject<HTMLDivElement | null>,
  mapRef: React.MutableRefObject<maplibregl.Map | null>,
  mapInitialized: React.MutableRefObject<boolean>,
  setMap: (map: maplibregl.Map) => void,
  handleMarkerContextMenu: (event: MouseEvent, markerId: string) => void,
) => {
  useEffect(() => {
    if (mapInitialized.current) return;
    if (!mapContainerRef.current) return;
    if (!mapRef.current) {
      const useOfflineMap = process.env.REACT_APP_USE_OFFLINE_MAP === "true";

      const initializeMap = (style: maplibregl.StyleSpecification | string) => {
        if (mapRef.current || !mapContainerRef.current) return;
        mapRef.current = new maplibregl.Map({
          container: mapContainerRef.current,
          style: style,
          center: [0, 0],
          zoom: 1,
        });
        mapInitialized.current = true;
        mapRef.current.touchZoomRotate.disableRotation();
        mapRef.current.dragRotate.disable();
        mapRef.current.keyboard.disable();
        mapRef.current.addControl(new CustomMapControls(), "top-right");

        mapRef.current.on("load", () => {
          const map = mapRef.current;
          if (!map) return;

          hotkeyManager.setMapRef(map);
          hotkeyManager.setDefaultLatestEditedMarker();

          const initialZoom = map.getZoom();
          if (initialZoom >= 13) {
            map.doubleClickZoom.disable();
          } else {
            map.doubleClickZoom.enable();
          }

          loadMapIcons(map).then(() => {
            window.map = map;
            moduleRegistry.setContextMenuHandler(handleMarkerContextMenu);
            setMap(map);
            store.dispatch(setAppState({ currentMenuItem: null }));

            setupMapReference(map);

            map.on("zoom", () => {
              overlayManager.hideHoverOverlay();

              const mapMarkers = store.getState().mapMarkers.markers;
              mapMarkers.forEach((marker) => {
                updateExtrusionLayerHeight(marker.id, map);
              });

              const currentZoom = map.getZoom();
              if (currentZoom >= 13) {
                map.doubleClickZoom.disable();
              } else {
                map.doubleClickZoom.enable();
              }
            });

            map.on("zoomend", () => {
              const allSources = Object.keys(map.getStyle().sources || {});
              const orbitSources = allSources.filter(
                (id) =>
                  id.includes("-orbit-data-label-source") &&
                  !id.includes("-background"),
              );
              orbitSources.forEach((sourceId) => {
                const prefix = sourceId.replace("-data-label-source", "");
                updateOrbitDataLabelSize(map, prefix);
              });
            });

            map.on("pan", () => {
              overlayManager.hideHoverOverlay();
            });

            map.on("move", () => {
              overlayManager.hideHoverOverlay();
            });

            const mapMarkers = store.getState().mapMarkers.markers;
            if (mapMarkers && mapMarkers.length > 0) {
              restoreMarkersFromRedux(mapMarkers, map);
            }

            setupCurrentLocationLayer(map);

            const isUsingNavigatorPosition =
              process.env.REACT_APP_IS_SIM !== "true";
            if (isUsingNavigatorPosition) {
              const cleanup = setupGeolocationWatcher(
                map,
                (position) => {
                  updateCurrentLocation(map, position, false);
                },
                () => {
                  const activeAgents = store.getState().swarmData.activeNodes;

                  if (!activeAgents || activeAgents.length === 0) {
                    const currentPosition = store.getState().appData.appState
                      .defaultPosition as {
                      latitude: number;
                      longitude: number;
                      altitude: number;
                    };
                    if (currentPosition) {
                      updateCurrentLocation(map, currentPosition, true);
                    }
                  }
                },
              );

              return () => {
                if (cleanup) {
                  cleanup();
                }
              };
            } else {
              const defaultPosition = store.getState().appData.appState
                .defaultPosition as {
                latitude: number;
                longitude: number;
                altitude: number;
              };
              if (defaultPosition) {
                updateCurrentLocation(map, defaultPosition, true);
              }
            }
          });
        });
      };

      const checkTileServer = async () => {
        try {
          const response = await fetch(
            "http://localhost:3001/mbtiles/0/0/0.png",
          );
          if (response.ok) {
            initializeMap(createOfflineMapStyle());
          } else {
            initializeMap(createOnlineMapStyle());
          }
        } catch {
          initializeMap(createOnlineMapStyle());
        }
      };

      if (useOfflineMap) {
        checkTileServer();
      } else {
        initializeMap(createOnlineMapStyle());
      }
    }
    return () => {
      cancelAllInteractions();

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        mapInitialized.current = false;
      }
    };
  }, [
    mapContainerRef,
    mapRef,
    mapInitialized,
    setMap,
    handleMarkerContextMenu,
  ]);
};
