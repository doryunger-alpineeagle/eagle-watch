import { createSlice, PayloadAction } from "@reduxjs/toolkit";

const FEATURE_FLAGS = {
  MAP_VIDEO: false,
} as const;

export interface FeatureFlagsState {
  mapVideo: boolean;
  isDebugMode: boolean;
  isDemoMode: boolean;
  isMissionMode: boolean;
  isTestMode: boolean;
  isSwarmMode: boolean;
  isTutorialMode: boolean;
  useMapMarkers: boolean;
  useMapButtons: boolean;
  useRadarBeams: boolean;
  useTimeTracking: boolean;
  useCollisionDetection: boolean;
  useEaglePilotIntegration: boolean;
  useTargetBubble: boolean;
  useSilvusData: boolean;
  useHotKeys: boolean;
  allowCommands: boolean;
  useDetectionClusterPopup: boolean;
}

const initialState: FeatureFlagsState = {
  mapVideo: FEATURE_FLAGS.MAP_VIDEO,
  isDebugMode: false,
  isDemoMode: process.env.REACT_APP_IS_DEMO_MODE === "true",
  isMissionMode: process.env.REACT_APP_IS_MISSION_MODE === "true",
  isTestMode: process.env.REACT_APP_IS_TEST_MODE === "true",
  isSwarmMode: process.env.REACT_APP_IS_SWARM_MODE === "true",
  isTutorialMode: process.env.REACT_APP_TUTORIAL_MODE === "true",
  useMapMarkers: process.env.REACT_APP_MAP_MARKERS === "true",
  useMapButtons: process.env.REACT_APP_MAP_BUTTONS === "true",
  useRadarBeams: process.env.REACT_APP_RADAR_BEAMS === "true",
  useTimeTracking: process.env.REACT_APP_TIME_TRACKING === "true",
  useCollisionDetection: process.env.REACT_APP_COLLISION_DETECTION === "true",
  useEaglePilotIntegration:
    process.env.REACT_APP_EAGLE_PILOT_INTEGRATION === "true",
  useTargetBubble: process.env.REACT_APP_TARGET_BUBBLE === "true",
  useSilvusData: process.env.REACT_APP_USE_SILVUS_DATA === "true",
  useHotKeys: process.env.REACT_APP_HOT_KEYS === "true",
  allowCommands: process.env.REACT_APP_ALLOW_COMMANDS === "true",
  useDetectionClusterPopup:
    process.env.REACT_APP_DETECTION_CLUSTER_POPUP !== "false",
};

const featureFlagsSlice = createSlice({
  name: "featureFlags",
  initialState,
  reducers: {
    setMapVideo: (state, action: PayloadAction<boolean>) => {
      state.mapVideo = action.payload;
    },
    toggleMapVideo: (state) => {
      state.mapVideo = !state.mapVideo;
    },
    setDebugMode: (state, action: PayloadAction<boolean>) => {
      state.isDebugMode = action.payload;
    },
    setDemoMode: (state, action: PayloadAction<boolean>) => {
      state.isDemoMode = action.payload;
    },
    setMissionMode: (state, action: PayloadAction<boolean>) => {
      state.isMissionMode = action.payload;
    },
    setTestMode: (state, action: PayloadAction<boolean>) => {
      state.isTestMode = action.payload;
    },
    setSwarmMode: (state, action: PayloadAction<boolean>) => {
      state.isSwarmMode = action.payload;
    },
    setTutorialMode: (state, action: PayloadAction<boolean>) => {
      state.isTutorialMode = action.payload;
    },
    setUseMapMarkers: (state, action: PayloadAction<boolean>) => {
      state.useMapMarkers = action.payload;
    },
    setUseMapButtons: (state, action: PayloadAction<boolean>) => {
      state.useMapButtons = action.payload;
    },
    setUseRadarBeams: (state, action: PayloadAction<boolean>) => {
      state.useRadarBeams = action.payload;
    },
    setUseTimeTracking: (state, action: PayloadAction<boolean>) => {
      state.useTimeTracking = action.payload;
    },
    setUseCollisionDetection: (state, action: PayloadAction<boolean>) => {
      state.useCollisionDetection = action.payload;
    },
    setUseEaglePilotIntegration: (state, action: PayloadAction<boolean>) => {
      state.useEaglePilotIntegration = action.payload;
    },
    setUseTargetBubble: (state, action: PayloadAction<boolean>) => {
      state.useTargetBubble = action.payload;
    },
    setUseSilvusData: (state, action: PayloadAction<boolean>) => {
      state.useSilvusData = action.payload;
    },
    setUseHotKeys: (state, action: PayloadAction<boolean>) => {
      state.useHotKeys = action.payload;
    },
    setAllowCommands: (state, action: PayloadAction<boolean>) => {
      state.allowCommands = action.payload;
    },
    setUseDetectionClusterPopup: (state, action: PayloadAction<boolean>) => {
      state.useDetectionClusterPopup = action.payload;
    },
    resetFeatureFlags: () => initialState,
  },
});

export const {
  setMapVideo,
  toggleMapVideo,
  setDebugMode,
  setDemoMode,
  setMissionMode,
  setTestMode,
  setSwarmMode,
  setTutorialMode,
  setUseMapMarkers,
  setUseMapButtons,
  setUseRadarBeams,
  setUseTimeTracking,
  setUseCollisionDetection,
  setUseEaglePilotIntegration,
  resetFeatureFlags,
  setUseTargetBubble,
  setUseSilvusData,
  setUseHotKeys,
  setAllowCommands,
  setUseDetectionClusterPopup,
} = featureFlagsSlice.actions;
export default featureFlagsSlice.reducer;
