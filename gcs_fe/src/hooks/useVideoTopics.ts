import { useCameraConfig } from "./useCameraConfig";

export const useVideoTopics = (enabled: boolean = true) => {
  return useCameraConfig(enabled);
};
