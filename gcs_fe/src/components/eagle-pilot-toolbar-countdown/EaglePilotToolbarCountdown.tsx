import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import { updateMissionDetails } from "../../services/controller/helpers";
import store from "../../store";
import { setMenuState } from "../../store/appDataSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { DisplayConfig } from "../../components-factory/layout/Stopwatch";

interface EaglePilotToolbarCountdownProps {
  className?: string;
}

const EaglePilotToolbarCountdown: React.FC<EaglePilotToolbarCountdownProps> = ({
  className = "",
}) => {
  const isPilotActive = useSelector(
    (state: RootState) => state.appData.appState.eaglePilotActive as boolean,
  );
  const pilotStartTime = useSelector(
    (state: RootState) =>
      state.appData.appState.eaglePilotStartTime as number | null,
  );

  const displayConfig: DisplayConfig = useMemo(
    () => ({
      className: `eagle-pilot-countdown cursor-pointer h-full hover:scale-105 transition-transform duration-200 ${className}`,
      displayMode: "start",
      labels: {
        titles: ["PILOT RUNNING"],
      },
    }),
    [className],
  );

  const handleCountdownClick = () => {
    updateMissionDetails("currentStep", "sentinelPilot");
    store.dispatch(setMenuState({ menuType: "sentinelPilot" }));
  };

  if (!isPilotActive || !pilotStartTime) {
    return null;
  }

  return (
    <div
      onClick={handleCountdownClick}
      title="Click to open Sentinel Pilot controls"
    >
      <ComponentFactory
        type="stopwatch"
        props={{
          isActive: isPilotActive,
          isVisible: true,
          displayConfig: displayConfig,
          displayFormat: "hh:mm:ss",
          hideTimeout: undefined,
          onTimeUpdate: undefined,
          onStop: undefined,
          startTime: pilotStartTime,
        }}
      />
    </div>
  );
};

export default EaglePilotToolbarCountdown;
