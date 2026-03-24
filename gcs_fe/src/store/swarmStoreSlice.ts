import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import {
  ActiveAgentsResponseType,
  SwarmDataResponseType,
  SwarmDataType,
  DetectionData,
  DetectionCluster,
  SilvusNodeData,
  ProcessedFOVData,
} from "../types";

const initialState: SwarmDataType = {
  agentsData: {},
  swarmAgents: [],
  activeAgents: [],
  activeNodes: [],
  discoverableAgents: [],
  offlineAgents: [],
  swarmStatus: null,
  swarmDetections: {},
  silvusNodesData: {},
  silvusStatus: "system_down",
  agentYaws: {},
  lastUpdateSource: null,
  detectionBlacklist: [],
  processedFOVData: {},
  detectionClusters: [],
};

const swarmStoreSlice = createSlice({
  name: "swarmData",
  initialState,
  reducers: {
    updateSwarmData(state, action: PayloadAction<SwarmDataResponseType>) {
      state.agentsData = action.payload;
    },
    updateSwarmAgents(state, action: PayloadAction<string[]>) {
      state.swarmAgents = action.payload;
    },
    updateActiveNodes(state, action: PayloadAction<string[]>) {
      state.activeNodes = action.payload;
    },
    updateDiscoverableAgents(state, action: PayloadAction<string[]>) {
      state.discoverableAgents = action.payload;
    },
    updateActiveAgents(state, action: PayloadAction<ActiveAgentsResponseType>) {
      state.activeAgents = action.payload;
    },
    updateSwarmStatus(state, action: PayloadAction<string>) {
      state.swarmStatus = action.payload;
    },

    updateSwarmDetections(
      state,
      action: PayloadAction<Record<string, DetectionData>>,
    ) {
      state.swarmDetections = action.payload;
    },
    updateOfflineAgents(state, action: PayloadAction<string[]>) {
      state.offlineAgents = action.payload;
    },
    updateSilvusNodesData(
      state,
      action: PayloadAction<Record<string, SilvusNodeData>>,
    ) {
      const freshData = action.payload;
      const currentTime = Date.now();
      const updatedData: Record<string, SilvusNodeData> = {
        ...state.silvusNodesData,
      };

      Object.keys(updatedData).forEach((nodeId) => {
        if (!freshData[nodeId] && !updatedData[nodeId].stale) {
          updatedData[nodeId] = {
            ...updatedData[nodeId],
            stale: true,
            lastSeenTime: updatedData[nodeId].lastSeenTime || currentTime,
          };
        }
      });

      Object.entries(freshData).forEach(([nodeId, nodeData]) => {
        updatedData[nodeId] = {
          ...nodeData,
          stale: false,
          lastSeenTime: undefined,
        };
      });

      state.silvusNodesData = updatedData;
    },
    markStaleSilvusData(state, action: PayloadAction<string[]>) {
      const staleNodeIds = action.payload;
      const currentTime = Date.now();

      staleNodeIds.forEach((nodeId) => {
        if (state.silvusNodesData[nodeId]) {
          state.silvusNodesData[nodeId].stale = true;
          if (!state.silvusNodesData[nodeId].lastSeenTime) {
            state.silvusNodesData[nodeId].lastSeenTime = currentTime;
          }
        }
      });
    },
    clearStaleSilvusData(state) {
      state.silvusNodesData = {};
    },
    updateSilvusStatus(state, action: PayloadAction<string>) {
      state.silvusStatus = action.payload;
    },
    cleanupOldSilvusNodes(state) {
      const CLEANUP_TIMEOUT = 5 * 60 * 1000;
      const currentTime = Date.now();

      Object.keys(state.silvusNodesData).forEach((nodeId) => {
        const node = state.silvusNodesData[nodeId];
        if (
          node.stale &&
          node.lastSeenTime &&
          currentTime - node.lastSeenTime > CLEANUP_TIMEOUT
        ) {
          delete state.silvusNodesData[nodeId];
        }
      });
    },
    updateAgentYaw(
      state,
      action: PayloadAction<{ agentId: string; yaw: number }>,
    ) {
      state.agentYaws[action.payload.agentId] = action.payload.yaw;
    },
    updateAllAgentYaws(state, action: PayloadAction<Record<string, number>>) {
      state.agentYaws = { ...state.agentYaws, ...action.payload };
    },
    clearAgentYaws(state) {
      state.agentYaws = {};
    },
    setLastUpdateSource(
      state,
      action: PayloadAction<"swarmStatus" | "highRate" | null>,
    ) {
      state.lastUpdateSource = action.payload;
    },
    addToDetectionBlacklist(state, action: PayloadAction<string[]>) {
      const newIds = action.payload.filter(
        (id) => !state.detectionBlacklist.includes(id),
      );
      state.detectionBlacklist = [...state.detectionBlacklist, ...newIds];
    },
    clearDetectionBlacklist(state) {
      state.detectionBlacklist = [];
    },
    updateProcessedFOVData(
      state,
      action: PayloadAction<{ agentId: string; data: ProcessedFOVData | null }>,
    ) {
      if (action.payload.data === null) {
        delete state.processedFOVData[action.payload.agentId];
      } else {
        state.processedFOVData[action.payload.agentId] = action.payload.data;
      }
    },
    updateDetectionClusters(state, action: PayloadAction<DetectionCluster[]>) {
      state.detectionClusters = action.payload;
    },
  },
});

export const {
  updateSwarmData,
  updateActiveAgents,
  updateSwarmAgents,
  updateActiveNodes,
  updateDiscoverableAgents,
  updateSwarmStatus,
  updateSwarmDetections,
  updateOfflineAgents,
  updateSilvusNodesData,
  updateSilvusStatus,
  markStaleSilvusData,
  clearStaleSilvusData,
  cleanupOldSilvusNodes,
  updateAgentYaw,
  updateAllAgentYaws,
  clearAgentYaws,
  setLastUpdateSource,
  addToDetectionBlacklist,
  clearDetectionBlacklist,
  updateProcessedFOVData,
  updateDetectionClusters,
} = swarmStoreSlice.actions;

export default swarmStoreSlice.reducer;
