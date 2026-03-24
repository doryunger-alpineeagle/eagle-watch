import React, { useMemo, useEffect } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { NestedStoreObject } from "../../types/types";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";
import { layerManagerUtils, LAYER_TYPES } from "../../utils/layerManagerUtils";
import { useMap } from "../../contexts/MapContext";
import { stateUpdateMessages } from "../../services/commands/stateMessages";

const SentinelLayersMenu: React.FC = () => {
  const { map } = useMap();
  const agentType = store.getState().appData.appState.agentType as string;

  const checkAgentHasRadar = (agentId: string): boolean => {
    const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;

    if (!radarPayload) {
      return false;
    }

    if (radarPayload === "*") {
      return true;
    }

    const allowedAgents = radarPayload.split(",").map((agent) => agent.trim());
    return allowedAgents.includes(agentId);
  };

  const activeAgents = useSelector(
    (state: RootState) => state.swarmData.activeNodes,
  );
  const missionDetails = useSelector(
    (state: RootState) => state.appData.appState.missionDetails,
  );
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );

  useSelector((state: RootState) => state.layerManagement.agentLayers);

  const processedAgentsData = useMemo(() => {
    if (swarmAgents && swarmAgents.length > 0) {
      const currentAgentsData = store.getState().swarmData.agentsData;
      return swarmAgents
        .map((agentId: string) => {
          const agent = currentAgentsData[agentId];
          if (agent && typeof agent === "object") {
            return { ...agent, name: agentId } as NestedStoreObject;
          }
          return null;
        })
        .filter((agent) => !!agent);
    }
    return [];
  }, [swarmAgents]);

  useEffect(() => {
    if (!swarmAgents) {
      if (
        (missionDetails as NestedStoreObject)?.currentStep ===
          "sentinelLayers" ||
        store.getState().appData.appState.isAgentPathToggleOpen
      ) {
        setTimeout(() => {
          store.dispatch(
            setAppState({
              isAgentPathToggleOpen: false,
              missionDetails: {
                ...(missionDetails as NestedStoreObject),
                currentStep: "",
              },
            }),
          );
        }, 0);
      }
    }
  }, [swarmAgents, missionDetails]);

  const checkAgentsStatus = (
    agentName: string,
    activeAgents: string[],
    agentType: string,
    returnIcon: boolean,
  ) => {
    if (returnIcon) {
      if (agentType === "uav") {
        return activeAgents && activeAgents.includes(agentName)
          ? "/icons/agent-icon.png"
          : "/icons/vtol-icon.png";
      }
      if (agentType === "mr") {
        return activeAgents && activeAgents.includes(agentName)
          ? "/icons/agent-mr-icon.png"
          : "/icons/mr-icon.png";
      }
      return "/icons/vtol-icon.png";
    }
    if (activeAgents && activeAgents.includes(agentName)) {
      return "ACTIVE";
    }
    return "OFFLINE";
  };

  const handleTogglePath = (agentId: string) => {
    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.PATHS);
  };

  const handleToggleAltitude = (agentId: string) => {
    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.ALTITUDE);
  };
  const handleToggleDynamicFovLayer = (agentId: string) => {
    const isCurrentlyEnabled = layerManagerUtils.hasLayer(
      agentId,
      LAYER_TYPES.DYNAMIC_FOV,
    );
    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.DYNAMIC_FOV);
    stateUpdateMessages.updateStateMode(agentId, {
      should_process_radar_beams: !isCurrentlyEnabled,
    });
  };

  const currentZoom = map?.getZoom() || 0;
  const isAltitudeDisabled = currentZoom < 12;
  const useAltitudeLayer = store.getState().featureFlags.useCollisionDetection;
  const useRadarBeams = store.getState().featureFlags.useRadarBeams;
  return (
    <>
      <div className="default-box-layout start">
        <div className="relative left-[6px] text-[24px] font-roboto font-bold text-textPrimary mb-[22px]">
          SENTINEL LAYERS
        </div>
        <ComponentFactory
          type="gridList"
          props={
            {
              type: "grid",
              divider: "bg-gray-200 h-[1px] w-[332px] mx-auto my-3",
              grids: processedAgentsData.map((agent) => ({
                rows: 1,
                columns: 2,
                cells: [
                  {
                    cellsItems: [
                      {
                        title: agent ? (agent.name as string) : "N/A",
                        titleClassName:
                          "font-roboto text-textPrimary text-[20px] relative left-[10px] flex items-center tracking-widest font-bold",
                        inline: true,
                        icon:
                          agent &&
                          checkAgentsStatus(
                            agent.name as string,
                            activeAgents,
                            agentType,
                            true,
                          ),
                        iconClassName: "w-[35px] h-[28px]",
                      },
                    ],
                    style: { width: "30%" },
                  },
                  {
                    cellsItems: [
                      {
                        title: "PATH",
                        inline: true,
                        className: "cell-item-stretch",
                        titleClassName:
                          "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold relative flex items-center mr-2",
                        toggle: {
                          checked: layerManagerUtils.hasLayer(
                            agent?.name as string,
                            LAYER_TYPES.PATHS,
                          ),
                          onChange: () =>
                            handleTogglePath(agent?.name as string),
                          className: "flex justify-center",
                        },
                      },
                      ...(useAltitudeLayer
                        ? [
                            {
                              title: "ALTITUDE",
                              className: "cell-item-stretch",
                              titleClassName:
                                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold relative flex items-center mr-2",
                              toggle: {
                                checked: layerManagerUtils.hasLayer(
                                  agent?.name as string,
                                  LAYER_TYPES.ALTITUDE,
                                ),
                                onChange: () =>
                                  handleToggleAltitude(agent?.name as string),
                                className: "flex justify-center",
                                disabled: isAltitudeDisabled,
                              },
                            },
                          ]
                        : []),
                      ...(useRadarBeams &&
                      checkAgentHasRadar(agent?.name as string)
                        ? [
                            {
                              title: "DYNAMIC FOV",
                              className: "cell-item-stretch",
                              titleClassName:
                                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold relative flex items-center mr-2",
                              toggle: {
                                checked: layerManagerUtils.hasLayer(
                                  agent?.name as string,
                                  LAYER_TYPES.DYNAMIC_FOV,
                                ),
                                onChange: () =>
                                  handleToggleDynamicFovLayer(
                                    agent?.name as string,
                                  ),
                                className: "flex justify-center",
                              },
                            },
                          ]
                        : []),
                    ],
                    className:
                      "flex flex-col items-stretch justify-center space-y-3 pl-4 pr-4 pt-1",
                    style: { width: "90%" },
                  },
                ],
              })),
            } as GridListProps
          }
        />
      </div>
    </>
  );
};

export default SentinelLayersMenu;
