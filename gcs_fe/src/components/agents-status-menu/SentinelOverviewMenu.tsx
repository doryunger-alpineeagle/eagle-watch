import React, { useMemo, useEffect, useState, useCallback } from "react";
import { useSelector, shallowEqual } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { NestedStoreObject } from "../../types/types";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import { setAppState, setSelectedAgentTab } from "../../store/appDataSlice";
import { handleRTLCommand as handleRTL } from "./utils/rtlControlHelpers";

const SentinelOverviewMenu: React.FC = () => {
  const agentType = store.getState().appData.appState.agentType as string;
  const [sentRTLCommands, setSentRTLCommands] = useState<Set<string>>(
    new Set(),
  );

  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
    shallowEqual,
  );

  useEffect(() => {
    if (!swarmAgents) {
      const appState = store.getState().appData.appState;
      const missionDetails = appState.missionDetails;

      if (
        (missionDetails as NestedStoreObject)?.currentStep === "agentStatus" ||
        appState.isAgentsStatusOpen
      ) {
        setTimeout(() => {
          store.dispatch(
            setAppState({
              isAgentsStatusOpen: false,
              missionDetails: {
                ...(missionDetails as NestedStoreObject),
                currentStep: "",
              },
            }),
          );
          store.dispatch(setSelectedAgentTab("overview"));
        }, 0);
      }
    }
  }, [swarmAgents]);

  useEffect(() => {
    if (sentRTLCommands.size > 0) {
      const newSentCommands = new Set(sentRTLCommands);
      let hasChanges = false;

      sentRTLCommands.forEach((agentId) => {
        const agentsData = store.getState().swarmData.agentsData;
        const agent = agentsData[agentId];
        if (agent && typeof agent === "object" && !Array.isArray(agent)) {
          const rtlCommandState = (agent as NestedStoreObject)
            .rtl_command_state as string;
          const altitude =
            ((agent as NestedStoreObject).global_position as { alt?: number })
              ?.alt || 0;

          if (
            (rtlCommandState === "landed" && altitude > 5.0) ||
            rtlCommandState === "failed"
          ) {
            newSentCommands.delete(agentId);
            hasChanges = true;
          }
        }
      });

      if (hasChanges) {
        setSentRTLCommands(newSentCommands);
      }
    }
  }, [sentRTLCommands]);

  const handleRTLCommand = useCallback((agentId: string) => {
    handleRTL(agentId, setSentRTLCommands);
  }, []);

  const grids = useMemo(() => {
    if (!swarmAgents || swarmAgents.length === 0) return [];

    return swarmAgents.map((agentId: string) => ({
      rows: 4,
      columns: 2,
      className: "gap-y-2 gap-x-2",
      cells: [
        {
          cellsItems: [
            {
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "AgentNameCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "AgentStatusCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "BATTERY LEVEL",
              titleClassName:
                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold pl-[10px] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "BatteryCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "GPS RECEPTION",
              titleClassName:
                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold pl-[10px] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "GPSCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "SIGNAL STRENGTH",
              titleClassName:
                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold pl-[10px] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "SignalStrengthCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          cellsItems: [
            {
              title: "HOME DISTANCE",
              titleClassName:
                "font-roboto text-textPrimary text-[16px] mt-[5px] font-extrabold pl-[10px] flex items-center",
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "HomeDistanceCell",
                  componentProps: { agentId, agentType },
                },
              },
            },
          ],
        },
        {
          style: { gridColumn: "span 2" },
          cellsItems: [
            {
              className: "flex justify-center items-center",
              style: {
                width: "350px",
                margin: "0 auto",
                justifySelf: "center",
                paddingRight: "10%",
              },
              componentFactory: {
                type: "nodeWrapper",
                props: {
                  componentName: "RTLControlCell",
                  componentProps: {
                    agentId,
                    agentType,
                    sentRTLCommands,
                    handleRTLCommand,
                  },
                },
              },
            },
          ],
        },
      ],
    }));
  }, [swarmAgents, agentType, sentRTLCommands, handleRTLCommand]);

  return (
    <div className="font-roboto flex flex-col w-full bg-transparent pl-[2%] pr-[2%] pt-[3%] tracking-widest">
      <ComponentFactory
        type="gridList"
        props={
          {
            type: "grid",
            divider: "bg-white h-[1px] w-[332px] mx-auto my-3",
            grids,
          } as GridListProps
        }
      />
    </div>
  );
};

export default React.memo(SentinelOverviewMenu);
