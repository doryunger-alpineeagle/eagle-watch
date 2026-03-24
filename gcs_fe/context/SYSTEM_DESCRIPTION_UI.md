# Software Design Document — EagleWatch

**Product:** EagleGCS Ground Control Station (POC)  
**Scope:** User interface of the main application (production UI only; tutorial/sandbox out of scope)  
**Format:** Markdown — editable in any text editor.

---

## 1. Introduction

### 1.1 Purpose

This Software Design Document (SDD) describes the design of the user interface of the GCS Frontend. It is intended for developers, maintainers, and reviewers who need to understand the UI architecture, components, data flow, and human-interface design. It serves as the design reference for the production UI (tutorial and sandbox modes are excluded).

### 1.2 Scope

- **In scope:** Layout, major UI components, state and data that drive the UI, user interactions, and human-interface design of the main application view.
- **Out of scope:** Backend services, ROS2/agent-manager layer, tutorial flows, sandbox-specific behavior, and non-UI business logic.

### 1.3 Overview of This Document

- **Section 2** — System overview: high-level description of the UI and its context.
- **Section 3** — System architecture: component hierarchy, decomposition, and design rationale.
- **Section 4** — Data design: state and data structures that the UI consumes and updates.
- **Section 5** — Component design: detailed description of major UI components.
- **Section 6** — Human interface design: layout, screens, and user interactions.
- **Section 7** — Requirements matrix: mapping from design elements to requirements (placeholder if no formal requirements exist).

### 1.4 Reference Material

- `gcs_fe/context/ARCHITECTURE.md` — Component architecture, Redux, WebSocket, map.
- `gcs_fe/context/API_CONTRACTS.md` — WebSocket message formats, interfaces.
- `gcs_fe/context/DESIGN_DECISIONS.md` — UI/UX and design rationale.

### 1.5 Definitions and Acronyms

| Term / Acronym | Definition |
|----------------|------------|
| GCS | Ground Control Station |
| UI | User Interface |
| SDD | Software Design Document |
| Redux | Global state management library used by the frontend |
| DeckGL | Map/visualization library used for map layers |
| PIP | Picture-in-Picture (video) |
| RTL | Return to Launch |
| Visnav | Visual navigation |

---

## 2. System Overview

The GCS Frontend is a React single-page application that provides the operator interface for the Ground Control Station. It has a single primary view (no route-based navigation). The UI is organized around:

- A **map** as the central workspace (agents, detections, radar, mission layers).
- A **toolbar** for top-level actions and status.
- A **navigation menu** that selects the current “step,” which in turn selects which **side panel** is shown (mission layers, agents status, sentinel pilot, sentinel layers, swarm management).
- A **swarm control panel** for swarm-level controls and commands.
- Optional **video** (split-screen) when the video_feeding module is enabled.
- **Alerts**, **scanner**, **radar scope**, **compass**, and other auxiliary displays as needed.

Real-time data is supplied via WebSocket; global UI state (selected step, panel visibility, map options, etc.) is managed in Redux. The design emphasizes a single full-screen layout with layered regions (toolbar, map, side content, overlays, dialogs).

---

## 3. System Architecture

### 3.1 Architectural Design

The UI is structured as a single view hierarchy rooted in `DefaultView`, which composes:

- **ConnectionGuardian** — Connection health; can block or warn.
- **Toolbar** — Top bar (shown when mission details exist).
- **Main content area** — Width depends on side menu and split-screen video.
  - **Map** (lazy-loaded) — Central map with DeckGL layers.
  - **DefaultTemplate** — Hosts the navigation menu and step-based side panels.
- **Video panel** (optional) — Right-hand split when video_feeding and split-screen are enabled.
- **HotkeysDialog** (persistent and temporary).
- **SwarmControlPanel**.
- **TutorialOverlay** / **Joyride** — Only in tutorial mode (out of scope for this SDD).

There is no router; all content is conditional within this tree based on Redux state and module flags.

### 3.2 Decomposition Description

**Top level (DefaultView):**

