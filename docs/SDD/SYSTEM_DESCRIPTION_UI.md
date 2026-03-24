# Software Design Document — EagleWatch

**Product:** EagleGCS Ground Control Station (POC)  
**Scope:** User interface of the main application (production UI only; tutorial/sandbox out of scope)  
**Format:** Markdown — editable in any text editor.

---

## 1. Introduction

### 1.1 Purpose

This Software Design Document (SDD) describes the design of the user interface of the GCS Frontend. It is intended for developers, maintainers, and reviewers who need to understand the UI architecture, data flow, and human-interface design. It serves as the design reference for the production UI (tutorial and sandbox modes are excluded).

### 1.2 Scope

Layout, major UI areas, state and data that drive the UI, user interactions, and human-interface design of the main application view.

### 1.3 Overview of This Document

- **Section 2** — System overview: high-level description of the UI and its context.
- **Section 3** — System architecture: layout structure, decomposition, and design rationale.
- **Section 4** — Data design: state and data structures that the UI consumes.
- **Section 5** — Component design: description of major functional areas.
- **Section 6** — Human interface design: layout, screens, and user interactions.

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
| PIP | Picture-in-Picture (video) |
| RTL | Return to Launch |
| Visnav | Visual navigation |

---

## 2. System Overview

The GCS Frontend is a single-page web application that provides the operator interface for the Ground Control Station. The UI is organized around:

- A **map** as the central workspace displaying agents, detections, radar coverage, and mission-related layers.
- A **toolbar** for mission status and alerts.
- A **swarm control panel** for monitoring and managing agents within the swarm.
- Optional **video feeds** (split-screen or picture-in-picture) when the video module is enabled.

Real-time data is supplied via WebSocket. Global UI state is managed in a centralized store. The design uses a single full-screen layout with the map as the primary workspace and additional panels layered around it.

---

## 3. System Architecture

### 3.1 Architectural Design

The application is structured as a single-view layout with no page-based routing. All content regions are conditionally shown based on application state and enabled modules. The main regions are:

- **Toolbar** — Top bar displaying mission status, alerts, and top-level actions. Visible once a mission is active.
- **Map** — The central workspace occupying the main content area, displaying agents, detections, radar, and mission layers.
- **Swarm control panel** — Panel for swarm-level operations (agent status, layers, tools).
- **Video panel** (optional) — Occupies the right side of the screen when the video module is enabled and split-screen mode is active.

### 3.2 Decomposition Description

The UI decomposes into these functional layers:

1. **Layout shell** — Manages overall screen regions, responsive widths, and conditional visibility of top-level areas (toolbar, map, video).
2. **Map subsystem** — The map and its visualization layers (agents, paths, detections, radar, mission geometry).
3. **Data processing** — Receives real-time data via WebSocket, processes it (telemetry, health assessments, alerts), and updates the global store for consumption by all UI regions.

### 3.3 Design Rationale

- **Single view:** Keeps the mental model simple; all context lives in the global store rather than in route state.
- **Centralized state + WebSocket:** A single store fed by real-time WebSocket data ensures consistent updates across all UI regions.
- **Module-driven visibility:** Features like video are shown only when the corresponding module is enabled in configuration, keeping the UI clean for deployments that don't use them.

---

## 4. Data Design

### 4.1 Data Description

The UI consumes data from three categories:

**Application state (global store):**

- Mission details and configuration.
- UI preferences: split-screen enabled, selected detection, active layers.
- Swarm and agent data: agent list, per-agent telemetry, processed health data.

**Real-time data (WebSocket):**

- Agent positions, telemetry, and flight paths.
- Detections and scanner data.
- Video stream metadata (when video module is enabled).

**Persistence:**

- A subset of UI preferences and context is persisted to survive page reloads.

### 4.2 Data Source Mapping

The following table maps UI data to its origin. **Source type** indicates whether the data comes from a ROS2 topic, is computed by backend/frontend, or is external. Redis and WebSocket are transport mechanisms, not sources.

Topic names use `{namespace}` for the agent name (e.g. `uav1`).

