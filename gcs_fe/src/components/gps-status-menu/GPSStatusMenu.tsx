import React, { useMemo } from "react";
import { SwarmDataResponseType } from "../../types";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import { store } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";

export interface GPSStatusMenuProps {
  title: string;
  agentsData: SwarmDataResponseType;
}

interface GPSHealthData {
  status: "green" | "yellow" | "red";
  status_text: string;
  fix_type: number;
  satellites_visible: number;
  eph_cm: number;
  h_acc_mm: number;
}

export const GPSStatusMenu: React.FC<GPSStatusMenuProps> = React.memo(() => {
  const processedAgentData = useSelector(
    (state: RootState) => state.agentStatus.processedData,
  );
  const swarmAgents = useSelector(
    (state: RootState) => state.swarmData.swarmAgents,
  );

  const currentGPSAgentsData = useMemo(() => {
    const agentsData = store.getState().swarmData.agentsData;

    return swarmAgents
      .filter((agentId) => agentId.startsWith("uav"))
      .map((agentId) => {
        const agentData = processedAgentData[agentId];
        if (!agentData) return null;

        const gps = agentData.gps;
        const rawGpsData = gps?.rawData?.gps_health as
          | GPSHealthData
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
          agentId,
          agentName: agentId,
          gpsStatus: gps?.status || "lost",
          gpsDisplay: gps?.display || "UNKNOWN",
          gps_health: rawGpsData,
          visnav_status: visnavStatus,
          has_visnav_position: hasVisnavPosition,
          visnav_position: hasVisnavPosition ? visnavPositionData : undefined,
          visnav_offset_m: visnavOffsetData?.offset_m,
        };
      })
      .filter((data) => data !== null && data.gps_health)
      .sort((a, b) => {
        const statusPriority = { red: 3, yellow: 2, green: 1 };
        return (
          statusPriority[b?.gps_health?.status || "green"] -
          statusPriority[a?.gps_health?.status || "green"]
        );
      });
  }, [swarmAgents, processedAgentData]);

  const hasRedGPSStatus = currentGPSAgentsData.some(
    (data) => data?.gps_health?.status === "red",
  );

  const shouldShowMenu = hasRedGPSStatus || currentGPSAgentsData.length > 0;

  const getGPSIconAndColor = (status: string) => {
    switch (status) {
      case "green":
        return {
          backgroundClass: "gps-green-bg",
          statusText: "Operational",
          textColor: "text-green-400",
        };
      case "yellow":
        return {
          backgroundClass: "gps-yellow-bg",
          statusText: "Degraded",
          textColor: "text-yellow-400",
        };
      case "red":
        return {
          backgroundClass: "gps-red-bg",
          statusText: "Critical",
          textColor: "text-red-400",
        };
      default:
        return {
          backgroundClass: "gps-green-bg",
          statusText: "Unknown",
          textColor: "text-gray-400",
        };
    }
  };

  const getGPSReceptionText = (status: string): string => {
    switch (status) {
      case "green":
        return "GOOD";
      case "yellow":
        return "DEGRADED";
      case "red":
        return "CRITICAL";
      default:
        return "UNKNOWN";
    }
  };

  const getFixTypeText = (fixType: number): string => {
    const fixTypes: Record<number, string> = {
      0: "No Fix",
      1: "No Fix",
      2: "2D",
      3: "3D",
      4: "DGPS",
      5: "RTK Float",
      6: "RTK Fixed",
    };
    return fixTypes[fixType] || "Unknown";
  };

  const getVisnavStatusInfo = (
    status: string | null,
  ): { primary: string; secondary: string | null; color: string } => {
    if (!status || status === "stale") {
      return {
        primary: "NOT ACTIVE",
        secondary: null,
        color: "rgb(128, 128, 128)",
      };
    }

    if (status === "tracking") {
      return {
        primary: "TRACKING",
        secondary: null,
        color: "rgb(0, 255, 0)",
      };
    }

    const warningStatuses = ["unstable", "relocalization", "uninitialized"];
    if (warningStatuses.includes(status)) {
      return {
        primary: status.toUpperCase(),
        secondary: null,
        color: "rgb(255, 255, 102)",
      };
    }

    const failStatuses = ["no image", "too low", "fail"];
    if (failStatuses.includes(status)) {
      let secondaryText = status.toUpperCase();
      if (status === "no image") secondaryText = "NO IMAGE";
      if (status === "too low") secondaryText = "TOO LOW";

      return {
        primary: "FAIL",
        secondary: status === "fail" ? null : secondaryText,
        color: "rgb(255, 100, 100)",
      };
    }

    return {
      primary: "UNKNOWN",
      secondary: null,
      color: "rgb(128, 128, 128)",
    };
  };

  const grids = useMemo(() => {
    if (currentGPSAgentsData.length === 0) return [];

    return currentGPSAgentsData
      .map((data) => {
        if (!data || !data.gps_health) return null;
        const gpsHealth = data.gps_health;
        const { backgroundClass, textColor } = getGPSIconAndColor(
          gpsHealth.status,
        );
        const hasVisnav = data.has_visnav_position;

        const cells: GridListProps["grids"][number]["cells"] = [
          {
            cellsItems: [
              {
                title: data.agentName,
                titleClassName: `font-roboto text-[18px] font-bold tracking-widest text-textPrimary`,
                icon: "/icons/agent-icon.png",
                iconClassName: "h-[28px] w-[35px] max-w-[35px]",
                className: `gps-agent-cell ${backgroundClass}`,
              },
            ],
            className: "gps-agent-column",
            style: { width: hasVisnav ? "10%" : "35%" },
          },
          {
            cellsItems: [
              {
                title: "GPS RECEPTION",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: getGPSReceptionText(gpsHealth.status),
                textClassName: `font-roboto text-[15px] tracking-widest ${textColor} pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
              {
                title: "FIX TYPE",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: getFixTypeText(gpsHealth.fix_type),
                textClassName: `font-roboto text-[15px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
              {
                title: "SATELLITES",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: gpsHealth.satellites_visible.toString(),
                textClassName: `font-roboto text-[15px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
              {
                title: "ACCURACY",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: `${(gpsHealth.h_acc_mm / 1000).toFixed(2)}m`,
                textClassName: `font-roboto text-[15px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
            ],
            className: "gps-status-column",
            style: { width: hasVisnav ? "25%" : "65%" },
          },
        ];

        if (hasVisnav) {
          const visPos = data.visnav_position;
          const posLat =
            visPos?.lat !== undefined ? visPos.lat.toFixed(6) : "—";
          const posLon =
            visPos?.lon !== undefined ? visPos.lon.toFixed(6) : "—";
          const posAlt =
            visPos?.alt !== undefined ? `${visPos.alt.toFixed(1)}m` : "—";
          const offsetText =
            data.visnav_offset_m !== undefined
              ? `${data.visnav_offset_m.toFixed(2)}m`
              : "—";

          cells.push({
            cellsItems: [
              {
                title: "VISNAV POSITION",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: `${posLat}, ${posLon}`,
                textClassName: `font-roboto text-[13px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
              {
                title: "VISNAV ALT",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: posAlt,
                textClassName: `font-roboto text-[15px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
            ],
            className: "visnav-status-column",
            style: { width: "25%" },
          });

          cells.push({
            cellsItems: [
              {
                title: "VISNAV OFFSET",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%]`,
                text: offsetText,
                textClassName: `font-roboto text-[15px] tracking-widest text-textPrimary pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
              },
            ],
            className: "visnav-status-column",
            style: { width: "20%" },
          });
        } else {
          const statusInfo = getVisnavStatusInfo(data.visnav_status);
          cells.push({
            cellsItems: [
              {
                title: "VISUAL NAVIGATION",
                titleClassName: `font-roboto text-[16px] text-textPrimary font-bold tracking-widest pb-[1%] whitespace-pre-line`,
                text: statusInfo.secondary
                  ? `${statusInfo.primary}\n${statusInfo.secondary}`
                  : statusInfo.primary,
                textClassName: `font-roboto text-[15px] font-bold tracking-widest whitespace-pre-line pb-[5%]`,
                className: `gps-status-cell ${backgroundClass}`,
                style: { color: statusInfo.color },
              },
            ],
            className: "visnav-status-column",
            style: { width: "30%" },
          });
        }

        return {
          rows: 1,
          columns: hasVisnav ? 4 : 3,
          className: "comm-grid-gap",
          cells,
        };
      })
      .filter(Boolean);
  }, [currentGPSAgentsData]);

  if (!shouldShowMenu) {
    return null;
  }

  return (
    <div className="w-full h-full pl-[5px] pr-[5px]">
      {currentGPSAgentsData.length === 0 ? (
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

GPSStatusMenu.displayName = "GPSStatusMenu";

export default GPSStatusMenu;
