import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { AgentStatusState, ProcessedAgentData } from "../types";

const initialState: AgentStatusState = {
  processedData: {},
};

const agentStatusSlice = createSlice({
  name: "agentStatus",
  initialState,
  reducers: {
    updateProcessedAgentData(
      state,
      action: PayloadAction<{ agentId: string; data: ProcessedAgentData }>,
    ) {
      state.processedData[action.payload.agentId] = action.payload.data;
    },
    clearProcessedAgentData(state, action: PayloadAction<string>) {
      delete state.processedData[action.payload];
    },
    clearAllProcessedData(state) {
      state.processedData = {};
    },
  },
});

export const {
  updateProcessedAgentData,
  clearProcessedAgentData,
  clearAllProcessedData,
} = agentStatusSlice.actions;

export default agentStatusSlice.reducer;