- Layout and responsive width (side menu, split-screen).
- Lazy load of Map.
- Delegation of “step” content to DefaultTemplate.
- Wiring of hotkeys (e.g. F1, debug toggle).

**DefaultTemplate:**

- Renders **NavMenu** when mission details exist.
- Renders exactly one step-based panel based on `missionDetails.currentStep`: ReadOnlyOrbitMenu, AgentsStatusMenu, SentinelPilotMenu, SentinelLayersMenu, or SwarmManagementMenu.
- Renders **ThreadsPopUp** when `selectedDetection` is set.

**Panel visibility:** Each step corresponds to one panel; mission details and swarm agents must be available for step-specific content to show.

### 3.3 Design Rationale

- **Single view:** Keeps the mental model simple and avoids route state; all context is in Redux.
- **Step-based panels:** One panel at a time reduces clutter and aligns with a linear workflow (mission layers → agents → sentinel → swarm).
- **Lazy Map:** Reduces initial load; map is the heaviest subsystem.
- **Redux + WebSocket:** Central state and real-time data feed allow consistent updates across toolbar, map, and panels.
- **CSS variables for video width:** Enables smooth resizing when split-screen or side menu toggles without hard-coded pixel values in many components.

---

## 4. Data Design

### 4.1 Data Description

**Redux store (relevant to UI):**

- **appData.appState** — Mission details, current step, side menu expanded, split-screen enabled, video enabled, selected detection, hotkeys dialog shown, nav button hover, PIP state, etc.
- **appData.mapState** — Map loaded flag, layer toggles (e.g. geofence, orbit), debug layers.
- **swarmData.swarmAgents** — Agent list; required for step-based panels and control panel.
- **featureFlags** — e.g. tutorial mode (out of scope for this SDD).

**WebSocket / real time:**

- Agent positions, telemetry, paths.
- Detections and scanner data.
- Video topics (when video_feeding enabled).
- Alerts (consumed by useAlertMonitor).

**Persistence:**

- Redux Persist stores a subset of state so that UI preferences and context survive reloads.

### 4.2 Data Dictionary (Key UI-Driving State)

| State / slice       | Key fields (examples)        | Role in UI |
|--------------------|-------------------------------|------------|
| missionDetails     | currentStep                   | Selects which side panel is shown (missionLayers, agentsStatus, sentinelPilot, sentinelLayers, swarmManagement). |
| sideMenuExpanded   | boolean                       | Main content width (e.g. 300px offset when true). |
| splitScreenEnabled | boolean                       | Show/hide video panel and main area width. |
| selectedDetection  | object / null                 | Show/hide ThreadsPopUp. |
| mapState.loaded    | boolean                       | Enables post-load behavior (e.g. hotkeys dialog, system ready). |
| eagleModules       | string (e.g. "video_feeding") | Module list; drives visibility of video panel. |

### 4.3 Data Source Mapping

The following table maps UI data to its **source**. The **Source type** column indicates whether the source is a ROS2 topic, a computed value (frontend or backend), or external. The **Source** column describes the actual origin (topic path and message type, or what the value is computed from). Redis and WebSocket are transport only; they are not sources. The last column states any processing or fallback applied.

Topic names use `{namespace}` for the agent name (e.g. `uav1`), so e.g. `{namespace}/eaglelink/position` is `uav1/eaglelink/position` for agent uav1.

