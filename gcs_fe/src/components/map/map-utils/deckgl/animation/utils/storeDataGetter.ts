import { store } from "../../../../../../store";
import { StoreData } from "../types";

export const getStoreData = (): StoreData => {
  const state = store.getState();
  return {
    agentsData: state.swarmData.agentsData,
    swarmAgents: state.swarmData.swarmAgents,
    activeNodes: state.swarmData.activeNodes,
    swarmDetections: state.swarmData.swarmDetections,
    offlineAgents: state.swarmData.offlineAgents || [],
    agentYaws: state.swarmData.agentYaws,
    lastUpdateSource: state.swarmData.lastUpdateSource,
  };
};
