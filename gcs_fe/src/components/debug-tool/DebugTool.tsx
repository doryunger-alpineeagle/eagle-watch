import React, {
  useMemo,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { NestedStoreObject } from "../../types/types";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";
import { stateUpdateMessages } from "../../services/commands/stateMessages";
import { layerManagerUtils, LAYER_TYPES } from "../../utils/layerManagerUtils";
import DraggableWindow from "../../components-factory/layout/DraggableWindow";

interface DebugToolProps {
  agentId?: string;
}

const DebugToolComponent: React.FC<DebugToolProps> = ({ agentId }) => {
  const debugToolAgentId = useSelector(
    (state: RootState) =>
      state.appData.appState.debugToolAgentId as string | null,
  );

  const selectedAgentId = agentId || debugToolAgentId || "";

  const checkAgentHasRadar = (agentId: string): boolean => {
    const radarPayload = process.env.REACT_APP_RADAR_PAYLOAD;
    if (!radarPayload) return false;
    if (radarPayload === "*") return true;
    const allowedAgents = radarPayload.split(",").map((agent) => agent.trim());
    return allowedAgents.includes(agentId);
  };

  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );

  useSelector((state: RootState) => state.layerManagement.agentLayers);

  const agent = useMemo(() => {
    if (!selectedAgentId || !agentsData[selectedAgentId]) return null;
    const agentData = agentsData[selectedAgentId];
    if (
      agentData &&
      typeof agentData === "object" &&
      !Array.isArray(agentData)
    ) {
      return { ...agentData, name: selectedAgentId } as NestedStoreObject;
    }
    return null;
  }, [selectedAgentId, agentsData]);

  const createStableRadarComponent = useMemo(() => {
    return (agentId: string) => ({
      componentFactory: {
        type: "button",
        props: {
          label: ["ARTIFICIAL HORIZON", "ARTIFICIAL HORIZON"],
          onClick: () => {},
          buttonType: "collapsibleButton",
          collapsibleAdditionalContentRequired: false,
          arrowDisplay: true,
          openArrow: "▲",
          closeArrow: "▼",
          arrowMarginLeft: "8px",
          collapsibleInitialWidth: "100%",
          collapsibleInitialHeight: "50px",
          collapsibleButtonWidth: "100%",
          collapsibleButtonHeight: "50px",

          className: "flex items-center",
          buttonClassName:
            "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold relative flex items-center justify-between w-full tracking-wide leading-tight",
          collapsibleButtonBackground: "bg-transparent",
          collapsibleContentBackground: "bg-transparent",
          contentClassName: "overflow-visible",
          collapsibleNodeWrapper: {
            componentName: "RadarScopeContainer",
            componentProps: {
              agentId,
              width: 430,
              height: 380,
            },
            loadingSpinnerProps: {
              width: 430,
              height: 380,
              loadingText: "Loading radar data...",
              spinnerColor: "#61B9FF",
              backgroundColor: "#1a1a1a",
              textColor: "#AAA",
              borderRadius: "8px",
              padding: "15px",
              showComponentName: false,
            },
            wrapperClassName: "w-auto h-full",
          },
        },
      },
    });
  }, []);

  const hasRadar = useMemo(() => {
    return selectedAgentId ? checkAgentHasRadar(selectedAgentId) : false;
  }, [selectedAgentId]);

  const radarComponent = useMemo(() => {
    if (!selectedAgentId || !hasRadar) return null;
    return createStableRadarComponent(selectedAgentId);
  }, [selectedAgentId, hasRadar, createStableRadarComponent]);

  const handleToggleBeamsLayer = (agentId: string) => {
    const isCurrentlyEnabled = layerManagerUtils.hasLayer(
      agentId,
      LAYER_TYPES.BEAMS,
    );
    const hasDynamicFovLayer = layerManagerUtils.hasLayer(
      agentId,
      LAYER_TYPES.DYNAMIC_FOV,
    );

    layerManagerUtils.toggleLayer(agentId, LAYER_TYPES.BEAMS);

    if (!hasDynamicFovLayer) {
      stateUpdateMessages.updateStateMode(agentId, {
        is_debug_mode: !isCurrentlyEnabled,
      });
    }
  };

  const baseWidth = 390;
  const contentRef = useRef<HTMLDivElement>(null);

  const getInitialPosition = useCallback(() => {
    const mapContainer = document.querySelector(
      ".map-container",
    ) as HTMLElement;
    const containerWidth = mapContainer?.clientWidth || window.innerWidth;

    const marginX = containerWidth * 0.02;
    const maxX = containerWidth - baseWidth - marginX;

    return {
      x: Math.min(containerWidth * 0.07, maxX),
      bottomPercent: 20,
    };
  }, []);

  const [initialPosition, setInitialPosition] = useState(() =>
    getInitialPosition(),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setInitialPosition(getInitialPosition());
    }, 100);

    return () => clearTimeout(timer);
  }, [getInitialPosition]);

  return (
    <DraggableWindow
      onClose={() =>
        store.dispatch(
          setAppState({
            isDebugToolOpen: false,
            debugToolAgentId: null,
          }),
        )
      }
      title={selectedAgentId ? `DEBUG TOOL - ${selectedAgentId}` : "DEBUG TOOL"}
      className=""
      initialPosition={initialPosition}
    >
      <div
        ref={contentRef}
        className="font-roboto bg-background flex flex-col tracking-widest rounded-xl shadow-md p-[20px]"
        style={{
          minWidth: `${baseWidth}px`,
          width: "fit-content",
        }}
      >
        {agent && selectedAgentId ? (
          <ComponentFactory
            type="gridList"
            props={
              {
                type: "grid",
                divider: "bg-gray-200 h-[1px] w-[332px] mx-auto my-3",
                className: "w-auto",
                grids: [
                  {
                    rows: 1,
                    columns: 1,
                    cells: [
                      {
                        cellsItems: [
                          {
                            title: "SHOW BEAMS",
                            inline: true,
                            className: "cell-item-stretch",
                            titleClassName:
                              "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold relative flex items-center mr-2 tracking-wide leading-tight",
                            toggle: {
                              checked: layerManagerUtils.hasLayer(
                                selectedAgentId,
                                LAYER_TYPES.BEAMS,
                              ),
                              onChange: () =>
                                handleToggleBeamsLayer(selectedAgentId),
                              className: "flex justify-center",
                            },
                          },
                          ...(hasRadar && radarComponent
                            ? [radarComponent]
                            : []),
                        ],
                        className:
                          "flex flex-col items-stretch justify-center space-y-6 pl-4 pr-1 pt-1",
                        style: { width: "1fr", minWidth: "0" },
                      },
                    ],
                  },
                ],
              } as GridListProps
            }
          />
        ) : (
          <div className="text-textPrimary text-center p-4">
            No agent selected
          </div>
        )}
      </div>
    </DraggableWindow>
  );
};

const DebugTool = React.memo(DebugToolComponent);
export default DebugTool;
