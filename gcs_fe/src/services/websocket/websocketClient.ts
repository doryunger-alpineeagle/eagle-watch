import {
  WSMessage,
  ReceivedWSMessage,
  WSUtilityMessage,
  AppReadyMessage,
  ActiveAgentsResponseType,
  ConfigResponseType,
  SwarmDataResponseType,
  NestedStoreObject,
  TargetMessage,
  SilvusNodeData,
  DetectionData,
  AgentPathPoint,
} from "../../types";
import store from "../../store";
import { resetFeatureFlags } from "../../store/featureFlagsSlice";
import {
  updateSwarmAgents,
  updateSwarmData,
  updateActiveAgents,
  updateActiveNodes,
  updateDiscoverableAgents,
  updateSwarmStatus,
  updateSwarmDetections,
  updateSilvusNodesData,
  updateSilvusStatus,
  markStaleSilvusData,
  setLastUpdateSource,
} from "../../store/swarmStoreSlice";
import { clearAgentErrors, autoMarkAsRead } from "../../store/alertsSlice";
import {
  processAgentData,
  attachSpeedToAgentData,
} from "../../utils/agentDataProcessor";
import { setCommandTypes, setMessageTypes } from "../../store/gcsTypesSlice";
import { setAppState } from "../../store/appDataSlice";
import { updateMarkerScanning } from "../../store/mapMarkersSlice";
import { addAgentToLayerManager } from "../../store/layerManagementSlice";
import { mapMarkersMessages } from "../commands/mapMarkers";
import { dataUtilityMessages } from "../commands/updateData";
import { swarmCommands } from "../commands/swarmCommands";
import { processAgentDetections } from "../controller/helpers";
import { createLatencySession } from "../../components/map/map-utils/deckgl/animation-test";
import { stateUpdateMessages } from "../commands/stateMessages";
import { layerManagerUtils, LAYER_TYPES } from "../../utils/layerManagerUtils";
import {
  invalidateStateOnReconnect,
  invalidateStateOnConnect,
} from "../utils/stateInvalidation";
import { calculateDistance } from "../../utils/geometryUtils";
import pathAccumulator from "../pathAccumulator";

const replaceNaNInString = (input: string) => input.replace(/\bNaN\b/g, "null");

const HOME_POSITION_UPDATE_THRESHOLD_METERS = 500;

type HomePosition = { latitude: number; longitude: number; altitude: number };

function parseAgentHome(agentData: unknown): HomePosition | null {
  const home =
    agentData && typeof agentData === "object"
      ? (agentData as Record<string, unknown>).home_position
      : undefined;
  if (
    !home ||
    typeof home !== "object" ||
    typeof (home as Record<string, unknown>).latitude !== "number" ||
    typeof (home as Record<string, unknown>).longitude !== "number" ||
    typeof (home as Record<string, unknown>).altitude !== "number"
  )
    return null;
  const lat = (home as Record<string, number>).latitude;
  const lon = (home as Record<string, number>).longitude;
  const alt = (home as Record<string, number>).altitude;
  if (lat === 0 && lon === 0) return null;
  return { latitude: lat, longitude: lon, altitude: alt };
}

function getSwarmHomeToApply(
  swarmData: SwarmDataResponseType,
  agents: string[] | undefined,
  currentHome: HomePosition | undefined,
): HomePosition | null {
  if (!agents || !Array.isArray(agents)) return null;
  const hasValidCurrent =
    currentHome && currentHome.latitude !== 0 && currentHome.longitude !== 0;
  const currentPoint = hasValidCurrent
    ? ([currentHome!.longitude, currentHome!.latitude] as [number, number])
    : null;

  for (const agentId of agents) {
    const agentData = swarmData[agentId];
    if (typeof agentData !== "object" || agentData === null) continue;
    const candidate = parseAgentHome(agentData);
    if (!candidate) continue;
    if (!hasValidCurrent || !currentPoint) return candidate;
    const distance = calculateDistance(currentPoint, [
      candidate.longitude,
      candidate.latitude,
    ]);
    if (distance > HOME_POSITION_UPDATE_THRESHOLD_METERS) return candidate;
  }
  return null;
}

const SILVUS_DATA_TIMEOUT = 10000;
const BEAMS_DATA_TIMEOUT = 10000;
const initializedAgents = new Set<string>();
let previousSwarmAgents: string[] = [];

