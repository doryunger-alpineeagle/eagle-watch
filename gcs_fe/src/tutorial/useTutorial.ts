import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  createElement,
} from "react";
import { useSelector } from "react-redux";
import { CallBackProps, STATUS } from "react-joyride";
import store, { RootState } from "../store";
import {
  setControlPanelState,
  setSideMenuExpanded,
  setAppState,
} from "../store/appDataSlice";
import {
  updateSwarmDetections,
  updateSwarmData,
  clearDetectionBlacklist,
  updateDetectionClusters,
  updateActiveNodes,
  updateActiveAgents,
  updateSwarmAgents,
} from "../store/swarmStoreSlice";
import {
  TUTORIAL_STEPS,
  JOYRIDE_STYLES,
  BUTTON_BASE,
  TutorialPhase,
  DEFAULT_DURATION,
} from "./tutorialSteps";
import { clearAllMissionData } from "../services/controller/helpers";
import {
  removeOrbitLayers,
  clearIndividualAgentOrbitLayersForAgent,
} from "../components/map/map-utils/utils";
import {
  addLayerToAgent,
  removeLayerFromAgent,
} from "../store/layerManagementSlice";
import { LAYER_TYPES } from "../utils/layerManagerUtils";

const GUI_WEB_PORT = 3002;
const ORBIT_POLL_INTERVAL = 1000;
const ORBIT_MAX_WAIT = 60000;
const CONCLUSION_AUTO_RESTART_MS = 60000;
const FADE_OUT_MS = 250;

const HIGHLIGHT_CSS = `
@keyframes tutorialGlow {
  0%, 100% { border-color: rgba(255, 245, 200, 0.9); }
  50%      { border-color: rgba(255, 210, 100, 0.35); }
}
@keyframes tutorialTooltipFadeIn {
  from { opacity: 0; }
  to   { opacity: 1; }
}
.tutorial-highlight {
  z-index: 10001 !important;
  border-style: solid !important;
  border-width: 3px !important;
  border-color: rgba(255, 245, 200, 0.9);
  border-radius: 8px !important;
  animation: tutorialGlow 1.5s ease-in-out infinite;
}
.__floater {
  animation: tutorialTooltipFadeIn 0.3s ease-out both;
}
.__floater.tutorial-fade-out {
  opacity: 0 !important;
  transition: opacity 0.25s ease-in !important;
  animation: none !important;
}
`;

const PHASE_SIDE_EFFECTS: Partial<Record<TutorialPhase, () => void>> = {
  [TutorialPhase.ALERTS_MENU]: () => {
    store.dispatch(setSideMenuExpanded(true));
  },
  [TutorialPhase.SWARM_PANEL]: () => {
    store.dispatch(setSideMenuExpanded(false));
    store.dispatch(
      setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
    );
  },
  [TutorialPhase.SWARM_PANEL_EXPANDED]: () => {
    store.dispatch(
      setControlPanelState({ expanded: true, activeTab: "status" }),
    );
  },
  [TutorialPhase.RADAR_BEAMS]: () => {
    enableRadarBeams();
    store.dispatch(
      addLayerToAgent({ agentId: "uav1", layerType: LAYER_TYPES.DYNAMIC_FOV }),
    );
  },
  [TutorialPhase.MAP_OVERVIEW]: () => {
    store.dispatch(
      setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
    );
  },
  [TutorialPhase.DETECTION_APPEARED]: () => {
    store.dispatch(
      setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
    );
  },
  [TutorialPhase.THREATS_POPUP]: () => {
    store.dispatch(
      setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
    );
  },
  [TutorialPhase.THREATS_BROADCAST]: () => {},
  [TutorialPhase.THREATS_FOLLOW]: () => {},
};

interface UseTutorialReturn {
  steps: typeof TUTORIAL_STEPS;
  stepIndex: number;
  run: boolean;
  overlayRun: boolean;
  styles: typeof JOYRIDE_STYLES;
  handleCallback: (data: CallBackProps) => void;
}

const TUTORIAL_RAISED_ATTR = "data-tutorial-raised";

function clearHighlight(): void {
  document.querySelectorAll(".tutorial-highlight").forEach((el) => {
    el.classList.remove("tutorial-highlight");
    (el as HTMLElement).style.removeProperty("position");
    (el as HTMLElement).style.removeProperty("z-index");
  });
  document.querySelectorAll(`[${TUTORIAL_RAISED_ATTR}]`).forEach((el) => {
    (el as HTMLElement).style.removeProperty("z-index");
    el.removeAttribute(TUTORIAL_RAISED_ATTR);
  });
}

