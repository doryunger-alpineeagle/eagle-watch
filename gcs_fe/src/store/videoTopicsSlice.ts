import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { VideoStream } from "../types/types";

interface VideoTopicsState {
  topics: VideoStream[];
  selectedTopic: VideoStream | null;
  lastUpdated: number;
  error: string | null;
}

const initialState: VideoTopicsState = {
  topics: [],
  selectedTopic: null,
  lastUpdated: 0,
  error: null,
};

export const videoTopicsSlice = createSlice({
  name: "videoTopics",
  initialState,
  reducers: {
    setTopics: (state, action: PayloadAction<VideoStream[]>) => {
      state.topics = action.payload;
      state.lastUpdated = Date.now();
      state.error = null;
    },
    setSelectedTopic: (state, action: PayloadAction<VideoStream | null>) => {
      state.selectedTopic = action.payload;
    },
    setError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
    },
  },
});

export const { setTopics, setSelectedTopic, setError } =
  videoTopicsSlice.actions;

export default videoTopicsSlice.reducer;