const checkAndMarkStaleSilvusData = () => {
  const currentTime = Date.now();
  const silvusData = store.getState().swarmData.silvusNodesData;

  if (Object.keys(silvusData).length === 0) return;

  const staleNodeIds: string[] = [];
  Object.entries(silvusData).forEach(([nodeId, nodeData]) => {
    if (
      nodeData.timestamp &&
      typeof nodeData.timestamp === "number" &&
      !nodeData.stale
    ) {
      const age = currentTime - nodeData.timestamp * 1000;
      if (age > SILVUS_DATA_TIMEOUT) {
        staleNodeIds.push(nodeId);
      }
    }
  });

  if (staleNodeIds.length > 0) {
    store.dispatch(markStaleSilvusData(staleNodeIds));
  }
};

const checkAndClearStaleBeamsData = () => {
  const currentTime = Date.now();
  const agentsData = store.getState().swarmData.agentsData;

  Object.entries(agentsData).forEach(([agentId, agentData]) => {
    if (agentData && typeof agentData === "object") {
      const beamsEndpoints = (agentData as Record<string, unknown>)
        .beams_endpoints as
        | {
            properties?: { timestamp?: number };
          }
        | undefined;
      if (beamsEndpoints && beamsEndpoints.properties?.timestamp) {
        const age = currentTime - beamsEndpoints.properties.timestamp * 1000;
        if (age > BEAMS_DATA_TIMEOUT) {
          const updatedAgentData = { ...agentData };
          delete (updatedAgentData as Record<string, unknown>).beams_endpoints;
          store.dispatch(
            updateSwarmData({
              ...agentsData,
              [agentId]: updatedAgentData,
            }),
          );
        }
      }
    }
  });
};

const applyDetectionPathHydration = (
  detectionPaths: Record<string, unknown>,
) => {
  const currentDetections = store.getState().swarmData.swarmDetections || {};
  const mergedDetections: Record<string, DetectionData> = {
    ...currentDetections,
  };

  Object.entries(detectionPaths).forEach(([agentId, agentDetections]) => {
    if (
      !agentDetections ||
      typeof agentDetections !== "object" ||
      Array.isArray(agentDetections)
    ) {
      return;
    }

    Object.entries(agentDetections as Record<string, unknown>).forEach(
      ([trackId, detectionValue]) => {
        if (
          !detectionValue ||
          typeof detectionValue !== "object" ||
          Array.isArray(detectionValue)
        ) {
          return;
        }

        const detection = detectionValue as DetectionData;
        const detectionKey = `${agentId}_${trackId}`;
        const existing = mergedDetections[detectionKey];

        mergedDetections[detectionKey] = {
          ...(existing || {}),
          ...detection,
          track_id: String(trackId),
          path: Array.isArray(detection.path) ? detection.path : existing?.path,
        };
      },
    );
  });

  store.dispatch(updateSwarmDetections(mergedDetections));
};

class WebsocketClient {
  private messageHandlers: Array<
    (message: ReceivedWSMessage | ArrayBuffer) => void
  > = [];
  port: number;
  url: string;
  ws: WebSocket | null = null;
  reconnectAttempts: number = 0;
  maxReconnectAttempts: number = 5;
  isFirstConnection: boolean = true;

  constructor(port: number) {
    this.port = port;
    const hostname = window.location.hostname || "localhost";
    this.url = `ws://${hostname}:${port}`;
  }

  resetStoredData() {
    invalidateStateOnReconnect();
    initializedAgents.clear();
    previousSwarmAgents = [];
  }

