import { store } from "../../../store";
import { updateSwarmDetections } from "../../../store/swarmStoreSlice";
import { detectionMessages } from "../../commands/detectionMessages";

export const updateTargetAction = async (
  agentId: string,
  targetId: string,
  targetActionEnabled: boolean,
  source: string,
  actionType?: string,
) => {
  const swarmDetections = store.getState().swarmData.swarmDetections;
  if (!swarmDetections) return;

  const setPendingFlag = (pendingValue: boolean | undefined) => {
    const currentDetections = store.getState().swarmData.swarmDetections;
    if (!currentDetections) return false;

    const updatedDetections = { ...currentDetections };
    let foundDetection = false;

    for (const detectionKey of Object.keys(currentDetections)) {
      const detection = currentDetections[detectionKey];
      if (detection.track_id === targetId) {
        foundDetection = true;
        updatedDetections[detectionKey] = {
          ...detection,
          action_enabled: pendingValue,
        };
      }
    }

    if (!foundDetection) {
      console.warn("No detection found with track_id:", targetId);
      return false;
    }

    store.dispatch(updateSwarmDetections(updatedDetections));
    return true;
  };

  if (!setPendingFlag(targetActionEnabled)) {
    return;
  }

  try {
    detectionMessages.updateTargetAction(
      agentId,
      targetId,
      targetActionEnabled,
      source,
      actionType,
    );
  } catch (error) {
    console.error("Error updating target action:", error);
    setPendingFlag(undefined);
  }
};

export const updateFollowTargetAction = async (
  agentId: string,
  targetId: string,
  followEnabled: boolean,
  source: string,
) => {
  const swarmDetections = store.getState().swarmData.swarmDetections;
  if (!swarmDetections) return;

  const setPendingFlag = (pendingValue: boolean | undefined) => {
    const currentDetections = store.getState().swarmData.swarmDetections;
    if (!currentDetections) return false;

    const updatedDetections = { ...currentDetections };
    let foundDetection = false;

    for (const key of Object.keys(currentDetections)) {
      const detection = currentDetections[key];
      if (detection.track_id === targetId) {
        foundDetection = true;
        updatedDetections[key] = {
          ...detection,
          follow_action_enabled: pendingValue,
        };
      }
    }

    if (!foundDetection) {
      console.warn("No detection found with track_id:", targetId);
      return false;
    }

    store.dispatch(updateSwarmDetections(updatedDetections));
    return true;
  };

  if (!setPendingFlag(followEnabled)) {
    return;
  }

  console.log(
    `[FE_DEBUG] CLICK: updateFollowTargetAction agent=${agentId}, target=${targetId}, targetType=${typeof targetId}, enabled=${followEnabled}, ts=${Date.now()}`,
  );

  try {
    detectionMessages.updateTargetAction(
      agentId,
      targetId,
      followEnabled,
      source,
      "follow",
    );
  } catch (error) {
    console.error("Error updating follow target action:", error);
    setPendingFlag(undefined);
  }
};
