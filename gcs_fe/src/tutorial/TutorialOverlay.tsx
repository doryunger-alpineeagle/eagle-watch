import React, { useState, useEffect, useRef, useCallback } from "react";
import { TUTORIAL_STEPS } from "./tutorialSteps";
import { TutorialPhase } from "./tutorialSteps";

interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TutorialOverlayProps {
  run: boolean;
  stepIndex: number;
}

const OVERLAY_COLOR = "rgba(0, 0, 0, 0.55)";
const SPOTLIGHT_RADIUS = 8;
const SPOTLIGHT_PADDING = 2;

const MOVING_PHASES = new Set<TutorialPhase>([
  TutorialPhase.AGENT_APPEARED,
  TutorialPhase.RADAR_BEAMS,
  TutorialPhase.ORBIT_DISPLAY,
  TutorialPhase.DETECTION_APPEARED,
]);

const ANIMATED_PHASES = new Set<TutorialPhase>([
  TutorialPhase.ALERTS_MENU,
  TutorialPhase.SWARM_PANEL_EXPANDED,
]);

const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  run,
  stepIndex,
}) => {
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const rafRef = useRef<number>(0);

  const measureTarget = useCallback(() => {
    const step = TUTORIAL_STEPS[stepIndex];
    if (!step) {
      setSpotlight(null);
      return;
    }

    const target = step.target as string;
    if (target === "body") {
      setSpotlight(null);
      return;
    }

    const el = document.querySelector(target);
    if (!el) {
      setSpotlight(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSpotlight(null);
      return;
    }

    const pad = SPOTLIGHT_PADDING;
    const newX = rect.left - pad;
    const newY = rect.top - pad;
    const newW = rect.width + pad * 2;
    const newH = rect.height + pad * 2;

    setSpotlight((prev) => {
      if (
        prev &&
        Math.abs(prev.x - newX) < 0.5 &&
        Math.abs(prev.y - newY) < 0.5 &&
        Math.abs(prev.width - newW) < 0.5 &&
        Math.abs(prev.height - newH) < 0.5
      ) {
        return prev;
      }
      return { x: newX, y: newY, width: newW, height: newH };
    });
  }, [stepIndex]);

  useEffect(() => {
    if (!run) {
      setSpotlight(null);
      return;
    }

    const step = TUTORIAL_STEPS[stepIndex];
    if (!step) return;

    const isMoving = MOVING_PHASES.has(step.phase);
    const isAnimated = ANIMATED_PHASES.has(step.phase);

    if (isAnimated) {
      const onResize = () => measureTarget();
      const settleTimer = setTimeout(() => {
        measureTarget();
        window.addEventListener("resize", onResize);
      }, 800);
      return () => {
        clearTimeout(settleTimer);
        window.removeEventListener("resize", onResize);
      };
    }

    measureTarget();

    if (!isMoving) {
      const onResize = () => measureTarget();
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }

    const tick = () => {
      measureTarget();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [run, stepIndex, measureTarget]);

  if (!run) return null;

  return (
    <svg
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        zIndex: 9999,
        pointerEvents: "all",
        cursor: "default",
      }}
    >
      <defs>
        <mask id="tutorial-spotlight-mask">
          <rect width="100%" height="100%" fill="white" />
          {spotlight && (
            <rect
              x={spotlight.x}
              y={spotlight.y}
              width={spotlight.width}
              height={spotlight.height}
              rx={SPOTLIGHT_RADIUS}
              ry={SPOTLIGHT_RADIUS}
              fill="black"
            />
          )}
        </mask>
      </defs>
      <rect
        width="100%"
        height="100%"
        fill={OVERLAY_COLOR}
        mask="url(#tutorial-spotlight-mask)"
      />
    </svg>
  );
};

export default TutorialOverlay;
