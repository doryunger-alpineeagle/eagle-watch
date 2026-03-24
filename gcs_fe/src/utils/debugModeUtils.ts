import store from "../store";
import { setAppState } from "../store/appDataSlice";
import { stateUpdateMessages } from "../services/commands/stateMessages";
import { layerManagerUtils, LAYER_TYPES } from "./layerManagerUtils";

export const handleDebugModeToggle = () => {
  const currentDebugMode = store.getState().appData.appState
    .isDebugMode as boolean;
  const newDebugMode = !currentDebugMode;

  if (currentDebugMode && !newDebugMode) {
    const state = store.getState();
    const debugLayers = (state.appData.mapState.debugLayers as string[]) || [];

    const updates: Record<string, boolean> = {
      isDebugMode: newDebugMode,
    };

    if (debugLayers.includes("agent-radar-beams")) {
      const agentsWithBeams = layerManagerUtils.getAgentsWithLayer(
        LAYER_TYPES.BEAMS,
      );
      if (agentsWithBeams.length > 0) {
        layerManagerUtils.clearLayerTypeAction(LAYER_TYPES.BEAMS);
      }
    }

    store.dispatch(setAppState(updates));

    const swarmAgents = store.getState().swarmData.swarmAgents || [];
    const agentsData = store.getState().swarmData.agentsData || {};

    swarmAgents.forEach((agentId: string) => {
      const agentData = agentsData[agentId];
      const hasDynamicFovLayer = layerManagerUtils.hasLayer(
        agentId,
        LAYER_TYPES.DYNAMIC_FOV,
      );

      if (
        agentData &&
        typeof agentData === "object" &&
        "agent_debug_mode" in agentData &&
        agentData.agent_debug_mode === true &&
        !hasDynamicFovLayer
      ) {
        stateUpdateMessages.updateStateMode(agentId, { is_debug_mode: false });
      }
    });
  } else {
    store.dispatch(setAppState({ isDebugMode: newDebugMode }));
  }
};
