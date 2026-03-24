import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export interface AgentOperation {
  status: "pending" | "completed" | "failed";
  timestamp: number;
}

export interface AgentManagementState {
  agentsRemoval: Record<string, AgentOperation>;
  agentsAddition: Record<string, AgentOperation>;
}

const initialState: AgentManagementState = {
  agentsRemoval: {},
  agentsAddition: {},
};

const agentManagementSlice = createSlice({
  name: "agentManagement",
  initialState,
  reducers: {
    addAgentRemoval: (state, action: PayloadAction<string>) => {
      const agentId = action.payload;
      state.agentsRemoval[agentId] = {
        status: "pending",
        timestamp: Date.now(),
      };
    },
    updateAgentRemovalStatus: (
      state,
      action: PayloadAction<{
        agentId: string;
        status: AgentOperation["status"];
      }>,
    ) => {
      const { agentId, status } = action.payload;
      if (state.agentsRemoval[agentId]) {
        state.agentsRemoval[agentId].status = status;
        state.agentsRemoval[agentId].timestamp = Date.now();
      }
    },
    removeAgentRemoval: (state, action: PayloadAction<string>) => {
      const agentId = action.payload;
      delete state.agentsRemoval[agentId];
    },

    addAgentAddition: (state, action: PayloadAction<string>) => {
      const agentId = action.payload;
      state.agentsAddition[agentId] = {
        status: "pending",
        timestamp: Date.now(),
      };
    },
    updateAgentAdditionStatus: (
      state,
      action: PayloadAction<{
        agentId: string;
        status: AgentOperation["status"];
      }>,
    ) => {
      const { agentId, status } = action.payload;
      if (state.agentsAddition[agentId]) {
        state.agentsAddition[agentId].status = status;
        state.agentsAddition[agentId].timestamp = Date.now();
      }
    },
    removeAgentAddition: (state, action: PayloadAction<string>) => {
      const agentId = action.payload;
      delete state.agentsAddition[agentId];
    },

    cleanupCompletedOperations: (state) => {
      const fiveSecondsAgo = Date.now() - 5000;

      Object.keys(state.agentsRemoval).forEach((agentId) => {
        if (
          state.agentsRemoval[agentId].status === "completed" &&
          state.agentsRemoval[agentId].timestamp < fiveSecondsAgo
        ) {
          delete state.agentsRemoval[agentId];
        }
      });

      Object.keys(state.agentsAddition).forEach((agentId) => {
        if (
          state.agentsAddition[agentId].status === "completed" &&
          state.agentsAddition[agentId].timestamp < fiveSecondsAgo
        ) {
          delete state.agentsAddition[agentId];
        }
      });
    },

    clearAllOperations: (state) => {
      state.agentsRemoval = {};
      state.agentsAddition = {};
    },
  },
});

export const {
  addAgentRemoval,
  updateAgentRemovalStatus,
  removeAgentRemoval,
  addAgentAddition,
  updateAgentAdditionStatus,
  removeAgentAddition,
  cleanupCompletedOperations,
  clearAllOperations,
} = agentManagementSlice.actions;

export default agentManagementSlice.reducer;