| UI data / display       | Source type     | Source | Processing / fallback |
|-------------------------|-----------------|--------|------------------------|
| **Ground speed**        | ROS2 topic      | `{namespace}/eaglelink/gps_raw_int` (MAVLink `GpsRawInt`, field `vel` in cm/s). | **Primary:** Speed from `vel` → `gps_health.vel_cms` (frontend `getGpsReportedSpeed()`). **Fallback:** Computed (frontend): speed from position delta — consecutive `global_position` and timestamps (`processSpeedData()`). GPS value rejected if `fix_type` &lt; 2 or `vel` = 65535. |
| **Altitude** (agent)    | ROS2 topic      | `{namespace}/eaglelink/position` (`sensor_msgs/NavSatFix`, global altitude); `{namespace}/eaglelink/local_position` (`geometry_msgs/PoseStamped`, position.z). | Backend adds `hgl` (height above ground) using `home_position`. UI uses `global_position` and optionally `local_position.z`. |
| **GPS status** (fix)    | ROS2 topic      | `{namespace}/eaglelink/gps_raw_int` (MAVLink `GpsRawInt`: fix_type, satellites_visible, eph, h_acc, vel, vel_acc). | Frontend `processGPSData()` maps fix_type to GOOD / DEGRADED / CRITICAL; drives alerts (GPS_LOST, GPS_WEAK, GPS_DATA_UNAVAILABLE). |
| **Battery**             | ROS2 topic      | `{namespace}/eaglelink/battery` (`sensor_msgs/BatteryState`, percentage). | Frontend `processBatteryData()` uses `battery_level` or `soc.percentage`; maps to value, display string, and status (ok / low / critical). |
| **Position** (map icon) | ROS2 topic      | `{namespace}/eaglelink/position` (`sensor_msgs/NavSatFix`). | Path accumulation on frontend from position updates; path also provided by backend position history and UPDATE_DATA. |
| **Agent path**          | Computed (BE+FE)| From position source: `{namespace}/eaglelink/position` (NavSatFix). Backend appends to path history; frontend pathAccumulator builds from high-rate position updates. | Path restore via UPDATE_DATA. |
| **Home distance**       | Computed (FE)   | From agent `global_position` (lat/lon) and `home_position` (latitude, longitude), whose sources are the position and home_position topics. | Haversine in `processSignalData()`; used for display and Silvus node assignment. |
| **Signal strength**     | ROS2 topic      | `/silvus/network_status` (`SilvusNetworkStatus`). Silvus_manager subscribes; node data (signal_strength, etc.) is forwarded to backend then UI. | Frontend `processSignalData()` assigns a node per agent (see `context/SILVUS_NODE_ASSIGNMENT.md`), then maps that node’s RSSI to 0–100% and status (strong / medium / weak). |
| **Connection (online)** | Computed (BE)   | From recent messages on `/{agent_name}/mavlink/system/heartbeat` (MAVLink `Heartbeat`). Discovery updates `active_nodes`; backend includes it in swarm payload. | Frontend `processConnectionData()`: agent online if agentId in `active_nodes`. |
| **Visnav position**     | ROS2 topic      | `{namespace}/visnav/global` (`sensor_msgs/NavSatFix`). | Used for visnav layer and status; backend may apply staleness logic. |
| **Visnav status**       | ROS2 topic      | `{namespace}/visnav/status` (`std_msgs/String`). | Display and monitoring alerts. |
| **Home position**       | ROS2 topic      | `{namespace}/eaglelink/home_position` (MAVLink `HomePosition`). | Used for home distance, HGL, map home, and default position. |
| **Detections**          | ROS2 topic      | `{namespace}/radar_tracker/adsb/send` (`mavros_msgs/ADSBVehicle`) or `{namespace}/radar_tracker/detection` (`radar_tracker_msgs/Detection`), depending on `RADAR_MSG_FORMAT`. | Backend `process_detections_for_agent()` (extrapolation, staleness); frontend `processAgentDetections()`, map markers, ScannerDisplay, ThreadsPopUp. |
| **RTL state**           | ROS2 topic      | `{namespace}/eaglelink/uav_state` (State). Combined with command handling in agents_manager to set `rtl_command_state`. | Display and alerts. |
| **Mission / orbit**     | ROS2 topic      | `{namespace}/mavlink/raw/orbit_execution_status` (`OrbitExecutionStatus`); `{namespace}/eaglelink/mission_waypoints` (`WaypointList`); `{namespace}/eaglelink/waypoint_reached` (`WaypointReached`). | ReadOnlyOrbitMenu, mission layers; orbit timeout in agents_manager. |
| **Swarm list / config** | Computed (BE)   | From swarm create/update (commands) and agent discovery. Discovery uses `/{agent_name}/mavlink/system/heartbeat` and topic availability; backend aggregates agents, active_nodes, discoverable_agents into swarm_status. | Drives NavMenu, step panels, control panel. |
| **Mission details**     | Computed        | From app or mission flow (config / app_ready); not a ROS topic. | NavMenu, toolbar, step visibility. |
| **Video**               | External        | Video pipeline; topic list from config (e.g. MJPEG or image topics). | SplitScreenVideoManager, PIP; module flag `video_feeding`. |
| **Radar FOV / beams**   | ROS2 topic      | `{namespace}/radar/echoflight_fov` (`std_msgs/String`, beams endpoints); `{namespace}/radar/fov_config` (`RadarFieldOfViewConfiguration`). | Map layers (RadarFOVLayer), debug. FOV processing only when debug or radar beams requested. |
| **Alerts**              | Computed (FE)   | From processed agent/swarm data (GPS, battery, signal, connection, RTL, monitoring). | Frontend `processAgentData()` and health assessment → alertsSlice; useAlertMonitor for display. |

