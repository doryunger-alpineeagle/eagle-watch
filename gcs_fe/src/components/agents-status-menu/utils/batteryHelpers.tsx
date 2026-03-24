import React from "react";
import { AgentWithStatus } from "./types";

export const getBatteryDisplay = (agent: AgentWithStatus) => {
  if (!agent || !agent._isActive) {
    return { percentage: 0, icon: "", text: "N/A" };
  }

  const soc = agent.soc;

  if (!soc || typeof soc !== "object" || !("percentage" in soc)) {
    return { percentage: 0, icon: "", text: "N/A" };
  }

  const socData = soc as { percentage?: number };
  if (socData.percentage === undefined || socData.percentage === null) {
    return { percentage: 0, icon: "", text: "N/A" };
  }

  const percentage = socData.percentage * 100;
  let batteryIcon = "";

  if (percentage > 75) {
    batteryIcon = "/icons/full-battery-icon.png";
  } else if (percentage > 50) {
    batteryIcon = "/icons/half-full-battery-icon.png";
  } else if (percentage > 25) {
    batteryIcon = "/icons/battery-onequarter-icon.png";
  } else if (percentage > 10) {
    batteryIcon = "/icons/battery-onequarter-icon.png";
  } else {
    batteryIcon = "/icons/empty-battery-icon.png";
  }

  return {
    percentage,
    icon: batteryIcon,
    text: `${percentage.toFixed(0)}%`,
  };
};

const BatteryIndicatorComponent: React.FC<{ agent: AgentWithStatus }> = ({
  agent,
}) => {
  const batteryData = getBatteryDisplay(agent);

  if (batteryData.text === "N/A") {
    return (
      <div className="flex items-center gap-2 mt-[5px] relative left-[10px]">
        <div style={{ position: "relative", display: "inline-block" }}>
          <img
            src="/icons/empty-battery-icon.png"
            alt="No Battery Data"
            className="inline-block w-[30px] h-[25px] opacity-70"
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                color: "#FF0000",
                fontSize: 32,
                fontWeight: "bold",
                lineHeight: "24px",
                animation: "blink 1s infinite",
              }}
            >
              ✕
            </div>
          </div>
        </div>
        <span className="text-[15px] font-roboto text-textPrimary">N/A</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 mt-[5px] relative left-[10px]">
      <img
        src={batteryData.icon}
        alt="Battery Icon"
        className="inline-block w-[24px] h-[24px]"
      />
      <span className="text-[17px] font-space text-textPrimary">
        {batteryData.text}
      </span>
    </div>
  );
};

export const BatteryIndicator = React.memo(
  BatteryIndicatorComponent,
  (
    prevProps: { agent: AgentWithStatus },
    nextProps: { agent: AgentWithStatus },
  ) => {
    const prevSoc = prevProps.agent.soc as { percentage?: number } | undefined;
    const nextSoc = nextProps.agent.soc as { percentage?: number } | undefined;

    const prevPercentage =
      prevSoc && typeof prevSoc === "object" && "percentage" in prevSoc
        ? prevSoc.percentage
        : null;
    const nextPercentage =
      nextSoc && typeof nextSoc === "object" && "percentage" in nextSoc
        ? nextSoc.percentage
        : null;

    return (
      prevPercentage === nextPercentage &&
      prevProps.agent._isActive === nextProps.agent._isActive
    );
  },
);

BatteryIndicator.displayName = "BatteryIndicator";
