import { Step } from "react-joyride";

export enum TutorialPhase {
  WELCOME = "welcome",
  TOOLBAR_INTRO = "toolbar_intro",
  ALERTS_BUTTON = "alerts_button",
  ALERTS_MENU = "alerts_menu",

  SWARM_PANEL = "swarm_panel",
  SWARM_PANEL_EXPANDED = "swarm_panel_expanded",

  MAP_OVERVIEW = "map_overview",

  AGENT_APPEARED = "agent_appeared",
  RADAR_BEAMS = "radar_beams",
  ORBIT_DISPLAY = "orbit_display",
  DETECTION_APPEARED = "detection_appeared",
  THREATS_POPUP = "threats_popup",
  THREATS_BROADCAST = "threats_broadcast",
  THREATS_FOLLOW = "threats_follow",
  CONCLUSION = "conclusion",
}

export interface TutorialStepDef extends Step {
  phase: TutorialPhase;
  duration?: number;
}

const DEFAULT_DURATION = 10000;

const TOOLTIP_STYLE = {
  backgroundColor: "#3B4750",
  color: "#e0e0e0",
  borderRadius: "8px",
  fontSize: "14px",
  padding: "16px",
  maxWidth: "380px",
  border: "1px solid rgba(255, 255, 255, 0.1)",
};

export const BUTTON_BASE = {
  borderRadius: "4px",
  fontSize: "13px",
  padding: "8px 16px",
  fontWeight: 600,
};

export const JOYRIDE_STYLES = {
  options: {
    zIndex: 10000,
    overlayColor: "rgba(0, 0, 0, 0.55)",
    arrowColor: "#3B4750",
  },
  tooltip: TOOLTIP_STYLE,
  tooltipContent: {
    padding: "8px 0",
  },
  buttonNext: {
    ...BUTTON_BASE,
    display: "none",
  },
  buttonBack: {
    ...BUTTON_BASE,
    display: "none",
  },
  buttonSkip: {
    ...BUTTON_BASE,
    display: "none",
  },
  buttonClose: {
    display: "none",
  },
  spotlight: {
    borderRadius: "8px",
  },
};

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    phase: TutorialPhase.WELCOME,
    target: "body",
    placement: "center",
    disableBeacon: true,
    duration: DEFAULT_DURATION,
    title: "Welcome to EagleWatch GCS",
    content:
      "This guided tutorial will walk you through the main components of the Ground Control Station. " +
      "A live scenario is about to begin — follow along as we highlight each part of the interface.",
  },

  {
    phase: TutorialPhase.TOOLBAR_INTRO,
    target: '[data-tutorial="toolbar"]',
    placement: "bottom",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Toolbar",
    content:
      "The toolbar shows the current mission name, status, and quick-access controls. " +
      "From here you can manage mission state, view alerts, and toggle video feeds.",
  },

  {
    phase: TutorialPhase.ALERTS_BUTTON,
    target: '[data-tutorial="alerts-button"]',
    placement: "bottom",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Alerts Button",
    content:
      "This is the alerts button. It opens the alerts panel where you can view system notifications " +
      "and mission-critical warnings. Let's open it next.",
  },

  {
    phase: TutorialPhase.ALERTS_MENU,
    target: '[data-tutorial="alerts"]',
    placement: "left",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Alerts Menu",
    content:
      "The alerts panel displays system notifications, warnings, and mission-critical alerts. " +
      "Unread alerts appear at the top and the panel can be toggled from the toolbar.",
  },

  {
    phase: TutorialPhase.SWARM_PANEL,
    target: '[data-tutorial="swarm-panel"]',
    placement: "top",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Swarm Control Panel",
    content:
      "The control panel at the bottom displays each agent's status, altitude, speed, and health indicators.",
  },

  {
    phase: TutorialPhase.SWARM_PANEL_EXPANDED,
    target: '[data-tutorial="swarm-panel"]',
    placement: "top",
    disableBeacon: true,
    spotlightPadding: 6,
    floaterProps: {
      disableFlip: true,
      offset: 16,
    },
    title: "Control Panel",
    content:
      "When expanded, the control panel provides telemetry data, payload controls " +
      "for radar and camera, and layer toggles for each agent's map overlays.",
  },

  {
    phase: TutorialPhase.MAP_OVERVIEW,
    target: '[data-tutorial="map-spotlight"]',
    placement: "center",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "The Map",
    content:
      "This is the main operational map. It displays UAV positions, flight paths, mission layers, " +
      "radar coverage, and detection markers in real time.",
  },

  {
    phase: TutorialPhase.AGENT_APPEARED,
    target: '[data-tutorial="uav-marker"]',
    placement: "auto",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "UAV on the Map",
    content:
      "A UAV has appeared on the map. Its icon shows its current position, heading, and flight mode. " +
      "Watch as it begins its flight plan.",
  },

  {
    phase: TutorialPhase.RADAR_BEAMS,
    target: '[data-tutorial="radar-fov-envelope"]',
    placement: "auto",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Radar Field of View",
    content:
      "The radar's full field of view envelope is now visible on the map. " +
      "This wedge represents the radar's detection capability — targets within this area can be tracked.",
  },

  {
    phase: TutorialPhase.ORBIT_DISPLAY,
    target: '[data-tutorial="orbit-anchor"]',
    placement: "auto",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Orbit Pattern",
    content:
      "The UAV is now executing an orbit pattern. The circle on the map shows the orbit path, " +
      "center point, and radius. Orbit parameters are defined in the mission plan.",
  },

  {
    phase: TutorialPhase.DETECTION_APPEARED,
    target: '[data-tutorial="detection-marker"]',
    placement: "auto",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Radar Detection",
    content:
      "A radar detection has appeared on the map. Detections are displayed with animated markers. " +
      "Click on a detection to see detailed threat information in the Threats popup.",
  },

  {
    phase: TutorialPhase.THREATS_POPUP,
    target: '[data-tutorial="threats-popup"]',
    placement: "right",
    disableBeacon: true,
    spotlightPadding: 0,
    title: "Threats Popup",
    content:
      "The Threats popup displays detailed information about a detected target — including track ID, " +
      "velocity, altitude, and distance from the detecting agent.",
  },

  {
    phase: TutorialPhase.THREATS_BROADCAST,
    target: '[data-tutorial="threats-broadcast-button"]',
    placement: "bottom",
    disableBeacon: true,
    spotlightPadding: 4,
    title: "Broadcast Detection",
    content:
      "The Broadcast Detection button shares the detection with all connected operators. " +
      "Once broadcast, the detection is marked as confirmed and visible across the network.",
  },

  {
    phase: TutorialPhase.THREATS_FOLLOW,
    target: '[data-tutorial="threats-follow-button"]',
    placement: "bottom",
    disableBeacon: true,
    spotlightPadding: 4,
    title: "Follow Target",
    content:
      "The Follow Target button commands the agent to track the detected target. " +
      "The agent will adjust its flight path to maintain visual or sensor contact with the target.",
  },

  {
    phase: TutorialPhase.CONCLUSION,
    target: "body",
    placement: "center",
    disableBeacon: true,
    title: "Tutorial Complete",
    content:
      "You have completed the EagleWatch GCS tutorial. You are now familiar with the map, " +
      "control panel, alerts, orbit patterns, detection system, and threat management tools.",
  },
];

export { DEFAULT_DURATION };

export const getStepIndexForPhase = (phase: TutorialPhase): number => {
  return TUTORIAL_STEPS.findIndex((step) => step.phase === phase);
};