**Delivery to UI:** Topic-sourced and computed data is written by agents_manager (or backend) into Redis; the backend sends it to the frontend via WebSocket (`swarm_status` at ~1 s when data changes, `agents_high_rate_data` at ~150 ms for high-rate fields). The UI reads from Redux `swarmData.agentsData[agentId]` and `agentStatus.processedData[agentId]`.

---

## 5. Component Design

### 5.1 Map

- **Responsibility:** Central workspace for geographic data, agents, and mission-related layers.
- **Implementation:** MapController and DeckGL-based layer manager (DeckGLLayerManager).
- **Capabilities:** Agent icons, labels, altitude, paths, visnav icons; detection layers and clusters; radar FOV and radar layers; text and marker overlays; map controls (pan, zoom, layer visibility).
- **Key components:** Map, MapController, DeckGLLayerManager, AgentIconLayer, AgentLabelLayer, AgentAltitudeLayer, AgentPathLayer, VisnavIconLayer, DetectionLayer, RadarFOVLayer, UnifiedTextOverlay, DetectionClusterOverlay.

### 5.2 Toolbar

- **Responsibility:** Top-level actions and mission-related status (e.g. countdown).
- **Placement:** Fixed at top of main content area. Rendered when mission details exist.
- **Key components:** Toolbar, EaglePilotToolbarCountdown.

### 5.3 Navigation Menu (NavMenu)

- **Responsibility:** Set the current step; determines which side panel is visible.
- **Behavior:** Reads mission details from Redux; dispatches updates to change currentStep. Step-specific panels require mission details and swarm agents.
- **Key components:** NavMenu.

### 5.4 Step-Based Panels

| Step              | Component            | Responsibility |
|-------------------|----------------------|----------------|
| missionLayers     | ReadOnlyOrbitMenu    | Mission layers / orbit information (read-only). |
| agentsStatus      | AgentsStatusMenu     | Per-agent status (tabs, cells: altitude, home distance, GPS, signal, RTL). |
| sentinelPilot     | SentinelPilotMenu    | Sentinel pilot controls and configuration. |
| sentinelLayers    | SentinelLayersMenu   | Sentinel-related map layer configuration. |
| swarmManagement   | SwarmManagementMenu | Swarm composition and management (add/remove agents, inputs). |

**AgentsStatusMenu** uses TabbedAgentsMenu and cells (AltitudeCell, HomeDistanceCell, GPSCell, SignalStrengthCell, AgentStatusCell, RTLControlCell) with helpers for formatting and thresholds.

### 5.5 Swarm Control Panel

- **Responsibility:** Swarm-level controls and commands (agent selection, layers, commands).
- **Structure:** Tabbed (e.g. AgentStatusTab, AgentLayersTab, AgentCommandsTab); can include filtered menus (FilteredGPSMenu, FilteredCommunicationMenu).
- **Key components:** SwarmControlPanel, ControlPanel, AgentTabbedMenu, AgentStatusTab, AgentLayersTab, AgentCommandsTab.

### 5.6 Alerts

- **Responsibility:** Present system or mission alerts to the operator.
- **Key components:** AlertsMenu, CollapsibleAlertsButton; useAlertMonitor hook for alert state.

