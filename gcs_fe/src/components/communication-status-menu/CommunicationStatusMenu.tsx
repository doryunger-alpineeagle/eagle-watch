import React, { useMemo, useCallback } from "react";
import { useSelector } from "react-redux";
import PropTypes from "prop-types";
import { SwarmDataResponseType } from "../../types";
import { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";

export interface CommunicationStatusMenuProps {
  title: string;
  agentsData: SwarmDataResponseType;
}

interface SignalStrengthIndicatorProps {
  percentage: number;
}

const CommunicationSignalIndicator: React.FC<SignalStrengthIndicatorProps> =
  React.memo(({ percentage }) => {
    const getBars = (percentage: number) => {
      if (percentage >= 75) return 4;
      if (percentage >= 50) return 3;
      if (percentage >= 25) return 2;
      if (percentage > 0) return 1;
      return 0;
    };

    const activeBars = getBars(percentage);

    return (
      <div className="pl-[0.5rem] pt-[0.375rem]">
        <div className="flex items-end gap-0.5">
          {[1, 2, 3, 4].map((bar) => (
            <div
              key={bar}
              className={`w-1 ${
                bar <= activeBars ? "bg-okDot" : "bg-gray-500 opacity-30"
              }`}
              style={{ height: `${bar * 3 + 3}px` }}
            />
          ))}
        </div>
      </div>
    );
  });

CommunicationSignalIndicator.displayName = "CommunicationSignalIndicator";
CommunicationSignalIndicator.propTypes = {
  percentage: PropTypes.number.isRequired,
};

export { CommunicationSignalIndicator };

export const CommunicationStatusMenu: React.FC<CommunicationStatusMenuProps> =
  React.memo(() => {
    const silvusIcon = "/icons/silvus-icon.png";

    const silvusNodesData = useSelector(
      (state: RootState) => state.swarmData.silvusNodesData,
    );
    const formatTimeAgo = useCallback((lastSeenTime: number): string => {
      const secondsAgo = Math.floor((Date.now() - lastSeenTime) / 1000) + 10;
      if (secondsAgo < 60) return `${secondsAgo}s ago`;
      if (secondsAgo < 3600) return `${Math.floor(secondsAgo / 60)}m ago`;
      return `${Math.floor(secondsAgo / 3600)}h ago`;
    }, []);

    const currentCommunicationAgentsData = useMemo(() => {
      if (!silvusNodesData || Object.keys(silvusNodesData).length === 0) {
        return [];
      }

      return Object.entries(silvusNodesData)
        .map(([nodeId, nodeData]) => {
          if (!nodeData) return null;

          if (
            nodeData.signal_strength &&
            Object.keys(nodeData.signal_strength).length > 0
          ) {
            const signalValues = Object.values(nodeData.signal_strength).filter(
              (val): val is number => typeof val === "number",
            );
            let signalPercentage = 0;
            if (signalValues.length > 0) {
              const maxSignal = Math.max(...signalValues);
              signalPercentage = Math.min(
                100,
                Math.max(0, ((maxSignal + 100) / 60) * 100),
              );
            }

            return {
              nodeId,
              agentName: nodeData.node_label || `Node ${nodeId}`,
              signalStrength: Math.round(signalPercentage),
              distance: nodeData.distance,
              totalAirTime: nodeData.total_air_time,
              isStale: nodeData.stale || false,
              lastSeenTime: nodeData.lastSeenTime,
            };
          } else if (nodeData.stale && nodeData.lastSeenTime) {
            return {
              nodeId,
              agentName: nodeData.node_label || `Node ${nodeId}`,
              signalStrength: 0,
              distance: nodeData.distance || 0,
              totalAirTime: nodeData.total_air_time || 0,
              isStale: true,
              lastSeenTime: nodeData.lastSeenTime,
            };
          }
          return null;
        })
        .filter((data) => data !== null);
    }, [silvusNodesData]);

    const grids = useMemo(() => {
      if (currentCommunicationAgentsData.length === 0) return [];

      return currentCommunicationAgentsData
        .map((data) => {
          if (!data) return null;

          const textColorClass = data.isStale
            ? "comm-stale-text"
            : "comm-normal-text";
          const backgroundClass = data.isStale ? "comm-stale-bg" : "";

          return {
            rows: 1,
            columns: 2,
            className: "comm-grid-gap",
            cells: [
              {
                cellsItems: [
                  {
                    title: data.agentName,
                    titleClassName: `font-roboto text-[18px] font-bold tracking-widest ${textColorClass}`,
                    icon: silvusIcon,
                    iconClassName: "h-[30px] w-[30px] max-w-[30px]",
                    className: `comm-agent-cell ${backgroundClass}`,
                  },
                ],
                className: "comm-agent-column",
                style: { width: "35%" },
              },
              {
                cellsItems: data.isStale
                  ? [
                      {
                        title: "STATUS",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        text: "DISCONNECTED",
                        textClassName: `font-roboto text-[15px] tracking-widest ${textColorClass}`,
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                      {
                        title: "LAST SEEN",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        text: data.lastSeenTime
                          ? formatTimeAgo(data.lastSeenTime)
                          : "Unknown",
                        textClassName: `font-roboto text-[15px] tracking-widest ${textColorClass}`,
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                      {
                        title: "LAST DISTANCE",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        text: `${data.distance.toFixed(0)}m`,
                        textClassName: `font-roboto text-[15px] tracking-widest ${textColorClass}`,
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                    ]
                  : [
                      {
                        title: "SIGNAL STRENGTH",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        componentFactory: {
                          type: "nodeWrapper",
                          props: {
                            componentName: "CommunicationSignalIndicator",
                            componentProps: {
                              percentage: data.signalStrength,
                            },
                          },
                        },
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                      {
                        title: "CALCULATED DISTANCE",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        text: `${data.distance.toFixed(0)}m`,
                        textClassName: `font-roboto text-[15px] tracking-widest ${textColorClass}`,
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                      {
                        title: "TOTAL AIR TIME",
                        titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[2%]${textColorClass}`,
                        text:
                          data.totalAirTime >= 0
                            ? `${data.totalAirTime.toFixed(1)}%`
                            : "N/A",
                        textClassName: `font-roboto text-[15px] tracking-widest ${textColorClass}`,
                        className: `comm-status-cell ${backgroundClass}`,
                      },
                    ],
                className: "comm-status-column",
                style: { width: "65%" },
              },
            ],
          };
        })
        .filter(Boolean);
    }, [currentCommunicationAgentsData, formatTimeAgo]);

    return (
      <div className="w-full h-full pl-[5px] pr-[5px]">
        {currentCommunicationAgentsData.length === 0 ? (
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
  });

CommunicationStatusMenu.displayName = "CommunicationStatusMenu";

export default CommunicationStatusMenu;
