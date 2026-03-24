import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import { VideoStream } from "../../types/types";
import { mapVideoStreamToUrl } from "../../utils/videoUtils";
import { pipIcon } from "../map/map-utils/svgCreator";
import { setSelectedTopic } from "../../store/videoTopicsSlice";
import SelectVideoTopic from "./SelectVideoTopic";

const VIDEO_WIDTH = 1440;
const VIDEO_HEIGHT = 1080;
const BLANK_SRC =
  "data:text/html,<body style='margin:0;background:#000'></body>";

interface SplitScreenVideoManagerProps {
  agentIds?: string[];
  onClose?: () => void;
}

export const SplitScreenVideoManager: React.FC<
  SplitScreenVideoManagerProps
> = ({ agentIds, onClose }) => {
  const [selectedVideoStream, setSelectedVideoStream] =
    useState<VideoStream | null>(null);
  const [userHasInteracted, setUserHasInteracted] = useState(false);
  const [calculatedDimensions, setCalculatedDimensions] = useState({
    width: VIDEO_WIDTH,
    height: VIDEO_HEIGHT,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const dimensionTimerRef = useRef<NodeJS.Timeout | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const dimensionUpdateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const selectedVideoStreamRef = useRef<VideoStream | null>(null);
  const retryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const retryCountRef = useRef(0);
  const MAX_RETRIES = 15;
  const RETRY_BASE_DELAY = 2000;

  // Calculate dimensions that fit within container while maintaining aspect ratio
  const calculateDimensions = useCallback(() => {
    if (!containerRef.current) return;

    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    if (containerWidth <= 0 || containerHeight <= 0) return;

    if (dimensionUpdateTimerRef.current) {
      clearTimeout(dimensionUpdateTimerRef.current);
    }

    dimensionUpdateTimerRef.current = setTimeout(() => {
      setCalculatedDimensions((prev: { width: number; height: number }) => {
        if (
          Math.abs(prev.width - containerWidth) > 10 ||
          Math.abs(prev.height - containerHeight) > 10
        ) {
          return { width: containerWidth, height: containerHeight };
        }
        return prev;
      });
    }, 150);
  }, []);

  // Calculate initial dimensions
  useEffect(() => {
    const timer = setTimeout(() => {
      calculateDimensions();
    }, 500); // Reduced initial delay

    return () => clearTimeout(timer);
  }, [calculateDimensions]);

  // Handle resize with debounce
  useEffect(() => {
    const resizeObserver = new ResizeObserver(() => {
      if (dimensionTimerRef.current) {
        clearTimeout(dimensionTimerRef.current);
      }

      dimensionTimerRef.current = setTimeout(() => {
        calculateDimensions();
      }, 500); // Reduced debounce time
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      if (dimensionTimerRef.current) {
        clearTimeout(dimensionTimerRef.current);
      }
      if (dimensionUpdateTimerRef.current) {
        clearTimeout(dimensionUpdateTimerRef.current);
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, [calculateDimensions]);

  const iframeDimensions = useMemo(() => {
    const availableWidth = calculatedDimensions.width * 0.98;
    const availableHeight = calculatedDimensions.height * 0.98;
    const aspectRatio = VIDEO_WIDTH / VIDEO_HEIGHT;

    let width: number;
    let height: number;
    if (availableWidth / availableHeight > aspectRatio) {
      height = availableHeight;
      width = availableHeight * aspectRatio;
    } else {
      width = availableWidth;
      height = availableWidth / aspectRatio;
    }

    return { width: Math.floor(width), height: Math.floor(height) };
  }, [calculatedDimensions]);

  const iframeSrc = useMemo(() => {
    if (!selectedVideoStream) {
      retryCountRef.current = 0;
      return null;
    }

    return mapVideoStreamToUrl(selectedVideoStream);
  }, [selectedVideoStream]);

  const retryStream = useCallback(() => {
    if (
      retryCountRef.current >= MAX_RETRIES ||
      !iframeSrc ||
      !iframeRef.current
    ) {
      return;
    }
    retryCountRef.current += 1;
    const delay = Math.min(
      RETRY_BASE_DELAY * Math.pow(1.3, retryCountRef.current - 1),
      10000,
    );
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      if (iframeRef.current && iframeSrc) {
        iframeRef.current.src = `${iframeSrc}?t=${Date.now()}`;
      }
    }, delay);
  }, [iframeSrc]);

  useEffect(() => {
    selectedVideoStreamRef.current = selectedVideoStream;
    retryCountRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [selectedVideoStream]);

  // Force iframe to refresh when src changes to ensure video displays
  useEffect(() => {
    if (selectedVideoStream && iframeSrc && iframeRef.current) {
      const iframe = iframeRef.current;

      // Only refresh if we have a significant change in src
      const timer = setTimeout(() => {
        const currentSrc = iframe.src;
        if (currentSrc !== iframeSrc) {
          // Direct assignment instead of forcing blank state
          iframe.src = iframeSrc;
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [iframeSrc, selectedVideoStream?.id]);

  const videoStreams = useSelector(
    (state: RootState) => state.videoTopics?.topics ?? [],
  );
  const selectedTopicFromRedux = useSelector(
    (state: RootState) => state.videoTopics?.selectedTopic,
  );

  // Filter video topics based on provided agentIds if any
  const availableVideoStreams = useMemo(() => {
    // Show all available topics for testing
    const filtered = [...videoStreams].sort((a: VideoStream, b: VideoStream) =>
      a.displayName.localeCompare(b.displayName),
    );

    return filtered;
  }, [videoStreams, agentIds]);

  useEffect(() => {
    if (selectedTopicFromRedux) {
      if (selectedVideoStream?.id !== selectedTopicFromRedux.id) {
        setUserHasInteracted(true);
        handleVideoStreamSelect(selectedTopicFromRedux);
      }
    }
  }, [selectedTopicFromRedux]);

  useEffect(() => {
    if (
      !userHasInteracted &&
      availableVideoStreams.length > 0 &&
      !selectedVideoStream &&
      calculatedDimensions.width > 320
    ) {
      const timer = setTimeout(() => {
        const firstStream = availableVideoStreams[0];
        store.dispatch(setSelectedTopic(firstStream));
      }, 800);

      return () => clearTimeout(timer);
    }
  }, [
    availableVideoStreams,
    userHasInteracted,
    selectedVideoStream,
    calculatedDimensions.width,
  ]);

  const handleVideoStreamSelect = useCallback(
    (videoStream: VideoStream) => {
      setUserHasInteracted(true);

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      retryCountRef.current = 0;

      const currentIframe = iframeRef.current;
      if (
        currentIframe &&
        currentIframe.src &&
        currentIframe.src !== BLANK_SRC
      ) {
        currentIframe.src = BLANK_SRC;
      }

      if (selectedVideoStream?.id === videoStream.id) {
        setSelectedVideoStream(null);
      } else {
        setSelectedVideoStream(videoStream);
      }
    },
    [selectedVideoStream?.id],
  );

  // Cleanup: Close video connection when component unmounts
  useLayoutEffect(() => {
    return () => {
      const streamToDeselect = selectedVideoStreamRef.current;
      const currentIframe = iframeRef.current;

      if (
        streamToDeselect &&
        currentIframe &&
        currentIframe.src &&
        currentIframe.src !== BLANK_SRC
      ) {
        currentIframe.src = BLANK_SRC;
      }
    };
  }, []);

  if (availableVideoStreams.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500 bg-black">
        No video streams available
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-black pt-[5vh]">
      <div className="bg-black/50 backdrop-blur-sm rounded-lg mx-3 my-2 px-3 py-2 flex items-center relative z-50">
        <div className="flex items-center justify-center gap-6 w-full">
          <span className="font-roboto text-[18px] font-semibold text-textPrimary leading-none tracking-widest inline-block">
            AVAILABLE VIDEO FEEDS
          </span>
          <SelectVideoTopic />
          {onClose && (
            <button
              className="bg-iconButtonBackground hover:bg-menuItemBackground p-2 rounded-lg transition-colors duration-200 flex items-center border border-buttonOutline"
              onClick={onClose}
              title="Close fullscreen"
            >
              <div
                dangerouslySetInnerHTML={{ __html: pipIcon() }}
                className="w-5 h-5"
              />
            </button>
          )}
        </div>
      </div>

      <div
        className="flex-1 flex items-center justify-center relative overflow-hidden"
        ref={containerRef}
      >
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
          <img
            src="/img/AE_Logo_White_Logo_Only.png"
            alt="Alpine Eagle Logo"
            className="opacity-30 w-full h-full object-contain"
          />
        </div>
        {selectedVideoStream && iframeSrc ? (
          <div
            className="z-10 overflow-hidden"
            style={{
              width: `${iframeDimensions.width}px`,
              height: `${iframeDimensions.height}px`,
            }}
          >
            <iframe
              ref={iframeRef}
              key={selectedVideoStream.id}
              src={iframeSrc}
              scrolling="no"
              style={{
                width: `${VIDEO_WIDTH}px`,
                height: `${VIDEO_HEIGHT}px`,
                backgroundColor: "black",
                border: "none",
                overflow: "hidden",
                transform: `scale(${iframeDimensions.width / VIDEO_WIDTH})`,
                transformOrigin: "top left",
              }}
              onLoad={() => {
                retryCountRef.current = 0;
              }}
              onError={() => {
                retryStream();
              }}
            />
          </div>
        ) : (
          <div className="absolute top-[10%] left-1/2 transform -translate-x-1/2 text-white font-roboto text-[24px] font-semibold leading-none tracking-widest z-10">
            {selectedVideoStream &&
            (!iframeSrc || calculatedDimensions.width === 0)
              ? "Initializing video stream..."
              : ""}
          </div>
        )}
      </div>
    </div>
  );
};

export default SplitScreenVideoManager;
