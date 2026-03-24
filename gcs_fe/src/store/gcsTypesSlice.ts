import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface EnumsState {
  CommandTypes: Record<string, string>;
  MessageTypes: Record<string, string>;
}

const initialState: EnumsState = {
  CommandTypes: {},
  MessageTypes: {},
};

const gcsTtypesSlice = createSlice({
  name: "gcsTypes",
  initialState,
  reducers: {
    setCommandTypes(
      state,
      action: PayloadAction<Record<string, Record<string, string>>>,
    ) {
      state.CommandTypes = action.payload.CommandTypes;
    },
    setMessageTypes(
      state,
      action: PayloadAction<Record<string, Record<string, string>>>,
    ) {
      state.MessageTypes = action.payload.MessageTypes;
    },
  },
});

export const { setCommandTypes, setMessageTypes } = gcsTtypesSlice.actions;

export default gcsTtypesSlice.reducer;
