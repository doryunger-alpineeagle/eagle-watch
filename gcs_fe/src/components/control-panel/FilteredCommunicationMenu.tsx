import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";
import { RootState } from "../../store";
import { SilvusNodeData } from "../../types";
import {
  formatTimeAgo,
  findStrongestSignalNode,
} from "./utils/communicationHelpers";

interface FilteredCommunicationMenuProps {
  agentId: string;
}

const FilteredCommunicationMenu: React.FC<FilteredCommunicationMenuProps> = ({
  agentId,
}) => {
  const silvusNodesData = useSelector(
    (state: RootState) => state.swarmData.silvusNodesData,
  );
  const silvusIcon = "/icons/silvus-icon.png";

  const nodeDataResult = useMemo(() => {
    return findStrongestSignalNode(silvusNodesData);
  }, [silvusNodesData]);

  const nodeData = nodeDataResult
    ? (nodeDataResult.nodeData as SilvusNodeData)
    : null;

  const processedNodeData = useMemo(() => {
    if (!nodeData) return null;

    const silvusNode = nodeData as SilvusNodeData;
    const signalPercentage = nodeDataResult
      ? Math.round(nodeDataResult.signalPercentage)
      : 0;

    if (
      silvusNode.signal_strength &&
      Object.keys(silvusNode.signal_strength).length > 0
    ) {
      return {
        nodeId: agentId,
        agentName: silvusNode.node_label || `Node ${agentId}`,
        signalStrength: signalPercentage,
        distance: silvusNode.distance,
        totalAirTime: silvusNode.total_air_time,
        isStale: silvusNode.stale || false,
        lastSeenTime: silvusNode.lastSeenTime,
      };
    } else if (silvusNode.stale) {
      return {
        nodeId: agentId,
        agentName: silvusNode.node_label || `Node ${agentId}`,
        signalStrength: 0,
        distance: silvusNode.distance || 0,
        totalAirTime: silvusNode.total_air_time || 0,
        isStale: true,
        lastSeenTime: silvusNode.lastSeenTime || Date.now(),
      };
    } else {
      return {
        nodeId: agentId,
        agentName: silvusNode.node_label || `Node ${agentId}`,
        signalStrength: 0,
        distance: silvusNode.distance || 0,
        totalAirTime: silvusNode.total_air_time || 0,
        isStale: false,
        lastSeenTime: undefined,
      };
    }
  }, [nodeData, nodeDataResult, agentId]);

  const networkGrid = useMemo(() => {
    if (!processedNodeData) {
      return {
        rows: 1,
        columns: 2,
        className: "gap-y-2 gap-x-2",
        cells: [],
      };
    }

    const data = processedNodeData;

    const cells: GridListProps["grids"][number]["cells"] = data.isStale
      ? [
          {
            cellsItems: [
              {
                title: "STATUS",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: "DISCONNECTED",
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [
              {
                title: "LAST SEEN",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: data.lastSeenTime
                  ? formatTimeAgo(data.lastSeenTime)
                  : "Unknown",
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [
              {
                title: "LAST DISTANCE",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: `${data.distance.toFixed(0)}m`,
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [],
          },
        ]
      : [
          {
            cellsItems: [
              {
                title: "SIGNAL STRENGTH",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                componentFactory: {
                  type: "nodeWrapper",
                  props: {
                    componentName: "CommunicationSignalIndicator",
                    componentProps: {
                      percentage: data.signalStrength,
                    },
                  },
                },
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [
              {
                title: "CALCULATED DISTANCE",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: `${data.distance.toFixed(0)}m`,
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [
              {
                title: "TOTAL AIR TIME",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text:
                  data.totalAirTime >= 0
                    ? `${data.totalAirTime.toFixed(1)}%`
                    : "N/A",
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "comm-status-cell",
              },
            ],
          },
          {
            cellsItems: [],
          },
        ];

    return {
      rows: Math.ceil(cells.length / 2),
      columns: 2,
      className: "gap-y-2 gap-x-2",
      cells: cells,
    };
  }, [processedNodeData, silvusIcon]);

  if (!processedNodeData) {
    return (
      <div className="flex items-start justify-center h-full pt-[2%]">
        <div style={{ position: "relative", display: "inline-block" }}>
          <img
            src={silvusIcon}
            alt="No Network Data"
            className="w-[1.5rem] h-[1.5rem] opacity-70"
          />
          <span
            className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-red-600 font-semibold blink-warning"
            style={{ lineHeight: 1, fontSize: "1.125rem" }}
          >
            ✕
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full pl-[0.125rem] pr-[0.125rem]">
      <ComponentFactory
        type="gridList"
        props={
          {
            type: "grid",
            divider: "bg-white h-[0.0625rem] w-[17.5rem] mx-auto my-2",
            grids: [networkGrid],
          } as GridListProps
        }
      />
    </div>
  );
};

export default FilteredCommunicationMenu;
