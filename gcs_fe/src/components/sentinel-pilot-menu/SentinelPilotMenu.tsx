import React, { useEffect } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { NestedStoreObject } from "../../types/types";
import { GridListProps } from "../../components-factory/layout/GridList";
import store, { RootState } from "../../store";
import { setAppState } from "../../store/appDataSlice";
import { swarmCommands } from "../../services/commands/swarmCommands";

interface SentinelPilotMenuProps {
  gridRows?: number;
  gridColumns?: number;
}

const SentinelPilotMenu: React.FC<SentinelPilotMenuProps> = ({
  gridRows = 2,
  gridColumns = 1,
}) => {
  const isPilotActive = useSelector(
    (state: RootState) => state.appData.appState.eaglePilotActive as boolean,
  );
  const pilotStartTime = useSelector(
    (state: RootState) =>
      state.appData.appState.eaglePilotStartTime as number | null,
  );
  const missionDetails = useSelector(
    (state: RootState) => state.appData.appState.missionDetails,
  );
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );
  const currentSwarm = useSelector(
    (state: RootState) => state.appData.appState.currentSwarm as string,
  );

  useEffect(() => {
    if (!swarmAgents) {
      if (
        (missionDetails as NestedStoreObject)?.currentStep ===
          "sentinelPilot" ||
        store.getState().appData.appState.isSentinelPilotOpen
      ) {
        setTimeout(() => {
          store.dispatch(
            setAppState({
              isSentinelPilotOpen: false,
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

  const handleStartPilot = () => {
    const startTime = Date.now();

    if (currentSwarm && swarmAgents) {
      swarmCommands.startEaglePilot();
    }

    store.dispatch(
      setAppState({
        eaglePilotActive: true,
        eaglePilotStartTime: startTime,
      }),
    );
  };

  const handleStopPilot = () => {
    if (currentSwarm && swarmAgents) {
      swarmCommands.stopEaglePilot();
    }

    store.dispatch(
      setAppState({
        eaglePilotActive: false,
        eaglePilotStartTime: null,
      }),
    );
  };

  const togglePilot = () => {
    if (isPilotActive) {
      handleStopPilot();
    } else {
      handleStartPilot();
    }
  };

  const getButtonStyles = () => {
    if (isPilotActive) {
      return "button-base bg-redCross hover:bg-red-700 text-white h-[32px] px-3 py-1 rounded-[5px] font-medium border border-red-500 transition-all duration-200 text-sm";
    } else {
      return "button-base bg-buttonBg hover:bg-green-700 text-white h-[32px] px-3 py-1 rounded-[5px] font-medium border border-green-500 transition-all duration-200 text-sm";
    }
  };

  const getButtonText = () => {
    if (isPilotActive) {
      return "Stop Pilot";
    } else {
      return "Start Pilot";
    }
  };

  return (
    <>
      <div className="default-box-layout start">
        <div className="relative left-[6px] text-[24px] font-roboto font-bold text-textPrimary mb-[22px]">
          SENTINEL PILOT
        </div>
        <ComponentFactory
          type="gridList"
          props={
            {
              type: "grid",
              grids: [
                {
                  rows: gridRows,
                  columns: gridColumns,
                  cells: [
                    {
                      cellsItems: [
                        {
                          componentFactory: {
                            type: "stopwatch",
                            props: {
                              isActive: isPilotActive,
                              isVisible: true,
                              displayConfig: {
                                wrapperClassName:
                                  "font-roboto text-textPrimary text-[16px] mt-[5px] mb-[10px] font-extrabold relative flex items-center justify-center w-full",
                                displayClassName: "w-[220px]",
                                displayMode: "start",
                                labels: {
                                  titles: ["RUNNING TIME"],
                                },
                              },
                              displayFormat: "hh:mm:ss",
                              hideTimeout: undefined,
                              onTimeUpdate: undefined,
                              onStop: undefined,
                              startTime: pilotStartTime,
                            },
                          },
                        },
                      ],
                    },
                    {
                      cellsItems: [
                        {
                          componentFactory: {
                            type: "button",
                            props: {
                              label: getButtonText(),
                              onClick: togglePilot,
                              className: getButtonStyles(),
                            },
                          },
                        },
                      ],
                      className: "flex justify-center",
                    },
                  ],
                },
              ],
            } as GridListProps
          }
        />
      </div>
    </>
  );
};

export default SentinelPilotMenu;
