import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import { layerManagerUtils, LAYER_TYPES } from "../../utils/layerManagerUtils";
import { useMap } from "../../contexts/MapContext";
import { stateUpdateMessages } from "../../services/commands/stateMessages";

interface AgentLayersTabProps {
  agentId: string;
}

const AgentLayersTab: React.FC<AgentLayersTabProps> = ({ agentId }) => {
  const { map } = useMap();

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

  const handleTogglePath = () => {
    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.PATHS);
  };

  const handleToggleAltitude = () => {
    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.ALTITUDE);
  };

  const handleToggleDynamicFovLayer = () => {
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
  const agentLayers = useSelector(
    (state: RootState) => state.layerManagement.agentLayers,
  );

  const grid = useMemo(
    () => ({
      rows: 1,
      columns: 1,
      cells: [
        {
          cellsItems: [
            {
              title: "PATH",
              inline: true,
              className: "cell-item-stretch",
              titleClassName:
                "font-roboto text-textPrimary text-[1rem] mt-[0.3125rem] font-extrabold relative flex items-center mr-2",
              toggle: {
                checked: layerManagerUtils.hasLayer(agentId, LAYER_TYPES.PATHS),
                onChange: handleTogglePath,
                className: "flex justify-center",
              },
            },
            ...(useAltitudeLayer
              ? [
                  {
                    title: "ALTITUDE",
                    className: "cell-item-stretch",
                    titleClassName:
                      "font-roboto text-textPrimary text-[1rem] mt-[0.3125rem] font-extrabold relative flex items-center mr-2",
                    toggle: {
                      checked: layerManagerUtils.hasLayer(
                        agentId,
                        LAYER_TYPES.ALTITUDE,
                      ),
                      onChange: handleToggleAltitude,
                      className: "flex justify-center",
                      disabled: isAltitudeDisabled,
                    },
                  },
                ]
              : []),
            ...(useRadarBeams && checkAgentHasRadar(agentId)
              ? [
                  {
                    title: "DYNAMIC FOV",
                    className: "cell-item-stretch",
                    titleClassName:
                      "font-roboto text-textPrimary text-[1rem] mt-[0.3125rem] font-extrabold relative flex items-center mr-2",
                    toggle: {
                      checked: layerManagerUtils.hasLayer(
                        agentId,
                        LAYER_TYPES.DYNAMIC_FOV,
                      ),
                      onChange: handleToggleDynamicFovLayer,
                      className: "flex justify-center",
                    },
                  },
                ]
              : []),
          ],
          className:
            "flex flex-col items-stretch justify-center space-y-3 pl-4 pr-4 pt-1",
        },
      ],
    }),
    [agentId, useAltitudeLayer, useRadarBeams, isAltitudeDisabled, agentLayers],
  );

  return (
    <div className="agent-tabbed-menu-content">
      <ComponentFactory
        type="gridList"
        props={
          {
            type: "grid",
            grids: [grid],
          } as GridListProps
        }
      />
    </div>
  );
};

export default React.memo(AgentLayersTab);