### 5.7 Mission Objectives

- **Responsibility:** View and edit mission objectives (orbits, parameters).
- **Key components:** EditMissionObjectivesMenu, ReadOnlyOrbitMenu, mission-data-menu.

### 5.8 Video (Optional)

- **Condition:** Shown when module video_feeding is enabled and split-screen is on.
- **Responsibility:** Display one or more video streams (PIP, split-screen). Panel width via CSS variable (e.g. --right-width). Closing fullscreen can restore PIP.
- **Key components:** SplitScreenVideoManager, PIP, video topic hooks.

### 5.9 Scanner Display

- **Responsibility:** Scanner data (frustum, detections, closest detection/marker).
- **Key components:** ScannerDisplay, DynamicScannerFrustum, ScannerDetection, ClosestDetectionContainer, ClosestMarkerContainer, SentinelDataContainer, ScannerMarker.

### 5.10 Other UI Components

- **RadarScope** — Radar scope view.
- **Compass** — Heading/orientation indicator.
- **BatteryStatusMenu** — Battery status for agents/system.
- **VisnavStatusMenu** — Visual navigation status.
- **TrackingTimer** — Tracking or mission timing.
- **ThreadsPopUp** — Threat-related pop-up when selectedDetection is set.
- **ConnectionGuardian** — Connection health; can warn or block interaction.
- **HotkeysDialog** — Keyboard shortcuts (persistent and temporary, e.g. F1).
- **Debug:** Toggle (e.g. double-press “B”); affects debug layers and DebugTool visibility via handleDebugModeToggle and app/map state.
- **Side menu:** Expansion/collapse (sideMenuExpanded) changes main content width (e.g. 300px).

### 5.11 Shared Primitives (Component Factory)

Layout: Menu, MenuItem, SideBar, DraggableWindow, ExpandableSection, PopUp, NodeWrapper, MultiNodeWrapper, Grid, GridList, Cell, IconsSet.  
Buttons: Button, CollapsibleButton, HoldToConfirmButton, ButtonWithPopOver, IconHoldButton, AddButton.  
Inputs: Dropdown, Toggle, CircularSlider.  
Feedback: Spinner, Stopwatch.  
Context menu: Factory ContextMenu and component-level context menus.  
These are used across the components above and are not specified in full detail here.

---

## 6. Human Interface Design

### 6.1 Overview of User Interface

The operator sees one full-screen layout: a main content area (map + optional side panel) with a toolbar on top. A navigation menu selects which panel is visible. A separate control panel provides swarm controls. Optional video occupies the right side when enabled. Alerts, hotkeys help, and connection status are available globally. Dialogs and pop-ups overlay the layout as needed.

### 6.2 Layout and Screen Regions

- **Top:** Toolbar (full width of main content).
- **Center:** Map (fills main content area); overlaid by step-based panel when applicable.
- **Side panel:** One of ReadOnlyOrbitMenu, AgentsStatusMenu, SentinelPilotMenu, SentinelLayersMenu, SwarmManagementMenu, according to current step.
- **Right (optional):** Video panel (split-screen); width controlled by --right-width (and side menu if expanded).
- **Overlays / dialogs:** ConnectionGuardian, HotkeysDialog, SwarmControlPanel, ThreadsPopUp, debug UI.
- **Side menu:** Expandable region (e.g. 300px) that reduces main content width when expanded.

### 6.3 User Interactions

- **Navigation:** User selects a step in NavMenu → corresponding panel is shown.
- **Map:** Pan, zoom, layer visibility; selection of detections (drives ThreadsPopUp).
- **Toolbar:** Mission-related actions and countdown.
- **Swarm control panel:** Agent selection, layer toggles, command issuance.
- **Video:** Split-screen on/off; fullscreen close can return to PIP.
- **Hotkeys:** F1 for shortcut list; double-press B for debug mode.
- **Side menu:** Expand/collapse to reveal or hide side content.

---

## 7. Requirements Matrix

| Design Element           | Requirement / Note |
|--------------------------|--------------------|
| (To be filled when formal software requirements exist. Map each major component or interaction to a requirement ID.) |
