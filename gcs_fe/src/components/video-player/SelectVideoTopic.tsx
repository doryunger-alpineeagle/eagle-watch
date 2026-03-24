import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import { setSelectedTopic } from "../../store/videoTopicsSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { VideoStream } from "../../types/types";

interface SelectVideoTopicProps {
  className?: string;
  dropdownClassName?: string;
}

const SelectVideoTopic: React.FC<SelectVideoTopicProps> = ({
  className = "",
  dropdownClassName = "",
}) => {
  const videoStreams = useSelector(
    (state: RootState) => state.videoTopics?.topics ?? [],
  );
  const selectedTopic = useSelector(
    (state: RootState) => state.videoTopics?.selectedTopic,
  );

  const availableVideoStreams = useMemo(() => {
    return [...videoStreams].sort((a: VideoStream, b: VideoStream) =>
      a.displayName.localeCompare(b.displayName),
    );
  }, [videoStreams]);

  const dropdownItems = useMemo(() => {
    return availableVideoStreams.map((stream) => stream.displayName);
  }, [availableVideoStreams]);

  const headers = useMemo(() => {
    const uavSet = new Set<string>();

    availableVideoStreams.forEach((stream) => {
      const words = stream.displayName.split(/[\s-]+/);
      words.forEach((word) => {
        if (word.toLowerCase().startsWith("uav")) {
          uavSet.add(word);
        }
      });
    });

    return Array.from(uavSet).sort();
  }, [availableVideoStreams]);

  const handleTopicChange = (displayName: string) => {
    const selectedStream = availableVideoStreams.find(
      (stream) => stream.displayName === displayName,
    );
    if (selectedStream) {
      store.dispatch(setSelectedTopic(selectedStream));
    }
  };

  if (availableVideoStreams.length === 0) {
    return null;
  }

  return (
    <ComponentFactory
      type="dropdown"
      props={{
        items: dropdownItems,
        selectedItem: selectedTopic?.displayName || "",
        onChange: handleTopicChange,
        placeholder: "Select video feed",
        className,
        dropdownClassName,
        headers,
        id: "video-topic-select",
        name: "videoTopic",
      }}
    />
  );
};

export default SelectVideoTopic;
