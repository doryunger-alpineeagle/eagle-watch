import {
  LayerType,
  LayerManagementState,
  toggleLayerForAgent,
  clearLayerType as clearLayerTypeAction,
} from "../store/layerManagementSlice";
import { PayloadAction } from "@reduxjs/toolkit";
import store from "../store";

export const LAYER_TYPES = {
  BEAMS: "beams",
  PATHS: "paths",
  ALTITUDE: "altitude",
  DYNAMIC_FOV: "dynamic_fov",
} as const;

export const layerManagerUtils = {
  addAgentToLayerManager(
    state: LayerManagementState,
    action: PayloadAction<string>,
  ) {
    const agentId = action.payload;
    const useRadarBeams = process.env.REACT_APP_RADAR_BEAMS === "true";
    const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
    const shouldHaveRadar =
      useRadarBeams &&
      !!radarPayload &&
      (radarPayload === "*" ||
        radarPayload
          .split(",")
          .map((agent) => agent.trim())
          .includes(agentId));

    if (!state.agentLayers[agentId]) {
      state.agentLayers[agentId] = shouldHaveRadar
        ? [LAYER_TYPES.DYNAMIC_FOV]
        : [];
    }
  },

  addLayerToAgent(
    state: LayerManagementState,
    action: PayloadAction<{ agentId: string; layerType: LayerType }>,
  ) {
    const { agentId, layerType } = action.payload;
    if (!state.agentLayers[agentId]) {
      state.agentLayers[agentId] = [];
    }
    if (!state.agentLayers[agentId].includes(layerType)) {
      state.agentLayers[agentId].push(layerType);
    }
  },

  removeLayerFromAgent(
    state: LayerManagementState,
    action: PayloadAction<{ agentId: string; layerType: LayerType }>,
  ) {
    const { agentId, layerType } = action.payload;
    if (state.agentLayers[agentId]) {
      state.agentLayers[agentId] = state.agentLayers[agentId].filter(
        (layer) => layer !== layerType,
      );
    }
  },

  toggleLayerForAgent(
    state: LayerManagementState,
    action: PayloadAction<{ agentId: string; layerType: LayerType }>,
  ) {
    const { agentId, layerType } = action.payload;
    if (!state.agentLayers[agentId]) {
      state.agentLayers[agentId] = [];
    }
    const hasLayer = state.agentLayers[agentId].includes(layerType);
    if (hasLayer) {
      state.agentLayers[agentId] = state.agentLayers[agentId].filter(
        (layer) => layer !== layerType,
      );
    } else {
      state.agentLayers[agentId].push(layerType);
    }
  },

  removeAgentFromLayerManager(
    state: LayerManagementState,
    action: PayloadAction<string>,
  ) {
    const agentId = action.payload;
    delete state.agentLayers[agentId];
  },

  clearAllLayersForAgent(
    state: LayerManagementState,
    action: PayloadAction<string>,
  ) {
    const agentId = action.payload;
    if (state.agentLayers[agentId]) {
      state.agentLayers[agentId] = [];
    }
  },

  clearLayerType(
    state: LayerManagementState,
    action: PayloadAction<LayerType>,
  ) {
    const layerType = action.payload;
    Object.keys(state.agentLayers).forEach((agentId) => {
      if (state.agentLayers[agentId].includes(layerType)) {
        state.agentLayers[agentId] = state.agentLayers[agentId].filter(
          (layer) => layer !== layerType,
        );
      }
    });
  },

  getLayerManager: (state: LayerManagementState) => {
    return state.agentLayers || {};
  },

  hasLayer: (agentId: string, layerType: LayerType): boolean => {
    const state = store.getState().layerManagement;
    const layerManager = layerManagerUtils.getLayerManager(state);

    if (!layerManager[agentId] && layerType === LAYER_TYPES.DYNAMIC_FOV) {
      const useRadarBeams = process.env.REACT_APP_RADAR_BEAMS === "true";
      const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
      return (
        useRadarBeams &&
        !!radarPayload &&
        (radarPayload === "*" ||
          radarPayload
            .split(",")
            .map((agent) => agent.trim())
            .includes(agentId))
      );
    }

    return layerManager[agentId]?.includes(layerType) || false;
  },

  getAgentsWithLayer: (layerType: LayerType): string[] => {
    const state = store.getState().layerManagement;
    const layerManager = layerManagerUtils.getLayerManager(state);
    return Object.keys(layerManager).filter((agentId) =>
      layerManager[agentId].includes(layerType),
    );
  },

  toggleLayer: (agentId: string, layerType: LayerType): void => {
    store.dispatch(toggleLayerForAgent({ agentId, layerType }));
  },

  clearLayerTypeAction: (layerType: LayerType): void => {
    store.dispatch(clearLayerTypeAction(layerType));
  },
};