function triggerTooltipFadeOut(): void {
  document.querySelectorAll(".__floater").forEach((el) => {
    el.classList.add("tutorial-fade-out");
  });
}

function applyHighlight(target: string | HTMLElement): void {
  clearHighlight();
  if (typeof target === "string" && target !== "body") {
    const el = document.querySelector(target);
    if (!el) return;

    const htmlEl = el as HTMLElement;
    const pos = window.getComputedStyle(htmlEl).position;
    if (pos === "static") {
      htmlEl.style.position = "relative";
    }
    htmlEl.classList.add("tutorial-highlight");

    let parent = htmlEl.parentElement;
    while (parent && parent !== document.body) {
      const style = window.getComputedStyle(parent);
      const parentPos = style.position;
      if (
        parentPos === "fixed" ||
        parentPos === "absolute" ||
        parentPos === "relative"
      ) {
        const currentZ = parseInt(style.zIndex, 10);
        if (!isNaN(currentZ) && currentZ < 10001) {
          parent.style.zIndex = "10001";
          parent.setAttribute(TUTORIAL_RAISED_ATTR, "");
        }
      }
      parent = parent.parentElement;
    }
  }
}

function getGuiUrl(): string {
  return `${window.location.protocol}//${window.location.hostname}:${GUI_WEB_PORT}`;
}

function resetSimulation(): void {
  fetch(`${getGuiUrl()}/api/command`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command: "reset" }),
  }).catch(() => {});
}

function injectDetection(): void {
  fetch(`${getGuiUrl()}/api/detection`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agent_id: "uav1", detection_type: "sentinel" }),
  }).catch(() => {});
}

