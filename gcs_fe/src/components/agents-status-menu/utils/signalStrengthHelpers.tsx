import React from "react";
import { store } from "../../../store";
import { AgentWithStatus, SignalData } from "./types";
import { getNodeForAgent } from "../../../utils/silvusNodeAssignment";

interface SignalStrengthIndicatorProps {
  signalDisplay?: { hasSignal: boolean; percentage: number };
  percentage?: number;
}

const signalCache = new Map<
  string,
  { percentage: number; hasSignal: boolean }
>();

export const getSignalStrengthPercentage = (signalData: SignalData): number => {
  const signalValues = Object.values(signalData).filter(
    (val): val is number => val !== undefined,
  );
  if (signalValues.length === 0) return 0;

  const maxSignal = Math.max(...signalValues);
  return Math.min(100, Math.max(0, ((maxSignal + 100) / 60) * 100));
};

const SignalBars: React.FC<{ percentage: number }> = ({ percentage }) => {
  const activeBars = Math.ceil(percentage / 20);
  const barHeights = [6, 10, 14, 18, 22];

  let barColor = "#FF5252";
  if (percentage > 80) {
    barColor = "#00E676";
  } else if (percentage > 60) {
    barColor = "#FFEA00";
  } else if (percentage > 40) {
    barColor = "#FFEA00";
  } else if (percentage > 20) {
    barColor = "#FF5252";
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 1,
        paddingLeft: 10,
      }}
    >
      {barHeights.map((height, idx) => (
        <div
          key={idx}
          style={{
            width: 6,
            height,
            backgroundColor: idx < activeBars ? barColor : "#4A4A4A",
            borderRadius: 1,
          }}
        />
      ))}
    </div>
  );
};

const SignalStrengthIndicatorComponent: React.FC<
  SignalStrengthIndicatorProps
> = ({ signalDisplay, percentage }) => {
  if (signalDisplay) {
    return (
      <div style={{ marginTop: 5 }}>
        {signalDisplay.hasSignal ? (
          <SignalBars percentage={signalDisplay.percentage} />
        ) : (
          <NoSignalIndicator />
        )}
      </div>
    );
  }

  if (percentage !== undefined) {
    return <SignalBars percentage={percentage} />;
  }

  return <NoSignalIndicator />;
};

export const SignalStrengthIndicator = React.memo(
  SignalStrengthIndicatorComponent,
  (
    prevProps: SignalStrengthIndicatorProps,
    nextProps: SignalStrengthIndicatorProps,
  ) => {
    const prevPercentage =
      prevProps.signalDisplay?.percentage ?? prevProps.percentage;
    const nextPercentage =
      nextProps.signalDisplay?.percentage ?? nextProps.percentage;
    const prevHasSignal =
      prevProps.signalDisplay?.hasSignal ?? prevProps.percentage !== undefined;
    const nextHasSignal =
      nextProps.signalDisplay?.hasSignal ?? nextProps.percentage !== undefined;

    return prevPercentage === nextPercentage && prevHasSignal === nextHasSignal;
  },
);

SignalStrengthIndicator.displayName = "SignalStrengthIndicator";

export const NoSignalIndicator: React.FC = () => {
  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <img
        src="/icons/silvus-icon.png"
        alt="No Signal"
        style={{ width: 30, height: 30, opacity: 0.7 }}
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
            fontSize: 30,
            fontWeight: "bold",
            lineHeight: "30px",
            animation: "blink 1s infinite",
          }}
        >
          ✕
        </div>
      </div>
    </div>
  );
};

const calculateHomeDistance = (agent: AgentWithStatus): number | null => {
  if (
    !agent ||
    typeof agent.global_position !== "object" ||
    typeof agent.home_position !== "object" ||
    !agent.global_position ||
    !agent.home_position
  ) {
    return null;
  }

  const homePos = agent.home_position as {
    latitude: number;
    longitude: number;
  };
  const globalPos = agent.global_position as { lat: number; lon: number };

  if (
    !homePos.latitude ||
    !homePos.longitude ||
    !globalPos.lat ||
    !globalPos.lon
  ) {
    return null;
  }

  const R = 6371e3;
  const φ1 = (homePos.latitude * Math.PI) / 180;
  const φ2 = (globalPos.lat * Math.PI) / 180;
  const Δφ = ((globalPos.lat - homePos.latitude) * Math.PI) / 180;
  const Δλ = ((globalPos.lon - homePos.longitude) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

const getSignalStrengthDisplayRaw = (agent: AgentWithStatus) => {
  if (!agent || !agent._isActive) {
    return { hasSignal: false, percentage: 0 };
  }

  const silvusData = store.getState().swarmData.silvusNodesData;

  if (Object.keys(silvusData).length === 0) {
    return { hasSignal: false, percentage: 0 };
  }

  const agentId = agent.name as string;
  const agentHomeDistance = calculateHomeDistance(agent);

  const assignedNode = getNodeForAgent(agentId, agentHomeDistance, silvusData);

  if (!assignedNode) {
    return { hasSignal: false, percentage: 0 };
  }

  const signalStrength = assignedNode.signal_strength as SignalData;
  if (!signalStrength || Object.keys(signalStrength).length === 0) {
    return { hasSignal: false, percentage: 0 };
  }

  const percentage = getSignalStrengthPercentage(signalStrength);
  return { hasSignal: true, percentage };
};

export const getSignalStrengthDisplay = (agent: AgentWithStatus) => {
  const cacheKey = agent.name as string;

  const result = getSignalStrengthDisplayRaw(agent);

  const cached = signalCache.get(cacheKey);
  if (
    cached &&
    cached.percentage === result.percentage &&
    cached.hasSignal === result.hasSignal
  ) {
    return cached;
  }

  const newValue = {
    hasSignal: result.hasSignal,
    percentage: result.percentage,
  };
  signalCache.set(cacheKey, newValue);

  return newValue;
};
