export interface SignalData {
  channel_1?: number;
  channel_2?: number;
  channel_3?: number;
  channel_4?: number;
}

export interface SilvusNodeData {
  node_label: string;
  tof: number;
  age: number;
  distance: number;
  signal_strength: SignalData;
  total_air_time: number;
  timestamp: number;
  stale?: boolean;
  lastSeenTime?: number;
}

export interface RadarFieldOfViewConfiguration {
  azimuth_min: number;
  azimuth_max: number;
  elevation_min: number;
  elevation_max: number;
  radar_mount_angle: number;
  visualization_range: number;
  max_beams: number;
  fov_offset: number;
  timestamp?: number;
}

export interface VideoStream {
  id: string;
  displayName: string;
  httpPort: number;
  droneId: string;
  cameraName: string;
}

export type PushedMissionType = {
  command: {
    command_type: string;
    payload: MessagePayload | null;
  };
  minimum_waypoint: number;
  deployed_agents: string[];
  exception_agents: string[];
  id: number;
};

export type AlertType =
  | "LOW_BATTERY"
  | "CRITICAL_BATTERY"
  | "GPS_DATA_UNAVAILABLE"
  | "GPS_LOST"
  | "GPS_WEAK"
  | "AGENT_OFFLINE"
  | "SILVUS_DATA_UNAVAILABLE"
  | "SIGNAL_CRITICAL"
  | "SIGNAL_WEAK"
  | "HOME_DISTANCE_CRITICAL"
  | "SWARM_NO_AGENTS"
  | "SWARM_ALL_OFFLINE"
  | "VISNAV_ACTIVE"
  | "MONITORING_FAILURE"
  | "MONITORING";

export type AlertSeverity = "info" | "warning" | "critical";

export type AgentStatusTab = "overview" | "energy" | "communication";

export interface AlertObject {
  id: string;
  agentId: string;
  alertType: AlertType;
  message: string;
  timestamp: number;
  formattedTimestamp: string;
  severity: AlertSeverity;
  read: boolean;
  targetTab: AgentStatusTab;
  section?: string;
  airframeComponent?: string;
}

export interface AlertOccurrence {
  count: number;
  firstSeen: number;
  lastSeen: number;
  resolvedAt?: number;
}

export interface AlertsState {
  alerts: AlertObject[];
  errors: ErrorsState;
  occurrenceTracking: Record<string, AlertOccurrence>;
}

export interface AgentErrors {
  lowBattery: boolean;
  criticalBattery: boolean;
  gpsDataUnavailable: boolean;
  gpsLost: boolean;
  gpsWeak: boolean;
  agentOffline: boolean;
  silvusDataUnavailable: boolean;
  signalCritical: boolean;
  signalWeak: boolean;
  homeDistanceCritical: boolean;
  visnavActive: boolean;
}

export interface SwarmErrors {
  noAgents: boolean;
  allOffline: boolean;
}

export interface ErrorsState {
  agents: Record<string, AgentErrors>;
  swarm: SwarmErrors;
}

export type AgentDataStatus =
  | "ok"
  | "weak"
  | "lost"
  | "critical"
  | "low"
  | "medium"
  | "strong"
  | "online"
  | "offline"
  | "good"
  | "poor";

export interface ProcessedBatteryData {
  value: number | null;
  display: string;
  status: "ok" | "low" | "critical";
  rawData?: Record<string, unknown>;
}

export interface ProcessedGPSData {
  value: string;
  display: string;
  status: "good" | "weak" | "lost";
  rawData?: Record<string, unknown>;
}

export interface ProcessedSignalData {
  value: number | null;
  display: string;
  status: "strong" | "medium" | "weak";
  rawData?: Record<string, unknown>;
}

export interface ProcessedConnectionData {
  status: "online" | "offline";
  display: string;
  rawData?: Record<string, unknown>;
}

export interface ProcessedSpeedData {
  value: number | null;
  display: string;
  status: "moving" | "stationary" | "unknown";
  rawData?: Record<string, unknown>;
}

export interface ProcessedAgentData {
  battery: ProcessedBatteryData;
  gps: ProcessedGPSData;
  signal: ProcessedSignalData;
  connection: ProcessedConnectionData;
  speed: ProcessedSpeedData;
}

export type AgentStatusState = {
  processedData: Record<string, ProcessedAgentData>;
};

export interface ProcessedFOVData {
  startAngle: number;
  endAngle: number;
  firstNormalizedAngle: number;
  lastNormalizedAngle: number;
  angleSpread: number;
  maxDistance: number;
  minAltitude: number;
  maxAltitude: number;
  radarOrigin: [number, number];
}

export type DetectionCluster = {
  detectionIds: string[];
  center: [number, number];
};

