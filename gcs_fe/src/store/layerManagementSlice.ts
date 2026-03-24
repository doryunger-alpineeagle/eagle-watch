import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { layerManagerUtils } from "../utils/layerManagerUtils";

export const LAYER_TYPES = {
  BEAMS: "beams",
  PATHS: "paths",
  ALTITUDE: "altitude",
  DYNAMIC_FOV: "dynamic_fov",
} as const;

export type LayerType = (typeof LAYER_TYPES)[keyof typeof LAYER_TYPES];

export interface AgentLayerManager {
  [agentId: string]: LayerType[];
}

export interface LayerManagementState {
  agentLayers: AgentLayerManager;
}

const initialState: LayerManagementState = {
  agentLayers: {},
};

const layerManagementSlice = createSlice({
  name: "layerManagement",
  initialState,
  reducers: {
    addAgentToLayerManager(state, action: PayloadAction<string>) {
      layerManagerUtils.addAgentToLayerManager(state, action);
    },

    addLayerToAgent(
      state,
      action: PayloadAction<{ agentId: string; layerType: LayerType }>,
    ) {
      layerManagerUtils.addLayerToAgent(state, action);
    },

    removeLayerFromAgent(
      state,
      action: PayloadAction<{ agentId: string; layerType: LayerType }>,
    ) {
      layerManagerUtils.removeLayerFromAgent(state, action);
    },

    toggleLayerForAgent(
      state,
      action: PayloadAction<{ agentId: string; layerType: LayerType }>,
    ) {
      layerManagerUtils.toggleLayerForAgent(state, action);
    },

    removeAgentFromLayerManager(state, action: PayloadAction<string>) {
      layerManagerUtils.removeAgentFromLayerManager(state, action);
    },

    clearAllLayersForAgent(state, action: PayloadAction<string>) {
      layerManagerUtils.clearAllLayersForAgent(state, action);
    },

    clearLayerType(state, action: PayloadAction<LayerType>) {
      layerManagerUtils.clearLayerType(state, action);
    },

    clearAllAgentLayers(state) {
      state.agentLayers = {};
    },
  },
});

export const {
  addAgentToLayerManager,
  addLayerToAgent,
  removeLayerFromAgent,
  toggleLayerForAgent,
  removeAgentFromLayerManager,
  clearAllLayersForAgent,
  clearLayerType,
  clearAllAgentLayers,
} = layerManagementSlice.actions;

export default layerManagementSlice.reducer;
