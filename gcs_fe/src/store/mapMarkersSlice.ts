import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { CircleIntersection } from "../utils/geometryUtils";

export interface MapMarker {
  id: string;
  position: [number, number];
  label: number;
  layerId: string;
  radius?: number;
  altitude?: number;
  altitudeDisplay?: number;
  scanning?: boolean;
  orbiting?: boolean;
  isRemoved?: boolean;
  isFollowing?: boolean;
  followedDetectionKey?: string;
}

export interface OverlayState {
  isVisible: boolean;
  position: { x: number; y: number } | null;
  text: string;
  color?: string;
}

export interface MarkerDistanceData {
  nearestDroneName: string;
  nearestDronePosition: [number, number];
  distance: number;
}

export interface MapMarkersState {
  markers: MapMarker[];
  markerDistances: Record<string, MarkerDistanceData>;
  overlayState: {
    hover: OverlayState;
    resize: OverlayState;
    altitude: OverlayState;
    disabledStates: {
      hover: boolean;
      resize: boolean;
      altitude: boolean;
    };
  };
  isAtEditSession: boolean;
  scanningMarker: string | null;
  latestEditedMarker: string | null;
  overlappedDetections: CircleIntersection[];
}

const initialState: MapMarkersState = {
  markers: [],
  markerDistances: {},
  overlayState: {
    hover: {
      isVisible: false,
      position: null,
      text: "",
    },
    resize: {
      isVisible: false,
      position: null,
      text: "",
      color: "#FFFFFF",
    },
    altitude: {
      isVisible: false,
      position: null,
      text: "",
      color: "#FFFFFF",
    },
    disabledStates: {
      hover: false,
      resize: false,
      altitude: false,
    },
  },
  isAtEditSession: false,
  scanningMarker: null,
  latestEditedMarker: null,
  overlappedDetections: [],
};

