import React from "react";
import { SwarmDataResponseType, NestedStoreObject } from "../../types";
import { store } from "../../store";
import { useSelector } from "react-redux";
import { RootState } from "../../store";

export interface VisnavStatusMenuProps {
  title: string;
  agentsData: SwarmDataResponseType;
}

type VisnavStatusValue = string | { status?: string } | null | undefined;

export const VisnavStatusMenu: React.FC<VisnavStatusMenuProps> = ({
  title,
  agentsData,
}) => {
  const openPopoverId = useSelector(
    (state: RootState) => state.appData.appState.openPopoverId,
  );
  const swarmAgents = store.getState().swarmData.activeNodes;
  const agentType = store.getState().appData.appState.agentType as string;

  const currentVisnavAgentsData = swarmAgents
    .map((agent) => {
      // Check if agent exists
      if (!agentsData[agent]) {
        return null;
      }

      // Get visnav_status if it exists
      const visnavStatusData = (agentsData[agent] as NestedStoreObject)
        .visnav_status as VisnavStatusValue;

      let status: string | null = null;

      if (visnavStatusData) {
        // Support both old string format and new object format
        if (typeof visnavStatusData === "string") {
          status = visnavStatusData;
        } else if (typeof visnavStatusData === "object") {
          status = visnavStatusData.status ?? null;
        }
      }

      // Backend marks stale data with "stale" status
      // Also treat missing visnav_status as stale (agent exists but no visnav data)
      const isStale = !visnavStatusData || status === "stale" || !status;

      return {
        agentName: agent,
        visnav_status: isStale ? null : status,
        isStale,
      };
    })
    .filter((data) => data !== null)
    .sort((a, b) => {
      // Sort by status priority: red/grey > yellow > green
      const getStatusPriority = (status: string | null, isStale?: boolean) => {
        if (!status || isStale) return 4; // grey (no data or stale)
        if (
          [
            "uninitialized",
            "no image",
            "too low",
            "relocalization",
            "fail",
          ].includes(status)
        )
          return 3; // red
        if (status === "unstable") return 2; // yellow
        if (status === "tracking") return 1; // green
        return 4; // unknown = grey
      };

      return (
        getStatusPriority(b?.visnav_status || null, b?.isStale || false) -
        getStatusPriority(a?.visnav_status || null, a?.isStale || false)
      );
    });

  const shouldReduceOpacity = openPopoverId && openPopoverId !== "visnav";
  const isFocused = openPopoverId === "visnav";

  // Check if any agent has RED or GREY (stale/no data) visnav status (critical)
  const hasCriticalVisnavStatus = swarmAgents.some((agent) => {
    if (!agentsData[agent]) {
      return false;
    }

    const visnavStatusData = (agentsData[agent] as NestedStoreObject)
      .visnav_status as VisnavStatusValue;

    // No visnav_status field = grey/stale = critical
    if (!visnavStatusData) {
      return true;
    }

    let status: string | null = null;
    if (typeof visnavStatusData === "string") {
      status = visnavStatusData;
    } else if (typeof visnavStatusData === "object") {
      status = visnavStatusData.status ?? null;
    }

    // Red statuses or stale/no status = critical
    return (
      !status ||
      status === "stale" ||
      [
        "uninitialized",
        "no image",
        "too low",
        "relocalization",
        "fail",
      ].includes(status)
    );
  });

  // Always show the window if visnav is critical/stale or if there's visnav data
  const shouldShowMenu =
    hasCriticalVisnavStatus || currentVisnavAgentsData.length > 0;

  const getVisnavIconAndColor = (status: string | null) => {
    if (!status) {
      // Grey - no data (reuse visnav icon)
      return {
        icon: "/icons/visnav-icon.svg",
        backgroundColor: "#6b728080",
        statusText: "No Data",
        textColor: "text-gray-300",
      };
    }

    switch (status) {
      case "tracking":
        return {
          icon: "/icons/visnav-icon.svg",
          backgroundColor: "",
          statusText: "Tracking",
          textColor: "text-green-400",
        };
      case "unstable":
        return {
          icon: "/icons/visnav-icon.svg",
          backgroundColor: "#f6a90d1a",
          statusText: "Unstable",
          textColor: "text-yellow-400",
        };
      case "uninitialized":
      case "no image":
      case "too low":
      case "relocalization":
      case "fail":
        return {
          icon: "/icons/visnav-icon.svg",
          backgroundColor: "#ff000020",
          statusText: status.charAt(0).toUpperCase() + status.slice(1),
          textColor: "text-red-400",
        };
      default:
        return {
          icon: "/icons/visnav-icon.svg",
          backgroundColor: "#6b728080",
          statusText: "Unknown",
          textColor: "text-gray-300",
        };
    }
  };

  // Don't render if there's no data and no critical status
  if (!shouldShowMenu) {
    return null;
  }

  return (
    <>
      <div
        className={`absolute mt-[24px] right-[40px] w-[400px] h-fit bg-darkerMenuItemBackground rounded-[4px] p-[20px] gap-[24px] transition-opacity duration-300 ${shouldReduceOpacity ? "opacity-40" : "opacity-100"} ${isFocused ? "z-50" : "z-40"}`}
      >
        <span className="text-[24px] font-bold text-textPrimary font-roboto">
          {title}
        </span>

        {/* Show critical visnav warning when any agent has RED status */}
        {hasCriticalVisnavStatus && (
          <div className="bg-red-900/50 border border-red-500/70 rounded p-2 mt-[8px] mb-[8px]">
            <span className="text-red-400 font-roboto text-[16px] font-bold">
              🔴 Visnav Critical
            </span>
            <div className="text-red-400 font-roboto text-[14px]">
              One or more agents have critical visnav errors
            </div>
          </div>
        )}

        {currentVisnavAgentsData.map((data, index) => {
          if (!data) return null;
          const visnavStatus = data.visnav_status;
          const { icon, backgroundColor, statusText, textColor } =
            getVisnavIconAndColor(visnavStatus);

          return (
            <div
              key={index}
              className="bg-popupItemBackground flex flex-col w-full rounded-[6px] p-[12px] gap-[8px] mt-[8px]"
              style={{ backgroundColor }}
            >
              {/* Agent Name Row */}
              <div className="flex flex-row items-center justify-between">
                <div className="flex items-center gap-[15px]">
                  <img
                    src={(() => {
                      const isActive = swarmAgents.includes(data.agentName);
                      if (agentType === "uav") {
                        return isActive
                          ? "/icons/agent-icon.png"
                          : "/icons/vtol-icon.png";
                      }
                      if (agentType === "mr") {
                        return isActive
                          ? "/icons/agent-mr-icon.png"
                          : "/icons/mr-icon.png";
                      }
                      return "/icons/vtol-icon.png";
                    })()}
                    alt="Agent Icon"
                    className="h-[23px] w-[23px]"
                  />
                  <span className="font-roboto text-[20px] text-textPrimary font-bold">
                    {data.agentName}
                  </span>
                </div>
                <div className="flex items-center gap-[8px]">
                  <span
                    className={`text-[14px] font-space font-bold ${textColor}`}
                  >
                    {statusText}
                  </span>
                  <img
                    src={icon}
                    alt="Visnav Icon"
                    className="h-[20px] w-[20px]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

export default VisnavStatusMenu;