| UI data / display | Source type | Source | Processing / fallback |
|---|---|---|---|
| **Ground speed** | ROS2 topic | `{namespace}/eaglelink/gps_raw_int` — MAVLink GPS velocity field (cm/s). | Primary: GPS-reported velocity. Fallback: computed from consecutive position deltas. GPS value rejected if fix quality is insufficient. |
| **Altitude** | ROS2 topic | `{namespace}/eaglelink/position` (global altitude); `{namespace}/eaglelink/local_position` (local Z). | Backend computes height above ground using home position. UI displays global altitude and optionally local height. |
| **GPS status** | ROS2 topic | `{namespace}/eaglelink/gps_raw_int` — fix type, satellite count, accuracy estimates. | Mapped to health levels (good / degraded / critical). Drives GPS-related alerts. |
| **Battery** | ROS2 topic | `{namespace}/eaglelink/battery` — battery percentage. | Mapped to value, display string, and status (ok / low / critical). |
| **Position** (map) | ROS2 topic | `{namespace}/eaglelink/position` — GPS coordinates. | Displayed as agent icon on map. Path accumulated from position updates. |
| **Agent path** | Computed (BE+FE) | Derived from position topic. Backend maintains path history; frontend accumulates from high-rate updates. | Path restored on reconnect via initial data sync. |
| **Home distance** | Computed (FE) | From agent position and home position (both topic-sourced). | Haversine calculation; used for display and radio node assignment. |
| **Signal strength** | ROS2 topic | `/silvus/network_status` — per-node radio signal data. | Frontend assigns a radio node per agent, maps RSSI to 0–100% and status (strong / medium / weak). |
| **Connection** | Computed (BE) | From heartbeat messages on `/{agent_name}/mavlink/system/heartbeat`. | Agent is online if present in the backend's active nodes list. |
| **Visnav position** | ROS2 topic | `{namespace}/visnav/global` — visual navigation coordinates. | Displayed on map visnav layer; staleness logic may apply. |
| **Visnav status** | ROS2 topic | `{namespace}/visnav/status` — status string. | Display and monitoring alerts. |
| **Home position** | ROS2 topic | `{namespace}/eaglelink/home_position` — MAVLink home coordinates. | Used for home distance, height-above-ground, and map home marker. |
| **Detections** | ROS2 topic | `{namespace}/radar_tracker/adsb/send` or `{namespace}/radar_tracker/detection`, depending on radar message format config. | Backend applies extrapolation and staleness; frontend renders on map and scanner. |
| **RTL state** | ROS2 topic | `{namespace}/eaglelink/uav_state` — flight mode state. | Combined with command handling to determine RTL status. Drives display and alerts. |
| **Mission / orbit** | ROS2 topic | Orbit execution status, mission waypoints, waypoint reached events. | Drives mission layer display and orbit timeout monitoring. |
| **Swarm list** | Computed (BE) | From swarm creation/update commands and agent discovery (heartbeat + topic availability). | Backend aggregates agents, active nodes, and discoverable agents into swarm status. |
| **Mission details** | Computed | From application configuration and mission flow (not a ROS topic). | Drives toolbar and panel visibility. |
| **Video** | External | Video pipeline; stream list from configuration. | Displayed in split-screen or PIP mode; requires video module to be enabled. |
| **Alerts** | Computed (FE) | Derived from processed agent and swarm data (GPS, battery, signal, connection, RTL, monitoring). | Health assessments produce alerts; displayed in the toolbar. |

**Data delivery to UI:** Topic-sourced and computed data flows from agents_manager through Redis to the backend, which sends it to the frontend via WebSocket. Two channels are used: a ~1 s update for general swarm status (when data changes), and a ~150 ms update for high-rate telemetry fields.

---

## 5. Component Design

### 5.1 Map

The map is the central workspace occupying the main content area. It renders geographic data using a layered visualization approach:

- **Agent layers:** Agent icons, labels, altitude indicators, and flight paths.
- **Detection layers:** Detection markers and clusters.
- **Radar layers:** Radar field-of-view geometry and beam coverage.
- **Mission layers:** Orbits, waypoints, geofences, and other mission geometry.

The operator can pan, zoom, and toggle layer visibility.

### 5.2 Toolbar

A fixed bar at the top of the main content area. Displays mission status (e.g. countdown timers), alerts, and top-level actions. Visible only when a mission is active.

### 5.3 Swarm Control Panel

A dedicated panel for swarm-level operations, organized into tabs:

- **Agent status** — Overview of agent states within the swarm.
- **Agent layers** — Toggle map layers for individual agents.
- **Agent tools** — Agent-level tools and utilities.

### 5.4 Alerts

The alerts system monitors agent and swarm health data and presents warnings to the operator. Alert conditions include GPS degradation or loss, low battery, weak signal, connection loss, and RTL events. Alerts are surfaced through the toolbar.

### 5.5 Video (Optional)

When the video module is enabled, the UI can display one or more video streams. Two display modes are supported:

- **Split-screen:** A video panel occupies the right side of the screen, resizing the main content area.
- **Picture-in-Picture (PIP):** A small floating video overlay on top of the map.

### 5.6 Scanner Display

Displays scanner data including the scanner frustum (field of view), detected targets, and closest-target indicators. Provides situational awareness of nearby detections relative to the sentinel agent.

---

## 6. Human Interface Design

### 6.1 Overview of User Interface

The operator sees a single full-screen layout. The map fills the center as the primary workspace. A toolbar spans the top providing mission status and alerts. The swarm control panel provides agent-level monitoring and tools. An optional video panel can occupy the right side when enabled.

### 6.2 Layout and Screen Regions

- **Top:** Toolbar spanning the main content area width.
- **Center:** Map filling the main content area.
- **Right (optional):** Video panel in split-screen mode.
- **Swarm control panel:** Agent monitoring and tools.

### 6.3 User Interactions

- **Map:** Pan, zoom, toggle layer visibility, select detections for details.
- **Toolbar:** View mission status, alerts, and perform top-level actions.
- **Swarm control panel:** Monitor agents, toggle layers, use agent tools.
- **Video:** Toggle split-screen on/off; switch between fullscreen and PIP.

