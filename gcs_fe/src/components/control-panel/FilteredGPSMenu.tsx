import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";
import { RootState } from "../../store";
import {
  getFixTypeText,
  getGPSReceptionText,
  getVisnavStatusInfo,
} from "./utils/gpsHelpers";

interface FilteredGPSMenuProps {
  agentId: string;
  agentsData: Record<string, unknown>;
}

const FilteredGPSMenu: React.FC<FilteredGPSMenuProps> = ({
  agentId,
  agentsData,
}) => {
  const processedAgentData = useSelector(
    (state: RootState) => state.agentStatus.processedData,
  );

  const gpsData = useMemo(() => {
    const agentData = processedAgentData[agentId];
    if (!agentData) return null;

    const gps = agentData.gps;
    const rawGpsData = gps?.rawData?.gps_health as
      | {
          status: "green" | "yellow" | "red";
          fix_type: number;
          satellites_visible: number;
          h_acc_mm: number;
        }
      | undefined;

    const rawAgentData = agentsData[agentId] as
      | Record<string, unknown>
      | undefined;
    const visnavStatusData = rawAgentData?.visnav_status as
      | { status?: string; lastUpdate?: number }
      | string
      | undefined;
    const visnavPositionData = rawAgentData?.visnav_position as
      | { lat?: number; lon?: number; alt?: number }
      | undefined;
    const visnavOffsetData = rawAgentData?.visnav_offset as
      | { offset_m?: number }
      | undefined;

    let visnavStatus: string | null = null;
    if (visnavStatusData) {
      if (typeof visnavStatusData === "string") {
        visnavStatus = visnavStatusData;
      } else if (
        typeof visnavStatusData === "object" &&
        "status" in visnavStatusData
      ) {
        visnavStatus = visnavStatusData.status || null;
      }
    }

    const hasVisnavPosition =
      visnavPositionData &&
      visnavPositionData.lat !== undefined &&
      visnavPositionData.lon !== undefined &&
      visnavPositionData.lat !== 0 &&
      visnavPositionData.lon !== 0;

    return {
      gpsStatus: gps?.status || "lost",
      gpsDisplay: gps?.display || "UNKNOWN",
      gps_health: rawGpsData,
      visnav_status: visnavStatus,
      has_visnav_position: hasVisnavPosition,
      visnav_position: hasVisnavPosition ? visnavPositionData : undefined,
      visnav_offset_m: visnavOffsetData?.offset_m,
    };
  }, [processedAgentData, agentsData, agentId]);

  if (!gpsData || !gpsData.gps_health) {
    return (
      <div className="flex items-start justify-center h-full pt-[2%]">
        <span className="text-white font-roboto text-[0.75rem]">
          NO AVAILABLE DATA
        </span>
      </div>
    );
  }

  const gpsGrid = useMemo(() => {
    if (!gpsData.gps_health) {
      return {
        rows: 1,
        columns: 2,
        className: "gps-grid-reduced-gap",
        cells: [],
      };
    }

    const gpsHealth = gpsData.gps_health;
    let gpsTextColor = "text-textPrimary";
    if (gpsHealth.status === "green") {
      gpsTextColor = "text-okDot";
    } else if (gpsHealth.status === "yellow") {
      gpsTextColor = "text-yellow-500";
    } else if (gpsHealth.status === "red") {
      gpsTextColor = "text-offlineText";
    }

    const cells: GridListProps["grids"][number]["cells"] = [
      {
        cellsItems: [
          {
            title: "GPS RECEPTION",
            titleClassName:
              "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
            text: getGPSReceptionText(gpsHealth.status),
            textClassName: `font-roboto text-[0.75rem] font-semibold ${gpsTextColor} pl-[0.5rem] mt-[0.1875rem]`,
            className: "gps-status-cell",
          },
        ],
      },
      {
        cellsItems: [
          {
            title: "FIX TYPE",
            titleClassName:
              "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
            text: getFixTypeText(gpsHealth.fix_type),
            textClassName:
              "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
            className: "gps-status-cell",
          },
        ],
      },
      {
        cellsItems: [
          {
            title: "SATELLITES",
            titleClassName:
              "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
            text: gpsHealth.satellites_visible.toString(),
            textClassName:
              "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
            className: "gps-status-cell",
          },
        ],
      },
      {
        cellsItems: [
          {
            title: "ACCURACY",
            titleClassName:
              "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
            text: `${(gpsHealth.h_acc_mm / 1000).toFixed(2)}m`,
            textClassName:
              "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
            className: "gps-status-cell",
          },
        ],
      },
    ];

    return {
      rows: 2,
      columns: 2,
      className: "gps-grid-reduced-gap",
      cells: cells,
    };
  }, [gpsData]);

  const visnavGrid = useMemo(() => {
    if (!gpsData.gps_health) {
      return {
        rows: 1,
        columns: 2,
        className: "gps-grid-reduced-gap",
        cells: [],
      };
    }

    if (gpsData.has_visnav_position) {
      const visPos = gpsData.visnav_position;
      const posLat = visPos?.lat !== undefined ? visPos.lat.toFixed(6) : "—";
      const posLon = visPos?.lon !== undefined ? visPos.lon.toFixed(6) : "—";
      const posAlt =
        visPos?.alt !== undefined ? `${visPos.alt.toFixed(1)}m` : "—";
      const offsetText =
        gpsData.visnav_offset_m !== undefined
          ? `${gpsData.visnav_offset_m.toFixed(2)}m`
          : "—";

      return {
        rows: 1,
        columns: 2,
        className: "gps-grid-reduced-gap",
        cells: [
          {
            cellsItems: [
              {
                title: "VISNAV POSITION",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: `${posLat}, ${posLon}\nALT: ${posAlt}`,
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem] whitespace-pre-line",
                className: "gps-status-cell",
              },
            ],
          },
          {
            cellsItems: [
              {
                title: "VISNAV OFFSET",
                titleClassName:
                  "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center",
                text: offsetText,
                textClassName:
                  "font-roboto text-[0.75rem] font-semibold text-textPrimary pl-[0.5rem] mt-[0.1875rem]",
                className: "gps-status-cell",
              },
            ],
          },
        ],
      };
    }

    const statusInfo = getVisnavStatusInfo(gpsData.visnav_status);
    return {
      rows: 1,
      columns: 2,
      className: "gps-grid-reduced-gap",
      cells: [
        {
          cellsItems: [
            {
              title: "VISUAL NAVIGATION",
              titleClassName:
                "font-roboto text-textPrimary text-[0.75rem] mt-[0.3125rem] font-extrabold pl-[0.625rem] flex items-center whitespace-pre-line",
              text: statusInfo.secondary
                ? `${statusInfo.primary}\n${statusInfo.secondary}`
                : statusInfo.primary,
              textClassName: `font-roboto text-[0.75rem] font-semibold whitespace-pre-line pl-[0.5rem] mt-[0.1875rem]`,
              className: "gps-status-cell",
              style: { color: statusInfo.color },
            },
          ],
        },
        {
          cellsItems: [],
        },
      ],
    };
  }, [gpsData]);

  return (
    <div className="w-full h-full pl-[0.125rem] pr-[0.125rem]">
      <ComponentFactory
        type="gridList"
        props={
          {
            type: "grid",
            divider: "bg-white h-[0.0625rem] w-[17.5rem] mx-auto my-2",
            grids: [gpsGrid, visnavGrid],
          } as GridListProps
        }
      />
    </div>
  );
};

export default FilteredGPSMenu;
