import React, { useEffect, lazy, Suspense, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import Joyride from "react-joyride";
import store, { RootState } from "../store";
import {
  setAppState,
  setMapState,
  setSystemIsReady,
} from "../store/appDataSlice";
import { resetOverlayState } from "../store/mapMarkersSlice";
import { handleDebugModeToggle } from "../utils/debugModeUtils";
import ConnectionGuardian from "../components/connection-guardian/ConnectionGuardian";
import SplitScreenVideoManager from "../components/video-player/SplitScreenVideoManager";
import { HotkeysDialog } from "../components";
import { SwarmControlPanel } from "../components/control-panel";
import DefaultTemplate from "../templates/DefaultTemplate";
import Toolbar from "../components/toolbar/Toolbar";
import { updateMissionDetails } from "../services/controller/helpers";
import { setSplitScreenEnabled, setVideoEnabled } from "../store/appDataSlice";
import { useVideoTopics } from "../hooks/useVideoTopics";
import { useAlertMonitor } from "../hooks/useAlertMonitor";
import { NestedStoreObject } from "../store/appDataSlice";
import { useTutorial } from "../tutorial/useTutorial";
import TutorialOverlay from "../tutorial/TutorialOverlay";

const Map = lazy(() => import("../components/map/Map"));

const DefaultView: React.FC = () => {
  useAlertMonitor();

  const isTutorialMode = useSelector(
    (state: RootState) => state.featureFlags.isTutorialMode,
  );

  const {
    steps: tutorialSteps,
    stepIndex: tutorialStepIndex,
    run: tutorialRun,
    overlayRun: tutorialOverlayRun,
    styles: tutorialStyles,
    handleCallback: handleTutorialCallback,
  } = useTutorial();

  const splitScreenEnabled = useSelector(
    (state: RootState) => state.appData.appState.splitScreenEnabled,
  ) as boolean;

  const hotkeysDialogShown = useSelector(
    (state: RootState) => state.appData.appState.hotkeysDialogShown,
  ) as boolean;

  const mapLoaded = useSelector(
    (state: RootState) => state.appData.mapState.loaded,
  ) as boolean;

  const sideMenuExpanded = useSelector(
    (state: RootState) => state.appData.appState.sideMenuExpanded,
  ) as boolean;

  const missionDetails = useSelector(
    (state: RootState) => state.appData.appState.missionDetails,
  ) as NestedStoreObject;

  const eagleModules = useSelector(
    (state: RootState) => state.appData.appState.eagleModules,
  );

  const [showHotkeysDialog, setShowHotkeysDialog] = useState(false);
  const [showTemporaryHotkeys, setShowTemporaryHotkeys] = useState(false);

  useEffect(() => {
    let lastKeyPress = 0;
    const DOUBLE_PRESS_DELAY = 300;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b") {
        const currentTime = Date.now();

        if (currentTime - lastKeyPress < DOUBLE_PRESS_DELAY) {
          handleDebugModeToggle();
        }

        lastKeyPress = currentTime;
      }

      if (event.key === "F1") {
        event.preventDefault();
        setShowTemporaryHotkeys(true);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === "F1") {
        event.preventDefault();
        setShowTemporaryHotkeys(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keyup", handleKeyUp);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  const modules = useMemo(
    () => (eagleModules as string) ?? process.env.REACT_APP_EAGLEGCS_MODULES,
    [eagleModules],
  );

  const hasVideoFeeding = useMemo(
    () =>
      modules
        .split(",")
        .map((m) => m.trim())
        .includes("video_feeding"),
    [modules],
  );

  const shouldLoadVideo = useMemo(
    () => hasVideoFeeding && mapLoaded,
    [hasVideoFeeding, mapLoaded],
  );

  useVideoTopics(shouldLoadVideo);

  const handleCloseFullscreen = () => {
    store.dispatch(setSplitScreenEnabled(false));
    store.dispatch(setVideoEnabled(false));
    setTimeout(() => {
      store.dispatch(setAppState({ isPIPOpen: true }));
    }, 350);
  };

  useEffect(() => {
    store.dispatch(
      setAppState({
        creatingSwarm: false,
        currentPosition: { latitude: 0, longtitude: 0, altitude: 0 },
      }),
    );
    store.dispatch(
      setMapState({
        geofenceLayer: false,
        orbitLayer: false,
        debugLayers: ["agent-radar-beams"],
      }),
    );

    store.dispatch(resetOverlayState());
  }, []);

  useEffect(() => {
    if (!hotkeysDialogShown && mapLoaded && !isTutorialMode) {
      setShowHotkeysDialog(true);
    }
  }, [hotkeysDialogShown, mapLoaded, isTutorialMode]);

  useEffect(() => {
    if (mapLoaded) {
      const timeout = setTimeout(() => {
        store.dispatch(setSystemIsReady(true));
      }, 50000);

      return () => clearTimeout(timeout);
    }
  }, [mapLoaded]);

  return (
    <div className="App h-screen flex relative">
      <ConnectionGuardian />
      <div className="absolute inset-0 pointer-events-auto h-fit z-30">
        {missionDetails && <Toolbar />}
      </div>
      <div
        className={`relative transition-all duration-300 ease-in-out ${
          hasVideoFeeding && splitScreenEnabled
            ? "w-[calc(100%-var(--right-width))]"
            : sideMenuExpanded
              ? "w-[calc(100%-300px)]"
              : "w-full"
        }`}
        style={
          hasVideoFeeding && splitScreenEnabled
            ? ({ "--right-width": "min(1440px, 50vw)" } as React.CSSProperties)
            : undefined
        }
      >
        <Suspense fallback={<div className="w-full h-full bg-background" />}>
          <Map />
        </Suspense>
        <div>
          <DefaultTemplate updateMissionDetailsState={updateMissionDetails} />
        </div>
      </div>
      {hasVideoFeeding && (
        <div
          className={`bg-black transition-all duration-300 ease-in-out ${
            splitScreenEnabled ? "w-[var(--right-width)]" : "w-0"
          }`}
          style={
            splitScreenEnabled
              ? ({
                  "--right-width": sideMenuExpanded
                    ? "min(1140px, calc(50vw - 300px))"
                    : "min(1440px, 50vw)",
                } as React.CSSProperties)
              : undefined
          }
        >
          {splitScreenEnabled && (
            <SplitScreenVideoManager onClose={handleCloseFullscreen} />
          )}
        </div>
      )}
      <HotkeysDialog
        isOpen={showHotkeysDialog}
        onClose={() => setShowHotkeysDialog(false)}
        mode="persistent"
      />
      <HotkeysDialog
        isOpen={showTemporaryHotkeys}
        onClose={() => setShowTemporaryHotkeys(false)}
        mode="temporary"
      />
      <SwarmControlPanel />
      {isTutorialMode && (
        <TutorialOverlay
          run={tutorialOverlayRun}
          stepIndex={tutorialStepIndex}
        />
      )}
      {isTutorialMode && (
        <Joyride
          steps={tutorialSteps}
          stepIndex={tutorialStepIndex}
          run={tutorialRun}
          continuous
          disableOverlayClose
          disableScrolling
          disableCloseOnEsc
          spotlightPadding={0}
          styles={{
            ...tutorialStyles,
            options: {
              ...tutorialStyles.options,
              overlayColor: "rgba(0, 0, 0, 0)",
            },
          }}
          callback={handleTutorialCallback}
        />
      )}
    </div>
  );
};

export default DefaultView;
