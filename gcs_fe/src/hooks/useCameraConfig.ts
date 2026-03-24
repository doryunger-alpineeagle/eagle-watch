import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { setTopics, setError } from "../store/videoTopicsSlice";
import { VideoStream } from "../types/types";

interface CameraConfig {
  description: string;
  drones: Array<{
    id: string;
    ip: string;
    cameras: Array<{
      name: string;
      udpPort: number;
      heartbeatPort: number;
      tcpPort: number;
      httpPort: number;
    }>;
  }>;
}

export const useCameraConfig = (enabled: boolean = true) => {
  const dispatch = useDispatch();
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const loadCameraConfig = async () => {
      try {
        setIsLoading(true);

        // Get the camera config from environment variable
        // This will be set by the docker-compose based on version_configuration.json
        const cameraConfigEnv = process.env.REACT_APP_CAMERA_CONFIG;

        if (!cameraConfigEnv) {
          throw new Error("CAMERA_CONFIG environment variable not found");
        }

        const cameraConfig: CameraConfig = JSON.parse(cameraConfigEnv);

        // Convert camera config to video streams
        const videoStreams: VideoStream[] = [];

        cameraConfig.drones.forEach((drone) => {
          drone.cameras.forEach((camera) => {
            const streamId = `${drone.id}-${camera.name}`;
            const displayName = `${drone.id} - ${camera.name}`;

            videoStreams.push({
              id: streamId,
              displayName,
              httpPort: camera.httpPort,
              droneId: drone.id,
              cameraName: camera.name,
            });
          });
        });

        dispatch(setTopics(videoStreams));
        setIsLoading(false);
      } catch (error) {
        console.error("❌ Failed to load camera config:", error);
        dispatch(
          setError(
            error instanceof Error
              ? error.message
              : "Failed to load camera configuration",
          ),
        );
        setIsLoading(false);
      }
    };

    loadCameraConfig();
  }, [dispatch, enabled]);

  return { isLoading };
};