function enableRadarBeams(): void {
  fetch(`${getGuiUrl()}/api/radar-beams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      show: true,
      focused_range: 15,
      distance_range: 2000,
    }),
  }).catch(() => {});
}

function disableRadarBeams(): void {
  fetch(`${getGuiUrl()}/api/radar-beams`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      show: false,
      focused_range: 15,
      distance_range: 2000,
    }),
  }).catch(() => {});
}

function openController(): void {
  window.open(
    getGuiUrl(),
    "sandbox-controller",
    "popup,width=420,height=700,left=50,top=50",
  );
}

function clearTutorialState(): void {
  disableRadarBeams();

  store.dispatch(
    removeLayerFromAgent({
      agentId: "uav1",
      layerType: LAYER_TYPES.DYNAMIC_FOV,
    }),
  );
  store.dispatch(
    removeLayerFromAgent({ agentId: "uav1", layerType: LAYER_TYPES.BEAMS }),
  );

  const mapObject = window.map;
  if (mapObject) {
    removeOrbitLayers(mapObject);
    const activeNodes = store.getState().swarmData.activeNodes;
    activeNodes.forEach((agentId) => {
      clearIndividualAgentOrbitLayersForAgent(mapObject, agentId);
    });
  }

  clearAllMissionData();
  store.dispatch(updateSwarmDetections({}));
  store.dispatch(updateSwarmData({}));
  store.dispatch(updateActiveNodes([]));
  store.dispatch(updateActiveAgents([]));
  store.dispatch(updateSwarmAgents([]));
  store.dispatch(clearDetectionBlacklist());
  store.dispatch(updateDetectionClusters([]));
  store.dispatch(
    setAppState({
      selectedDetection: null,
      isOpenPopUp: false,
      orbit: null,
      editOrbit: false,
      zoomedToSwarm: false,
      creatingSwarm: false,
      currentSwarm: null,
    }),
  );
  store.dispatch(
    setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
  );
  store.dispatch(setSideMenuExpanded(false));
}

function finishTutorial(): void {
  clearHighlight();
  store.dispatch(
    setControlPanelState({ expanded: false, selectedSubTab: "overview" }),
  );
  store.dispatch(setSideMenuExpanded(false));
  clearTutorialState();
  resetSimulation();
  setTimeout(() => openController(), 1500);
}

function isValidOrbit(o: unknown): boolean {
  if (!o || typeof o !== "object") return false;
  const obj = o as Record<string, unknown>;
  return (
    typeof obj.lat === "number" &&
    typeof obj.lon === "number" &&
    typeof obj.radius === "number" &&
    obj.lat !== 0 &&
    obj.lon !== 0
  );
}

export const useTutorial = (): UseTutorialReturn => {
  const isTutorialMode = useSelector(
    (state: RootState) => state.featureFlags.isTutorialMode,
  );

  const mapLoaded = useSelector(
    (state: RootState) => state.appData.mapState.loaded,
  ) as boolean;

  const orbitAvailable = useSelector((state: RootState) => {
    if (isValidOrbit(state.appData.appState.orbit)) return true;
    const agentsData = state.swarmData.agentsData as Record<string, unknown>;
    if (isValidOrbit(agentsData.orbit)) return true;
    for (const key of Object.keys(agentsData)) {
      const agent = agentsData[key];
      if (agent && typeof agent === "object") {
        const features = (agent as Record<string, unknown>)
          .additional_features as Record<string, unknown> | undefined;
        if (features && isValidOrbit(features.orbit)) return true;
      }
    }
    return false;
  });

  const orbitReadyRef = useRef(false);
  if (orbitAvailable) {
    orbitReadyRef.current = true;
  }

  const [stepIndex, setStepIndex] = useState(0);
  const [run, setRun] = useState(false);
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const orbitPollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const conclusionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-tutorial", "highlight");
    style.textContent = HIGHLIGHT_CSS;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
      clearHighlight();
    };
  }, []);

  useEffect(() => {
    if (!run) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [run]);

  useEffect(() => {
    if (!isTutorialMode || !mapLoaded) return;
    const timer = setTimeout(() => setRun(true), 5000);
    return () => clearTimeout(timer);
  }, [isTutorialMode, mapLoaded]);

  const [delayedRun, setDelayedRun] = useState(false);

  useEffect(() => {
    if (!run) {
      clearHighlight();
      setDelayedRun(false);
      return;
    }

    const step = TUTORIAL_STEPS[stepIndex];
    if (!step) return;

    const needsDelay = step.phase === TutorialPhase.SWARM_PANEL_EXPANDED;

    if (needsDelay) {
      setDelayedRun(false);
    }

    const sideEffect = PHASE_SIDE_EFFECTS[step.phase];
    if (sideEffect) {
      sideEffect();
    }

    const settleDelay = needsDelay ? 600 : sideEffect ? 150 : 0;

    const timer = setTimeout(() => {
      applyHighlight(step.target as string);
      if (needsDelay) {
        setDelayedRun(true);
        window.dispatchEvent(new Event("resize"));
      }
    }, settleDelay);

    if (!needsDelay) {
      setDelayedRun(true);
    }

    return () => clearTimeout(timer);
  }, [stepIndex, run]);

  useEffect(() => {
    if (!run) return;

    if (autoAdvanceTimer.current) {
      clearTimeout(autoAdvanceTimer.current);
      autoAdvanceTimer.current = null;
    }
    if (fadeTimer.current) {
      clearTimeout(fadeTimer.current);
      fadeTimer.current = null;
    }
    if (orbitPollTimer.current) {
      clearInterval(orbitPollTimer.current);
      orbitPollTimer.current = null;
    }

    const step = TUTORIAL_STEPS[stepIndex];
    if (!step) return;

    const advanceOrFinish = () => {
      triggerTooltipFadeOut();
      fadeTimer.current = setTimeout(() => {
        const nextIndex = stepIndex + 1;
        if (nextIndex < TUTORIAL_STEPS.length) {
          setStepIndex(nextIndex);
        } else {
          setRun(false);
          finishTutorial();
        }
      }, FADE_OUT_MS);
    };

    const scheduleAdvance = (duration: number) => {
      autoAdvanceTimer.current = setTimeout(advanceOrFinish, duration);
    };

    if (step.phase === TutorialPhase.ORBIT_DISPLAY) {
      if (orbitReadyRef.current) {
        applyHighlight(step.target as string);
        scheduleAdvance(step.duration ?? DEFAULT_DURATION);
      } else {
        const startedAt = Date.now();
        orbitPollTimer.current = setInterval(() => {
          if (orbitReadyRef.current) {
            if (orbitPollTimer.current) {
              clearInterval(orbitPollTimer.current);
              orbitPollTimer.current = null;
            }
            applyHighlight(step.target as string);
            scheduleAdvance(step.duration ?? DEFAULT_DURATION);
          } else if (Date.now() - startedAt > ORBIT_MAX_WAIT) {
            if (orbitPollTimer.current) {
              clearInterval(orbitPollTimer.current);
              orbitPollTimer.current = null;
            }
            advanceOrFinish();
          }
        }, ORBIT_POLL_INTERVAL);
      }
      return () => {
        if (autoAdvanceTimer.current) {
          clearTimeout(autoAdvanceTimer.current);
          autoAdvanceTimer.current = null;
        }
        if (fadeTimer.current) {
          clearTimeout(fadeTimer.current);
          fadeTimer.current = null;
        }
        if (orbitPollTimer.current) {
          clearInterval(orbitPollTimer.current);
          orbitPollTimer.current = null;
        }
      };
    }

    if (step.phase === TutorialPhase.RADAR_BEAMS) {
      const beamsPoll = setInterval(() => {
        const el = document.querySelector(step.target as string);
        if (el) {
          clearInterval(beamsPoll);
          applyHighlight(step.target as string);
          scheduleAdvance(step.duration ?? DEFAULT_DURATION);
        }
      }, 250);
      return () => {
        clearInterval(beamsPoll);
        if (autoAdvanceTimer.current) {
          clearTimeout(autoAdvanceTimer.current);
          autoAdvanceTimer.current = null;
        }
        if (fadeTimer.current) {
          clearTimeout(fadeTimer.current);
          fadeTimer.current = null;
        }
      };
    }

    if (step.phase === TutorialPhase.DETECTION_APPEARED) {
      injectDetection();
      const detectionPoll = setInterval(() => {
        const el = document.querySelector(step.target as string);
        if (el) {
          clearInterval(detectionPoll);
          applyHighlight(step.target as string);
          scheduleAdvance(step.duration ?? DEFAULT_DURATION);
        }
      }, 250);
      return () => {
        clearInterval(detectionPoll);
        if (autoAdvanceTimer.current) {
          clearTimeout(autoAdvanceTimer.current);
          autoAdvanceTimer.current = null;
        }
        if (fadeTimer.current) {
          clearTimeout(fadeTimer.current);
          fadeTimer.current = null;
        }
      };
    }

    if (step.phase === TutorialPhase.CONCLUSION) {
      conclusionTimer.current = setTimeout(() => {
        triggerTooltipFadeOut();
        fadeTimer.current = setTimeout(() => {
          setRun(false);
          clearHighlight();
          resetSimulation();
          disableRadarBeams();

          setTimeout(() => {
            clearTutorialState();
            orbitReadyRef.current = false;
            setStepIndex(0);
            setRun(true);
          }, 3000);
        }, FADE_OUT_MS);
      }, CONCLUSION_AUTO_RESTART_MS);
      return () => {
        if (conclusionTimer.current) {
          clearTimeout(conclusionTimer.current);
          conclusionTimer.current = null;
        }
      };
    }

    scheduleAdvance(step.duration ?? DEFAULT_DURATION);

    return () => {
      if (autoAdvanceTimer.current) {
        clearTimeout(autoAdvanceTimer.current);
        autoAdvanceTimer.current = null;
      }
      if (fadeTimer.current) {
        clearTimeout(fadeTimer.current);
        fadeTimer.current = null;
      }
    };
  }, [stepIndex, run]);

  useEffect(() => {
    if (!run) return;
    const step = TUTORIAL_STEPS[stepIndex];
    const shouldFollow =
      step?.phase === TutorialPhase.AGENT_APPEARED ||
      step?.phase === TutorialPhase.RADAR_BEAMS ||
      step?.phase === TutorialPhase.DETECTION_APPEARED ||
      step?.phase === TutorialPhase.ORBIT_DISPLAY;
    if (!shouldFollow) return;

    const interval = setInterval(() => {
      window.dispatchEvent(new Event("resize"));
    }, 250);

    return () => clearInterval(interval);
  }, [stepIndex, run]);

  const startSession = useCallback(() => {
    if (conclusionTimer.current) {
      clearTimeout(conclusionTimer.current);
      conclusionTimer.current = null;
    }
    triggerTooltipFadeOut();
    fadeTimer.current = setTimeout(() => {
      setRun(false);
      finishTutorial();
    }, FADE_OUT_MS);
  }, []);

  const steps = useMemo(() => {
    return TUTORIAL_STEPS.map((step) => {
      if (step.phase !== TutorialPhase.CONCLUSION) return step;
      return {
        ...step,
        content: createElement(
          "div",
          null,
          createElement("p", { style: { margin: 0 } }, step.content),
          createElement(
            "button",
            {
              onClick: startSession,
              style: {
                ...BUTTON_BASE,
                marginTop: "14px",
                color: "#fff",
                backgroundColor: "#4a90d9",
                border: "none",
                cursor: "pointer",
              },
            },
            "Start Session",
          ),
          createElement(
            "span",
            {
              style: {
                display: "block",
                marginTop: "6px",
                fontSize: "11px",
                color: "rgba(255, 255, 255, 0.4)",
              },
            },
            "Tutorial will restart in 60 seconds",
          ),
        ),
      };
    });
  }, [startSession]);

  const handleCallback = useCallback((data: CallBackProps) => {
    const { status } = data;

    if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
      setRun(false);
      finishTutorial();
    }
  }, []);

  return {
    steps,
    stepIndex,
    run: run && delayedRun,
    overlayRun: run,
    styles: JOYRIDE_STYLES,
    handleCallback,
  };
};