  connect() {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.CONNECTING ||
        this.ws.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    this.ws = new WebSocket(this.url);
    this.ws.binaryType = "arraybuffer";
    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.isFirstConnection = false;

      store.dispatch(resetFeatureFlags());

      if (process.env.REACT_APP_IS_TEST_MODE === "true") {
        createLatencySession();

        store.dispatch(
          setAppState({
            orbit: null,
          }),
        );
      }

      invalidateStateOnConnect();
      initializedAgents.clear();
      previousSwarmAgents = [];

      if (process.env.REACT_APP_IS_SWARM_MODE === "true") {
        swarmCommands.requestEaglePilotStatus();
      }

      this.sendMessage({ type: "config" });
      this.sendMessage({ type: "map_markers_data" });
      this.sendMessage({ type: "app_ready", swarm_id: "swarm1" });

      const agentsWithBeams = layerManagerUtils.getAgentsWithLayer(
        LAYER_TYPES.BEAMS,
      );
      if (agentsWithBeams.length > 0) {
        agentsWithBeams.forEach((agentId: string) => {
          const hasDynamicFovLayer = layerManagerUtils.hasLayer(
            agentId,
            LAYER_TYPES.DYNAMIC_FOV,
          );

          if (!hasDynamicFovLayer) {
            stateUpdateMessages.updateStateMode(agentId, {
              is_debug_mode: false,
            });
          }
        });
        layerManagerUtils.clearLayerTypeAction(LAYER_TYPES.BEAMS);
      }
    };
    this.ws.onmessage = (event) => {
      if (typeof event.data !== "string") {
        const dataBuf = event.data as ArrayBuffer;
        this.messageHandlers.forEach((h) => h(dataBuf));
        return;
      }
      let message: ReceivedWSMessage;
      try {
        message = JSON.parse(event.data);
      } catch {
        message = JSON.parse(event.data.replace(/:\s*NaN(?=[,}])/g, ":0"));
      }
      this.handleMessage(message);
      this.messageHandlers.forEach((h) => h(message));
    };
    this.ws.onclose = () => {
      this.resetStoredData();
      this.reconnectAttempts++;
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        window.location.reload();
      } else {
        setTimeout(() => this.connect(), 2000);
      }
    };
  }

  sendMessage(
    message: WSMessage | WSUtilityMessage | TargetMessage | AppReadyMessage,
  ) {
    const maxRetries = 3;
    let attempts = 0;
    const trySendMessage = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        store.dispatch(setAppState({ websocketActive: true }));
        const messageString = JSON.stringify(message);
        this.ws.send(messageString);
      } else {
        attempts++;
        if (attempts < maxRetries) {
          setTimeout(trySendMessage, 1000);
        } else {
          store.dispatch(setAppState({ websocketActive: false }));
          this.connect();
        }
      }
    };

    trySendMessage();
  }

  onMessage(handler: (message: ReceivedWSMessage | ArrayBuffer) => void) {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }

  validateScanningMarkers(
    redisMarkers: Array<{ id: string; [key: string]: unknown }>,
  ) {
    const currentState = store.getState();
    const currentMarkers = currentState.mapMarkers.markers;
    const scanningMarkerId = currentState.mapMarkers.scanningMarker;

    if (currentMarkers.length > 0 && redisMarkers.length === 0) {
      dataUtilityMessages.updateMarkersData("BE", currentMarkers);
    }

    if (scanningMarkerId) {
      if (scanningMarkerId.startsWith("detection-")) {
        const detectionId = scanningMarkerId.replace("detection-", "");
        const swarmDetections = currentState.swarmData.swarmDetections;
        const detection = swarmDetections?.[detectionId];

        if (!detection) {
          store.dispatch(
            updateMarkerScanning({
              markerId: scanningMarkerId,
              scanning: false,
            }),
          );

          const detectionMarker = {
            id: scanningMarkerId,
            position: [0, 0] as [number, number],
            label: 1,
            layerId: `detection-layer-${detectionId}`,
            radius: 300,
            altitude: 0,
            scanning: false,
          };
          mapMarkersMessages.scanMarkerArea(detectionMarker, false);
        }
      } else {
        const scanningMarkerExistsInRedis = redisMarkers.some(
          (marker) => marker.id === scanningMarkerId,
        );

        if (!scanningMarkerExistsInRedis) {
          store.dispatch(
            updateMarkerScanning({
              markerId: scanningMarkerId,
              scanning: false,
            }),
          );
        }
      }
    }
  }

  handleMessage(message: ReceivedWSMessage) {
    const state = store.getState();
    const { MessageTypes } = state.gcsTypes;

    if (message.type === "mjpeg_frame") {
      return;
    }

    const msgRecord = message as Record<string, unknown>;
    if (msgRecord.agent_paths && typeof msgRecord.agent_paths === "object") {
      Object.entries(msgRecord.agent_paths as Record<string, unknown>).forEach(
        ([agentId, pathData]) => {
          if (Array.isArray(pathData)) {
            pathAccumulator.setPath(agentId, pathData as AgentPathPoint[]);
          }
        },
      );
    }
    if (
      msgRecord.detection_paths &&
      typeof msgRecord.detection_paths === "object"
    ) {
      applyDetectionPathHydration(
        msgRecord.detection_paths as Record<string, unknown>,
      );
    }

    const dataMessage = message as {
      type: string;
      data:
        | ActiveAgentsResponseType
        | ConfigResponseType
        | SwarmDataResponseType;
    };

    switch (dataMessage.type) {
      case MessageTypes.swarmStatus: {
        let swarmData = dataMessage.data;
        if (typeof swarmData === "string")
          swarmData = JSON.parse(swarmData) as SwarmDataResponseType;
        if (typeof swarmData === "string")
          swarmData = JSON.parse(replaceNaNInString(swarmData));

        const currentState = store.getState();
        if (!currentState.appData.appState.currentSwarm) {
          store.dispatch(setAppState({ currentSwarm: "swarm1" }));
        }
        store.dispatch(setLastUpdateSource("swarmStatus"));
        if (swarmData) {
          const currentSwarmData = store.getState().swarmData.agentsData;
          const updatedSwarmData: SwarmDataResponseType = {
            ...currentSwarmData,
          };

          Object.entries(swarmData as SwarmDataResponseType).forEach(
            ([key, value]) => {
              if (
                key === "agents" ||
                key === "active_nodes" ||
                key === "status"
              ) {
                updatedSwarmData[key] = value;
              } else if (value === undefined) {
                updatedSwarmData[key] = value;
              } else if (typeof value === "object" && value !== null) {
                if (Object.keys(value).length === 0) {
                  updatedSwarmData[key] = value;
                } else {
                  if (!updatedSwarmData[key])
                    updatedSwarmData[key] = {} as NestedStoreObject;

                  const mergedData = {
                    ...(updatedSwarmData[key] as NestedStoreObject),
                  } as NestedStoreObject;

                  Object.entries(value).forEach(([nestedKey, nestedValue]) => {
                    if (nestedValue === null || nestedValue === undefined) {
                      delete mergedData[nestedKey];
                    } else if (
                      typeof nestedValue === "object" &&
                      nestedValue !== null &&
                      !Array.isArray(nestedValue)
                    ) {
                      if (!mergedData[nestedKey]) {
                        mergedData[nestedKey] = {} as NestedStoreObject;
                      }
                      const nestedMerged = {
                        ...(mergedData[nestedKey] as NestedStoreObject),
                      } as NestedStoreObject;
                      const newNestedKeys = new Set(Object.keys(nestedValue));
                      Object.keys(nestedMerged).forEach((deepKey) => {
                        if (!newNestedKeys.has(deepKey)) {
                          delete nestedMerged[deepKey];
                        }
                      });
                      Object.entries(nestedValue).forEach(
                        ([deepKey, deepValue]) => {
                          if (deepValue === null || deepValue === undefined) {
                            delete nestedMerged[deepKey];
                          } else if (
                            typeof deepValue === "string" ||
                            typeof deepValue === "number" ||
                            typeof deepValue === "boolean" ||
                            (typeof deepValue === "object" &&
                              !Array.isArray(deepValue) &&
                              deepValue !== null)
                          ) {
                            nestedMerged[deepKey] = deepValue as
                              | string
                              | number
                              | boolean
                              | NestedStoreObject;
                          }
                        },
                      );
                      mergedData[nestedKey] = nestedMerged;
                    } else if (
                      typeof nestedValue === "string" ||
                      typeof nestedValue === "number" ||
                      typeof nestedValue === "boolean"
                    ) {
                      mergedData[nestedKey] = nestedValue;
                    }
                  });

                  updatedSwarmData[key] = mergedData;
                }
              }
            },
          );

          store.dispatch(updateSwarmData(updatedSwarmData));

          const agents = (swarmData as SwarmDataResponseType)[
            "agents"
          ] as string[];
          const currentHome = store.getState().appData.appState
            .defaultPosition as HomePosition | undefined;
          const homeToApply = getSwarmHomeToApply(
            updatedSwarmData,
            agents,
            currentHome,
          );
          if (homeToApply) {
            store.dispatch(
              setAppState({
                defaultPosition: homeToApply,
                currentPosition: homeToApply,
                updatedHomePosition: true,
              }),
            );
          }

          checkAndClearStaleBeamsData();
          const activeNodes = (swarmData as SwarmDataResponseType)[
            "active_nodes"
          ] as string[];
          const discoverableAgents = (swarmData as SwarmDataResponseType)[
            "discoverable_agents"
          ] as string[];
          store.dispatch(updateSwarmAgents(agents));
          store.dispatch(updateDiscoverableAgents(discoverableAgents || []));

          const removedAgents = previousSwarmAgents.filter(
            (agentId) => !agents.includes(agentId),
          );
          removedAgents.forEach((agentId) => {
            store.dispatch(clearAgentErrors(agentId));

            const alerts = store.getState().alerts.alerts;
            alerts.forEach((alert) => {
              if (alert.agentId === agentId && !alert.read) {
                store.dispatch(autoMarkAsRead(alert.id));
              }
            });
          });
          previousSwarmAgents = agents;

          agents.forEach((agentId) => {
            store.dispatch(addAgentToLayerManager(agentId));

            if (!initializedAgents.has(agentId)) {
              initializedAgents.add(agentId);

              if (
                layerManagerUtils.hasLayer(agentId, LAYER_TYPES.DYNAMIC_FOV)
              ) {
                stateUpdateMessages.updateStateMode(agentId, {
                  should_process_radar_beams: true,
                });
              }
            }
          });

          activeNodes.forEach((agentId) => {
            store.dispatch(addAgentToLayerManager(agentId));
          });
          const silvusNodesData = (swarmData as SwarmDataResponseType)[
            "silvus_nodes_data"
          ];
          const silvusStatus = (swarmData as SwarmDataResponseType)[
            "silvus_status"
          ];

          // Update Silvus status
          if (silvusStatus && typeof silvusStatus === "string") {
            store.dispatch(updateSilvusStatus(silvusStatus));
          } else {
            store.dispatch(updateSilvusStatus("system_down"));
          }

          // Update Silvus nodes data
          if (typeof silvusNodesData === "string") {
            try {
              const parsedData = JSON.parse(silvusNodesData) as Record<
                string,
                SilvusNodeData
              >;
              store.dispatch(updateSilvusNodesData(parsedData));
            } catch (e) {
              console.error("Failed to parse silvus_nodes_data:", e);
            }
          } else if (silvusNodesData && typeof silvusNodesData === "object") {
            store.dispatch(
              updateSilvusNodesData(
                silvusNodesData as unknown as Record<string, SilvusNodeData>,
              ),
            );
          }

          // Check for stale data after any Silvus update
          checkAndMarkStaleSilvusData();
          store.dispatch(
            updateActiveNodes(
              (swarmData as SwarmDataResponseType)["active_nodes"] as string[],
            ),
          );
          store.dispatch(
            updateSwarmStatus(
              (swarmData as SwarmDataResponseType)["status"] as string,
            ),
          );
          const systemIsReady = store.getState().appData.appState.systemIsReady;
          if (systemIsReady) {
            processAgentData(null, updatedSwarmData);
            agents.forEach((agentId) => {
              const currentAgentData = currentSwarmData[agentId] as
                | Record<string, unknown>
                | undefined;
              processAgentData(
                agentId,
                updatedSwarmData,
                currentAgentData,
                false,
              );
            });
          }
        }
        break;
      }
      case MessageTypes.activeAgents: {
        const activeAgents = dataMessage.data as ActiveAgentsResponseType;
        store.dispatch(updateActiveAgents(activeAgents));

        activeAgents.forEach((agentId) => {
          store.dispatch(addAgentToLayerManager(agentId));
        });

        store.dispatch(setAppState({ appReady: true }));
        break;
      }

      case MessageTypes.agentsHighRateData: {
        let highRateData = dataMessage.data;

        if (typeof highRateData === "string") {
          try {
            highRateData = JSON.parse(highRateData);
          } catch (error) {
            console.error("Failed to parse high-rate data:", error);
            return;
          }
        }

        if (highRateData) {
          store.dispatch(setLastUpdateSource("highRate"));
          const currentSwarmData = store.getState().swarmData.agentsData;
          const updatedSwarmData: SwarmDataResponseType = {
            ...currentSwarmData,
          };
          Object.entries(
            highRateData as Record<string, NestedStoreObject>,
          ).forEach(([agentId, agentData]) => {
            if (typeof agentData === "object" && agentData !== null) {
              if (!updatedSwarmData[agentId]) {
                updatedSwarmData[agentId] = {} as NestedStoreObject;
              }

              const mergedData = {
                ...(updatedSwarmData[agentId] as NestedStoreObject),
                ...agentData,
              } as NestedStoreObject;

              Object.keys(mergedData).forEach((key) => {
                if (mergedData[key] === null || mergedData[key] === undefined) {
                  delete mergedData[key];
                }
              });

              if (agentId.startsWith("uav")) {
                const currentAgentData = currentSwarmData[agentId] as
                  | Record<string, unknown>
                  | undefined;
                updatedSwarmData[agentId] = attachSpeedToAgentData(
                  agentId,
                  mergedData,
                  currentAgentData,
                ) as NestedStoreObject;
              } else {
                updatedSwarmData[agentId] = mergedData;
              }
            }
          });

          Object.entries(
            highRateData as Record<string, NestedStoreObject>,
          ).forEach(([agentId, agentData]) => {
            if (agentData && typeof agentData === "object") {
              const globalPos = (agentData as Record<string, unknown>)
                .global_position as
                | { lat: number; lon: number; alt?: number; hgl?: number }
                | undefined;
              if (globalPos) {
                pathAccumulator.addPosition(agentId, globalPos);
              }
              if (updatedSwarmData[agentId]) {
                (updatedSwarmData[agentId] as NestedStoreObject).agent_path =
                  pathAccumulator.getPath(
                    agentId,
                  ) as unknown as NestedStoreObject;
              }
            }
          });

          if (Object.keys(highRateData).length > 0) {
            store.dispatch(updateSwarmData(updatedSwarmData));
            checkAndClearStaleBeamsData();

            const hasDetections = Object.values(updatedSwarmData).some(
              (agentData) =>
                agentData &&
                typeof agentData === "object" &&
                "detections" in agentData,
            );

            if (hasDetections) {
              const state = store.getState();
              const detectionBlacklist =
                state.swarmData.detectionBlacklist || [];
              const currentDetections = state.swarmData.swarmDetections || {};

              const filteredDetections: Record<string, DetectionData> = {};
              Object.keys(currentDetections).forEach((detectionId) => {
                if (!detectionBlacklist.includes(detectionId)) {
                  filteredDetections[detectionId] =
                    currentDetections[detectionId];
                }
              });

              if (
                Object.keys(filteredDetections).length !==
                Object.keys(currentDetections).length
              ) {
                store.dispatch(updateSwarmDetections(filteredDetections));
              }
            }

            processAgentDetections(updatedSwarmData);
          }
        }
        break;
      }

      case "config": {
        const messageData = dataMessage.data as ConfigResponseType;
        if (messageData.commandTypes && messageData.messageTypes) {
          store.dispatch(
            setCommandTypes({
              CommandTypes: messageData.commandTypes,
            }),
          );
          store.dispatch(
            setMessageTypes({
              MessageTypes: messageData.messageTypes,
            }),
          );
        }
        break;
      }
      case "map_markers_data": {
        const markersData = dataMessage.data as unknown as Array<{
          id: string;
          [key: string]: unknown;
        }>;
        this.validateScanningMarkers(markersData);
        break;
      }
      case MessageTypes.eaglePilotStatus: {
        const eaglePilotStatus = dataMessage.data as {
          result?: string;
          active?: boolean;
        };
        if (eaglePilotStatus.result === "Command message has been sent") {
          break;
        }

        const backendIsActive = eaglePilotStatus.active === true;
        const currentState = store.getState().appData.appState;
        const currentIsActive = currentState.eaglePilotActive;
        const currentStartTime = currentState.eaglePilotStartTime;

        if (backendIsActive && !currentIsActive) {
          store.dispatch(
            setAppState({
              eaglePilotActive: true,
              eaglePilotStartTime: currentStartTime || Date.now(),
            }),
          );
        } else if (!backendIsActive && currentIsActive) {
          store.dispatch(
            setAppState({
              eaglePilotActive: false,
              eaglePilotStartTime: null,
            }),
          );
        }

        break;
      }
      default:
        break;
    }
  }
}

export default WebsocketClient;
