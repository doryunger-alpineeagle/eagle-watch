import store from "../store";
import { manageDataCommands } from "../services/commands/manageDataCommands";
import {
  updateSwarmDetections,
  addToDetectionBlacklist,
  clearDetectionBlacklist,
} from "../store/swarmStoreSlice";

export const dataUtils = {
  removeAllDetections: () => {
    const state = store.getState();
    const swarmDetections = state.swarmData.swarmDetections;

    if (!swarmDetections || Object.keys(swarmDetections).length === 0) {
      return;
    }

    const swarmAgents = state.swarmData.swarmAgents;
    if (!swarmAgents || !Array.isArray(swarmAgents)) {
      return;
    }

    const sentinelDetectionIds = Object.keys(swarmDetections).filter(
      (detectionId) => {
        const detection = swarmDetections[detectionId];
        return detection && detection.source === "sentinel";
      },
    );

    if (sentinelDetectionIds.length > 0) {
      store.dispatch(addToDetectionBlacklist(sentinelDetectionIds));
    }

    store.dispatch(updateSwarmDetections({}));

    setTimeout(() => {
      swarmAgents.forEach((agentName: string) => {
        manageDataCommands.removeData([agentName, "detections"]);
      });
    }, 100);

    setTimeout(() => {
      store.dispatch(clearDetectionBlacklist());
    }, 3000);
  },
};