const mapMarkersSlice = createSlice({
  name: "mapMarkers",
  initialState,
  reducers: {
    addMapMarker(state, action: PayloadAction<MapMarker>) {
      if (!state.markers) {
        state.markers = [];
      }
      state.markers.push(action.payload);
    },
    removeMapMarker(state, action: PayloadAction<string>) {
      if (state.markers) {
        state.markers = state.markers.filter(
          (marker) => marker.id !== action.payload,
        );

        if (state.scanningMarker === action.payload) {
          state.scanningMarker = null;
        }
      }

      if (state.markerDistances && state.markerDistances[action.payload]) {
        delete state.markerDistances[action.payload];
      }
    },
    updateMapMarkers(state, action: PayloadAction<MapMarker[]>) {
      const normalizedMarkers = action.payload.map((marker) => {
        const currentMarker = state.markers.find((m) => m.id === marker.id);
        const markerWithoutRemoved = Object.fromEntries(
          Object.entries(marker).filter(([key]) => key !== "isRemoved"),
        ) as Omit<MapMarker, "isRemoved">;
        return {
          ...markerWithoutRemoved,
          scanning: marker.scanning ?? currentMarker?.scanning ?? false,
          orbiting: marker.orbiting ?? currentMarker?.orbiting ?? false,
        };
      });

      state.markers = normalizedMarkers;

      if (
        state.scanningMarker &&
        !normalizedMarkers.find((m) => m.id === state.scanningMarker)
      ) {
        state.scanningMarker = null;
      }
    },
    setIsAtEditSession(state, action: PayloadAction<boolean>) {
      state.isAtEditSession = action.payload;
      if (action.payload) {
        state.overlayState.disabledStates.hover = true;
      } else {
        state.overlayState.disabledStates.hover = false;
        state.overlayState.disabledStates.resize = false;
        state.overlayState.disabledStates.altitude = false;
      }
    },
    setOverlayState(
      state,
      action: PayloadAction<{
        type: "hover" | "resize" | "altitude";
        isVisible: boolean;
        position: { x: number; y: number } | null;
        text: string;
        color?: string;
      }>,
    ) {
      const { type, isVisible, position, text, color } = action.payload;

      if (!state.overlayState) {
        state.overlayState = {
          hover: { isVisible: false, position: null, text: "" },
          resize: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          altitude: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          disabledStates: {
            hover: false,
            resize: false,
            altitude: false,
          },
        };
      }

      state.overlayState[type] = {
        isVisible,
        position,
        text,
        color: color || "#FFFFFF",
      };
    },
    setOverlayDisabled(state, action: PayloadAction<boolean>) {
      if (!state.overlayState) {
        state.overlayState = {
          hover: { isVisible: false, position: null, text: "" },
          resize: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          altitude: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          disabledStates: {
            hover: false,
            resize: false,
            altitude: false,
          },
        };
      }

      state.overlayState.disabledStates.hover = action.payload;
      state.overlayState.disabledStates.resize = action.payload;
      state.overlayState.disabledStates.altitude = action.payload;
    },
    setHoverTextOverlay(
      state,
      action: PayloadAction<{
        isVisible: boolean;
        screenPosition: { x: number; y: number } | null;
        text: string;
      }>,
    ) {
      const { isVisible, screenPosition, text } = action.payload;

      if (!state.overlayState) {
        state.overlayState = {
          hover: { isVisible: false, position: null, text: "" },
          resize: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          altitude: {
            isVisible: false,
            position: null,
            text: "",
            color: "#FFFFFF",
          },
          disabledStates: {
            hover: false,
            resize: false,
            altitude: false,
          },
        };
      }

      state.overlayState.hover = {
        isVisible,
        position: screenPosition,
        text,
      };
    },
    resetOverlayState(state) {
      state.isAtEditSession = false;
      if (state.overlayState) {
        state.overlayState.disabledStates.hover = false;
        state.overlayState.disabledStates.resize = false;
        state.overlayState.disabledStates.altitude = false;
        state.overlayState.hover = {
          isVisible: false,
          position: null,
          text: "",
        };
        state.overlayState.resize = {
          isVisible: false,
          position: null,
          text: "",
          color: "#FFFFFF",
        };
        state.overlayState.altitude = {
          isVisible: false,
          position: null,
          text: "",
          color: "#FFFFFF",
        };
      }
    },
    updateMarkerScanning(
      state,
      action: PayloadAction<{ markerId: string; scanning: boolean }>,
    ) {
      const marker = state.markers.find(
        (m) => m.id === action.payload.markerId,
      );

      if (marker) {
        if (action.payload.scanning) {
          state.markers.forEach((m) => {
            m.scanning = false;
          });
          marker.scanning = true;
          state.scanningMarker = action.payload.markerId;
        } else {
          marker.scanning = false;
          if (state.scanningMarker === action.payload.markerId) {
            state.scanningMarker = null;
          }
        }
      } else if (action.payload.markerId.startsWith("detection-")) {
        if (action.payload.scanning) {
          state.markers.forEach((m) => {
            m.scanning = false;
          });
          state.scanningMarker = action.payload.markerId;
        } else {
          if (state.scanningMarker === action.payload.markerId) {
            state.scanningMarker = null;
          }
        }
      }
    },
    updateMarkerOrbiting(
      state,
      action: PayloadAction<{ markerId: string; orbiting: boolean }>,
    ) {
      const marker = state.markers.find(
        (m) => m.id === action.payload.markerId,
      );

      if (marker) {
        marker.orbiting = action.payload.orbiting;
      }
    },
    updateMarkerDistances(
      state,
      action: PayloadAction<Record<string, MarkerDistanceData>>,
    ) {
      state.markerDistances = action.payload;
    },
    setLatestEditedMarker(state, action: PayloadAction<string | null>) {
      state.latestEditedMarker = action.payload;
    },
    updateOverlappedDetections(
      state,
      action: PayloadAction<CircleIntersection[]>,
    ) {
      state.overlappedDetections = action.payload;
    },
    resetMapMarkers(state) {
      state.markers = [];
      state.markerDistances = {};
      state.overlayState = {
        hover: {
          isVisible: false,
          position: null,
          text: "",
        },
        resize: {
          isVisible: false,
          position: null,
          text: "",
          color: "#FFFFFF",
        },
        altitude: {
          isVisible: false,
          position: null,
          text: "",
          color: "#FFFFFF",
        },
        disabledStates: {
          hover: false,
          resize: false,
          altitude: false,
        },
      };
      state.isAtEditSession = false;
      state.scanningMarker = null;
      state.latestEditedMarker = null;
      state.overlappedDetections = [];
    },
  },
});

export const {
  addMapMarker,
  removeMapMarker,
  updateMapMarkers,
  setIsAtEditSession,
  setOverlayState,
  setOverlayDisabled,
  setHoverTextOverlay,
  resetOverlayState,
  updateMarkerScanning,
  updateMarkerOrbiting,
  updateMarkerDistances,
  setLatestEditedMarker,
  updateOverlappedDetections,
  resetMapMarkers,
} = mapMarkersSlice.actions;

export default mapMarkersSlice.reducer;

export const selectMapMarkers = (state: { mapMarkers: MapMarkersState }) =>
  state.mapMarkers.markers;

export const selectScanningMarker = (state: { mapMarkers: MapMarkersState }) =>
  state.mapMarkers.scanningMarker;

export const selectLatestEditedMarker = (state: {
  mapMarkers: MapMarkersState;
}) => state.mapMarkers.latestEditedMarker;

export const selectOverlappedDetections = (state: {
  mapMarkers: MapMarkersState;
}) => state.mapMarkers.overlappedDetections;
