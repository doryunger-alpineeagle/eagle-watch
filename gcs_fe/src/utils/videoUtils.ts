import { VideoStream } from "../types/types";

/**
 * Maps a video stream to the corresponding HTTP stream URL
 * @param videoStream - The video stream object
 * @returns The HTTP stream URL
 */
export const mapVideoStreamToUrl = (videoStream: VideoStream): string => {
  const streamUrl = `http://localhost:${videoStream.httpPort}`;

  return streamUrl;
};
