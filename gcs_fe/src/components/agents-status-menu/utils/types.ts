import { NestedStoreObject } from "../../../types/types";

export type AgentWithStatus = NestedStoreObject & { _isActive: boolean };

export interface SignalData {
  channel_1?: number;
  channel_2?: number;
  channel_3?: number;
  channel_4?: number;
}
