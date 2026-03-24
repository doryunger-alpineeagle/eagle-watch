import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { SwarmDataResponseType, NestedStoreObject } from "../../types";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";

export interface BatteryStatusMenuProps {
  title: string;
  agentsData: SwarmDataResponseType;
}
export const BatteryStatusMenu: React.FC<BatteryStatusMenuProps> = React.memo(
  ({ title, agentsData }) => {
    const openPopoverId = useSelector(
      (state: RootState) => state.appData.appState.openPopoverId,
    );
    const swarmAgents = useSelector(
      (state: RootState) => state.swarmData.activeNodes,
    );
    const agentType = useSelector(
      (state: RootState) => state.appData.appState.agentType as string,
    );

    const currentBatteryAgentsData = useMemo(() => {
      return swarmAgents
        .map((agent) => {
          const agentData = agentsData[agent] as NestedStoreObject | undefined;
          return {
            agentName: agent,
            soc: agentData?.soc || null,
          };
        })
        .sort((a, b) => {
          const aPercentage =
            a.soc && typeof a.soc === "object" && "percentage" in a.soc
              ? (a.soc as { percentage: number }).percentage * 100
              : -1;
          const bPercentage =
            b.soc && typeof b.soc === "object" && "percentage" in b.soc
              ? (b.soc as { percentage: number }).percentage * 100
              : -1;
          return aPercentage - bPercentage;
        });
    }, [swarmAgents, agentsData]);

    const shouldReduceOpacity = openPopoverId && openPopoverId !== "battery";

    const grids = useMemo(() => {
      if (currentBatteryAgentsData.length === 0) return [];

      return currentBatteryAgentsData
        .map((data) => {
          if (!data) return null;

          const hasBatteryData =
            data.soc &&
            typeof data.soc === "object" &&
            "percentage" in data.soc &&
            typeof (data.soc as { percentage: number }).percentage === "number";

          let percentage = 0;
          let batteryIcon = "";
          let warningClassName = "";

          if (hasBatteryData) {
            const soc = data.soc as { percentage: number };
            percentage = soc.percentage * 100;

            if (percentage > 75) {
              batteryIcon = "/icons/full-battery-icon.png";
            } else if (percentage > 50) {
              batteryIcon = "/icons/half-full-battery-icon.png";
            } else if (percentage > 25) {
              batteryIcon = "/icons/battery-onequarter-icon.png";
              warningClassName = "battery-warning-bg";
            } else if (percentage > 10) {
              batteryIcon = "/icons/battery-onequarter-icon.png";
              warningClassName = "battery-warning-bg";
            } else {
              batteryIcon = "/icons/empty-battery-icon.png";
              warningClassName = "battery-critical-bg";
            }
          } else {
            batteryIcon = "/icons/empty-battery-icon.png";
            warningClassName = "";
          }

          const agentIcon =
            agentType === "uav"
              ? "/icons/agent-icon.png"
              : agentType === "mr"
                ? "/icons/agent-mr-icon.png"
                : "/icons/vtol-icon.png";

          const batteryClassName = hasBatteryData
            ? percentage > 10 && percentage < 20
              ? "bg-weakBatteryBackground"
              : percentage < 10
                ? "bg-criticalBatteryBackground"
                : ""
            : "";

          return {
            rows: 1,
            columns: 2,
            className: "comm-grid-gap",
            cells: [
              {
                cellsItems: [
                  {
                    title: data.agentName,
                    titleClassName:
                      "font-roboto text-[18px] text-textPrimary font-bold tracking-widest leading-[7px]",
                    icon: agentIcon,
                    iconClassName: "h-[28px] w-[35px] flex-shrink-0",
                    className: `battery-agent-cell ${warningClassName}`,
                  },
                ],
                className: "battery-agent-column",
                style: { width: "35%" },
              },
              {
                cellsItems: [
                  {
                    title: hasBatteryData ? `${percentage.toFixed(0)}%` : "N/A",
                    titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest ${batteryClassName}`,
                    icon: batteryIcon,
                    iconClassName: "w-[30px] h-[30px]",
                    className: `battery-status-cell ${!hasBatteryData ? "battery-no-data" : ""}`,
                  },
                ],
                className: "battery-status-column",
                style: { width: "65%" },
              },
            ],
          };
        })
        .filter(Boolean);
    }, [currentBatteryAgentsData, agentType]);

    return (
      <div
        className={`w-full h-full pl-[5px] pr-[5px] transition-opacity duration-300 ${shouldReduceOpacity ? "opacity-40" : "opacity-100"}`}
      >
        {title && (
          <span className="text-[24px] font-bold text-textPrimary font-roboto mb-[22px]">
            {title}
          </span>
        )}
        {currentBatteryAgentsData.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <span className="text-textSecondary font-roboto text-[16px]">
              NO AVAILABLE DATA
            </span>
          </div>
        ) : (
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
        )}
      </div>
    );
  },
  (prevProps, nextProps) => {
    if (prevProps.title !== nextProps.title) {
      return false;
    }

    const prevKeys = Object.keys(prevProps.agentsData);
    const nextKeys = Object.keys(nextProps.agentsData);

    if (prevKeys.length !== nextKeys.length) {
      return false;
    }

    for (const key of prevKeys) {
      const prevAgent = prevProps.agentsData[key];
      const nextAgent = nextProps.agentsData[key];

      if (!prevAgent && !nextAgent) continue;
      if (!prevAgent || !nextAgent) return false;

      const prevSoc = (prevAgent as NestedStoreObject)?.soc;
      const nextSoc = (nextAgent as NestedStoreObject)?.soc;

      if (prevSoc !== nextSoc) {
        if (!prevSoc && !nextSoc) continue;
        if (!prevSoc || !nextSoc) return false;

        if (
          typeof prevSoc === "object" &&
          typeof nextSoc === "object" &&
          "percentage" in prevSoc &&
          "percentage" in nextSoc
        ) {
          const prevPercentage = (prevSoc as { percentage: number }).percentage;
          const nextPercentage = (nextSoc as { percentage: number }).percentage;
          if (prevPercentage !== nextPercentage) {
            return false;
          }
        }
      }
    }

    return true;
  },
);

BatteryStatusMenu.displayName = "BatteryStatusMenu";

BatteryStatusMenu.propTypes = {
  title: PropTypes.string.isRequired,
  agentsData: PropTypes.any.isRequired,
};

export default BatteryStatusMenu;