export type SwarmDataType = {
  agentsData: SwarmDataResponseType;
  swarmAgents: string[];
  activeAgents: ActiveAgentsResponseType;
  activeNodes: string[];
  discoverableAgents: string[];
  swarmStatus: string | null;
  offlineAgents: string[] | null;
  swarmDetections: Record<string, DetectionData>;
  silvusNodesData: Record<string, SilvusNodeData>;
  silvusStatus: string;
  agentYaws: Record<string, number>;
  lastUpdateSource: "swarmStatus" | "highRate" | null;
  detectionBlacklist: string[];
  processedFOVData: Record<string, ProcessedFOVData>;
  detectionClusters: DetectionCluster[];
};

export type MessagePayload = {
  [key: string]:
    | string
    | number
    | boolean
    | Array<string>
    | Array<{ [key: string]: string | number | boolean }>
    | { [key: string]: string | number | boolean }
    | CommandMessage[][]
    | MessagePayload
    | PushedMissionType
    | PushedMissionType[];
};

export type CommandMessage = {
  lon: number;
  lat: number;
  alt: number;
  command: number;
};
export type WaypointsArray = {
  lat: number;
  lon: number;
  alt: number;
}[];

export type MissionWaypoints = {
  lat: number;
  lon: number;
  alt: number;
  command: number;
}[][];

export type RecievedResponseDataType = {
  [key: string]:
    | string
    | number
    | boolean
    | Array<string>
    | Array<{ [key: string]: string | number | boolean }>;
};
export type TargetMessage = {
  type: string;
  payload: {
    agent_id: string;
    target_id: string;
    action_enabled: boolean;
    source: string;
    action_type?: string;
  };
};
export type MapMarker = {
  id: string;
  position: [number, number];
  label: number;
  layerId: string;
  radius?: number;
  altitude?: number;
  scanning?: boolean;
  orbiting?: boolean;
};
export type MarkerDataAction = {
  type: string;
  payload: {
    agent_id: string;
    data: MapMarker;
    command_type?: string;
  };
};
export type MarkersDataMessage = {
  type: string;
  payload: {
    agent_id: string;
    key: string;
    data: MapMarker[];
  };
};

export type StateModeUpdateMessage = {
  type: string;
  payload: {
    agent_id: string;
    data: { [state: string]: string | boolean | number };
  };
};

export type UpdateDataMessage = {
  type: string;
  payload: {
    agent_id: string;
    data: { [key: string]: string | number | boolean };
  };
};
export type WSMessage = {
  type: string;
  command_type: string;
  agent_id: string;
  payload: MessagePayload;
};

export type MissionCommandsMessage = {
  command_type: string;
  payload: MessagePayload;
};

export type WSUtilityMessage = {
  type: string;
};

export type AppReadyMessage = {
  type: string;
  swarm_id: string;
};
export interface NestedStoreObject {
  [key: string]: string | number | boolean | NestedStoreObject;
}

export type ActiveAgentsResponseType = string[];
export type ConfigResponseType = Record<string, Record<string, string>>;
export type GeneralSwarmData = {
  [swarmKey: string]: {
    [key: string]:
      | string
      | string[]
      | Record<string, string | number | string[]>;
  };
};
export type SwarmDataResponseType = {
  [key: string]:
    | string
    | string[]
    | number
    | { [key: string]: string | number | string[] | boolean }
    | NestedStoreObject
    | SwarmDataResponseType;
};
export type SwarmAgentsDataType = {
  [key: string]: {
    [dataKey: string]:
      | number
      | string
      | string[]
      | { [anotherKey: string]: string | number | string[] };
  };
};
export type VideoMessage = {
  type: "mjpeg_frame";
  agent_id: string;
  data_base64: string;
  metadata?: {
    timestamp_sec: number;
    timestamp_nanosec: number;
  };
};
export type ReceivedWSMessage =
  | {
      type: string;
      data:
        | ActiveAgentsResponseType
        | ConfigResponseType
        | SwarmDataResponseType;
    }
  | VideoMessage;

export type DetectionData = {
  track_id: string;
  latitude: number;
  longitude: number;
  altitude: number;
  heading?: number;
  potentially_stale?: boolean;
  velocity?: number;
  horizontal_velocity?: number;
  action_enabled?: boolean;
  follow_action_enabled?: boolean;
  source?: string;
  object_class?: string;
  creation_timestamp?: number;
  last_update?: number;
  first_detected?: number;
  actions?: {
    isConfirmed?: boolean;
    isApproached?: boolean;
  };
  path?: {
    latitude: number;
    longitude: number;
    altitude: number;
  }[];
  is_confirmed?: boolean;
  is_approaching?: boolean;
  is_follow?: boolean;
};

export type AgentPathPoint = {
  lat: number;
  lon: number;
  alt?: number;
  timestamp?: number;
};

export type AgentPathData = AgentPathPoint[];

export type ManageDataMessage = {
  type: string;
  payload: {
    action: "REMOVE" | "UPDATE";
    criteria: string[];
    value?: unknown;
    agent_id?: string;
  };
};
