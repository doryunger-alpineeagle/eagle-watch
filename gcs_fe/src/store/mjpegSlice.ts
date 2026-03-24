import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface MJPEGState {
  frames: {
    [agentId: string]: string; // Base64 encoded JPEG data
  };
  lastUpdated: {
    [agentId: string]: number; // Timestamp
  };
}

const initialState: MJPEGState = {
  frames: {},
  lastUpdated: {},
};

export const mjpegSlice = createSlice({
  name: "mjpeg",
  initialState,
  reducers: {
    updateFrame: (
      state,
      action: PayloadAction<{ agentId: string; data: string }>,
    ) => {
      const { agentId, data } = action.payload;
      state.frames[agentId] = data;
      state.lastUpdated[agentId] = Date.now();
    },
    clearFrames: (state) => {
      state.frames = {};
      state.lastUpdated = {};
    },
    clearAgentFrame: (state, action: PayloadAction<string>) => {
      const agentId = action.payload;
      delete state.frames[agentId];
      delete state.lastUpdated[agentId];
    },
  },
});

export const { updateFrame, clearFrames, clearAgentFrame } = mjpegSlice.actions;

export default mjpegSlice.reducer;
