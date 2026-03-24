# EagleWatch GCS — Acceptance Test Plan (ATP)

| Field              | Value                          |
|--------------------|--------------------------------|
| **Document ID**    | ATP-EW-V0-001                  |
| **Version**        | 0.2                            |
| **Baseline**       | Version 0 — Feature Baseline   |
| **Date**           | 2026-02-09                     |
| **Author**         | Dor Yunger                     |
| **Reviewed By**    |                                |
| **Approved By**    |                                |

---

## 1. Purpose

This document defines the acceptance criteria and test procedures for the **EagleWatch Ground Control Station (GCS) Version 0** feature baseline. Each test case maps to a declared feature and specifies the steps, expected results, and pass/fail criteria required to accept the system.

## 2. Scope

The ATP covers all features included in the V0 baseline delivery.

## 3. References

| ID  | Document                              |
|-----|---------------------------------------|
| R-1 | EagleWatch V0 Feature Baseline        |
| R-2 | MIL-STD-2525C (future alignment)      |

## 4. Test Environment

| Component           | Requirement                                                  |
|---------------------|--------------------------------------------------------------|
| **Platform**        | EagleWatch GCS (web application)                             |
| **Simulation**      | EagleWatch Simulation sandbox with at least one active agent |
| **Browser**         | Chromium-based, latest stable                                |
| **Network**         | Localhost or LAN with all services reachable                 |
| **Data Sources**    | Simulated telemetry via sandbox or live agent feed           |

## 5. Test Conventions

| Status     | Meaning                                      |
|------------|----------------------------------------------|
| **PASS**   | All expected results observed                 |
| **FAIL**   | One or more expected results not met          |
| **N/T**    | Not tested (blocked or deferred)              |
| **N/A**    | Not applicable to current test configuration  |

---

## 6. Test Cases

### 6.1 Situational Awareness

#### ATP-SA-001 — Real-Time 3D Position on Map

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Real-time 3D position (icon on map) |
| **Preconditions**   | EagleWatch at least one agent (e.g. `uav1`) is active and transmitting telemetry |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the GCS frontend at `http://localhost:3001` | Map view loads with the operational area centered on the mission home position | | |
| 2 | Start the app | Agent icon appears on the map at the agent's current GPS position (uses `agent-icon.png` for UAV type; offline agents use `agent-offline-icon.png`) | | |
| 3 | Observe the agent icon over 10 seconds | Icon position updates smoothly in real time as the agent moves along its mission waypoints | | |


#### ATP-SA-002 — Altitude Display on Control Panel

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Real-time altitude indicator on the control panel |
| **Preconditions**   | Agent is active; control panel is visible at the bottom of the screen |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe the control panel (collapsed view) at the bottom of the screen | The agent cell shows an **ALT** group with a label "ALT" (top) and "AMSL" (sub-label) followed by a numeric value in meters | | |
| 2 | Observe the ground speed group next to altitude | A **SPEED** group with label "SPEED" (top) and "GROUND" (sub-label) is displayed alongside with a numeric value | | |
| 3 | Monitor the altitude value over 15 seconds during flight | Value updates in real time as the agent climbs, descends, or maintains altitude | | |
| 4 | Click the control panel to expand it; navigate to the STATUS tab | The Overview section shows an `AltitudeCell` with the altitude value matching the collapsed view | | |

---

#### ATP-SA-003 — System Health: GPS

| Field               | Detail |
|---------------------|--------|
| **Feature**         | System health — GPS displayed as traffic-light indication with Fix Type, Satellites, and Accuracy |
| **Preconditions**   | At least one agent is configured in the system |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the control panel and expand it; select the STATUS tab for an agent | GPS health section is visible under the GPS sub-tab | | |
| 2 | With GPS data available: verify traffic-light indicator | A color-coded reception indicator is displayed: **green** (good: fix ≥ 3, sats ≥ 10, eph < 150, h_acc < 1000), **yellow** (degraded: fix 2–3, sats 6–9, eph 150–300, h_acc 1000–2000), or **red** (critical: fix < 2, sats < 6, eph > 300, h_acc > 2000) | | |
| 3 | Verify **GPS RECEPTION** label | A colored text label (e.g. "GOOD", "DEGRADED", or "CRITICAL") is shown matching the traffic-light color | | |
| 4 | Verify **FIX TYPE** field | GPS fix type value is displayed (e.g. "3D Fix", "RTK Fixed") | | |
| 5 | Verify **SATELLITES** field | Number of visible satellites is displayed as a numeric value | | |
| 6 | Verify **ACCURACY** field | Horizontal accuracy metric (in mm) is displayed | | |
| 7 | With no GPS data (agent offline or not reporting) | GPS indicator reflects the absence of data (red / critical state); no stale values are shown | | |
| 8 | In collapsed control panel, observe the agent cell | If GPS is degraded or lost, a GPS alert icon appears with a blinking red "X" overlay | | |

---

#### ATP-SA-004 — Battery Health (State of Charge)

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Battery SoC displayed on the status tab of the control panel |
| **Preconditions**   | At least one agent is configured in the system |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the control panel, expand it, and navigate to the STATUS tab → Overview | A `BatteryCell` is visible showing a battery icon and percentage value | | |
| 2 | With battery data available: verify battery icon matches level | Icon reflects charge level: full (> 60%), half (30–60%), quarter (< 30%), or empty | | |
| 3 | Verify SoC percentage | A percentage value (e.g. "78%") is displayed next to the battery icon | | |
| 4 | Observe over time as battery depletes | SoC value decreases consistent with battery drain | | |
| 5 | With no battery data (agent offline or not reporting) | Battery indicator reflects the absence of data; no stale values are shown | | |
| 6 | Observe collapsed control panel when battery is low (< 30%) | A battery alert icon with a blinking red "X" appears in the agent's issue area | | |
| 7 | Navigate to the Sentinel sidebar → ENERGY tab | `BatteryStatusMenu` shows per-agent battery status with icons and percentages | | |

---

#### ATP-SA-005 — Communication State (Silvus)

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Communication state indicator for Silvus radio link |
| **Preconditions**   | At least one agent is configured in the system |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the control panel, expand it, and navigate to STATUS tab → Network sub-tab | The Communication section is visible showing a `CommunicationSignalIndicator` | | |
| 2 | With Silvus data available: verify **SIGNAL STRENGTH** field | A signal strength value and visual indicator are displayed; strength is derived from the Silvus node's signal (scaled 0–100%) | | |
| 3 | Verify **CALCULATED DISTANCE** field | Distance to the Silvus node is displayed | | |
| 4 | Verify **TOTAL AIR TIME** field | Cumulative air time is displayed | | |
| 5 | With no Silvus data (agent offline or radio link unavailable) | Communication indicator reflects the absence of data; no stale values are shown | | |
| 6 | Observe collapsed control panel with weak or no signal | A Silvus/signal alert icon appears in the agent's issue area | | |
| 7 | If Silvus data stops for > 10 seconds | Data is marked stale; indicator reflects disconnected state | | |

---

#### ATP-SA-006 — VisNav Data Display

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Display VisNav data when available |
| **Preconditions**   | Agent is transmitting VisNav telemetry (`visnav_position` and `visnav_status` present in data stream) |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Verify agent has VisNav data in telemetry | `visnav_position` (lat, lon) is present in the agent's data | | |
| 2 | Observe the map | A separate **VisNav icon** appears at the VisNav-reported position, distinct from the main agent icon; the main agent icon becomes semi-transparent (opacity reduced) | | |
| 3 | Verify VisNav icon color reflects status | Icon color matches VisNav status: **green** (tracking), **yellow** (unstable), **red** (uninitialized / no image / too low / relocalization / fail), **grey** (stale / no data) | | |
| 4 | Open the control panel → STATUS → GPS sub-tab | A **VISUAL NAVIGATION** section is visible showing VisNav status text and color | | |
| 5 | Navigate to the Sentinel sidebar → VisNav tab | `VisnavStatusMenu` shows per-agent VisNav status | | |
| 6 | Verify real-time updates | VisNav icon position and status update as new data arrives | | |

---

### 6.2 Mission Layers

#### ATP-ML-001 — Orbit Layer Display

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Orbit layer with orbit details (altitude and radius) |
| **Preconditions**   | An orbit mission is active or defined for an agent |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Ensure an orbit is defined (via mission plan or marker orbit command) | Orbit data exists in `appState.orbit` or `agentData.additional_features.orbit` | | |
| 2 | Observe the map with an active orbit | Orbit layer appears automatically on the map | | |
| 3 | Verify orbit circle | A filled circle (semi-transparent) with an outline is rendered centered on the orbit point | | |
| 4 | Verify orbit center point | A red dot marks the center of the orbit | | |
| 5 | Verify altitude label | A text label above the circle reads `ALTITUDE: <value>m` (e.g. "ALTITUDE: 80m") | | |
| 6 | Verify radius label | A text label reads `RADIUS: <value>m` (e.g. "RADIUS: 150m") | | |
| 7 | Change orbit parameters (if supported) and re-observe | Circle size and labels update to reflect new altitude/radius | | |

---

### 6.3 Markers

#### ATP-MK-001 — Draggable Map Marker

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Draggable marker across the map |
| **Preconditions**   | Map is loaded and operational |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Right-click on an empty area of the map | A context menu appears with an option "Add lookout marker" | | |
| 2 | Click "Add lookout marker" | A marker icon appears at the clicked location with a surrounding circle (default radius) | | |
| 3 | Click and hold the marker, then drag it to a new position | Cursor changes to grabbing; marker follows the drag movement; the marker circle temporarily hides during drag | | |
| 4 | Release the mouse button | Marker snaps to the new position; circle redraws at the new location; distance line to nearest agent updates | | |
| 5 | Use SHIFT+Arrow Keys to move the marker | Marker position shifts in the arrow direction | | |
| 6 | Verify marker coordinates update in Redux state | `mapMarkers` state reflects the new latitude/longitude | | |

---

#### ATP-MK-002 — Target Bubble Mode

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Change marker status to operate as target bubble |
| **Preconditions**   | A marker is placed on the map; Beams data is available, `REACT_APP_TARGET_BUBBLE` is enabled; scanner display is open |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Place a marker on the map and open the scanner display | Scanner shows the marker at the correct relative bearing and distance from the agent | | |
| 2 | Right-click on the map (with the marker active) and select "Start Scan" | Marker enters scanning mode | | |
| 3 | Alternatively, press Enter+Enter (double press) | Scanning mode toggles on/off for the active marker | | |
| 4 | Observe the scanner display | Scanner switches to target bubble mode — the radar beam visualization changes to a compact target bubble representation in the Artificial Horizon area | | |
| 5 | Right-click and select "Stop Scan" (or press Enter+Enter again) | Scanner returns to normal radar view; target bubble mode deactivates | | |

---

#### ATP-MK-003 — Distance Measurement to Nearest Agent

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Measurement between marker and nearest agent |
| **Preconditions**   | A marker is placed; at least one agent is active within 10 km |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Place a marker on the map within visual range of an active agent | Marker is displayed | | |
| 2 | Observe the distance line | A line is drawn from the marker to the nearest agent; a label at the midpoint displays the distance in meters (e.g. "350m") | | |
| 3 | Wait for agent to move along its mission | Distance value updates in real time as the agent moves closer to or farther from the marker | | |
| 4 | Drag the marker to a different position | Distance line and label update to reflect the new distance | | |
| 5 | If agent is beyond 10 km from the marker | Distance line is not displayed | | |

---

#### ATP-MK-004 — Adjustable Marker Radius

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Adjustable radius of a marker |
| **Preconditions**   | A marker is placed on the map; map zoom is ≥ 13 |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Zoom to level 13 or higher on a placed marker | Marker and its surrounding circle are visible | | |
| 2 | Double-click on the circle outline | Marker enters resize mode; cursor changes; a cyan outline appears; overlay displays current radius (e.g. "Radius: 200m") | | |
| 3 | Drag the circle outline inward or outward | Circle resizes in real time; overlay updates with new radius value | | |
| 4 | Use the scroll wheel while in resize mode | Radius adjusts by ±10 m per scroll step | | |
| 5 | Use Ctrl+Arrow Left / Ctrl+Arrow Right | Radius decreases / increases by 10 m | | |
| 6 | Click outside the circle or change zoom | Resize mode exits; radius value persists | | |
| 7 | Verify radius stays within bounds | Radius is clamped between 50 m and 1000 m | | |

---

#### ATP-MK-005 — Adjustable Marker Altitude

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Adjustable altitude of a marker |
| **Preconditions**   | A marker is placed on the map |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Double-click on the inner area of the marker (inside the circle) | Marker enters altitude mode; map pitch/bearing reset to 0; overlay displays current altitude (e.g. "AMSL: 80m") | | |
| 2 | Drag vertically (up/down) | Altitude value changes; an extrusion/shadow layer provides 3D visual feedback | | |
| 3 | Use Ctrl+Arrow Up / Ctrl+Arrow Down | Altitude increases / decreases | | |
| 4 | Click outside the marker or change zoom | Altitude mode exits; altitude value persists | | |
| 5 | Verify altitude stays within bounds | Altitude is clamped between 1 m and 500 m | | |

---

### 6.4 Threats / Detections

#### ATP-TD-001 — Display Detections from Multiple Sources

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Displaying detections from several sources |
| **Preconditions**   | Multiple detection sources are active (e.g. sentinel radar, external source) |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Ensure both sentinel and external detection sources are transmitting | Detection data arrives from more than one source | | |
| 2 | Observe the map | Detection icons appear for each detection | | |
| 3 | Verify sentinel detections | Sentinel detections use a **pink** icon (`c-unknown-uav-icon`, color `[245, 53, 131]`) with their `track_id` as a label | | |
| 4 | Verify external detections | External detections use a **green** icon (`c-unknown-external-uav-icon`, color `[108, 240, 187]`) | | |
| 5 | Verify detections from different sources are distinguishable | Icons differ by color and shape; source can be identified visually | | |

---

#### ATP-TD-002 — Detection Icons and Classification on Map

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Designated icons and classification on the map |
| **Preconditions**   | At least one detection is active |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe a new (unconfirmed) sentinel detection on the map | Icon is **pink** (`c-unknown-uav-icon`); label shows `track_id` | | |
| 2 | Confirm the detection (via threats popup) | Icon changes to **red** confirmed hostile (`c-hostile-uav-icon`, color `[218, 76, 33]`) | | |
| 3 | Set a detection to "approaching" (external) | Icon changes to **orange** approaching (`c-apprached-detection-icon`, color `[231, 159, 136]`) | | |
| 4 | Observe a scanning detection | Icon uses **orange pulsing** animation (`scanning-detection-icon`) | | |
| 5 | Verify stale detections | Detections that haven't been updated recently appear with reduced opacity | | |
| 6 | Verify each detection has a label | A text label with the `track_id` is displayed next to or below each icon | | |

---

#### ATP-TD-003 — Threats Popup with Details and Commands

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Threats popup with details and command options (follow target, broadcast/approach target) |
| **Preconditions**   | At least one detection/threat is active on the map |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Click on a detection icon on the map (or press D+D to open/close the detection window) | Threats popup (`ThreadsPopUp`) opens | | |
| 2 | Verify popup title | Title reflects classification: "HOSTILE UAV" (confirmed), "UNKNOWN UAV" (unconfirmed sentinel), "APPROACH UAV" (approaching), or "EXTERNAL DETECTION" (external) | | |
| 3 | Verify **Detection ID** field | The detection's unique ID is displayed | | |
| 4 | Verify **Velocity** field | 2D velocity value is displayed | | |
| 5 | Verify **Altitude** field | Altitude (AMSL) is displayed | | |
| 6 | Verify **Distance** field | Distance from the nearest agent is displayed | | |
| 7 | For a sentinel detection: click **BROADCAST DETECTION** | Detection status changes to `is_confirmed: true`; icon on map changes to red hostile; button text changes to "STOP BROADCAST" | | |
| 8 | Click **STOP BROADCAST** | Detection reverts to unconfirmed; icon returns to pink | | |
| 9 | For a sentinel detection: verify **FOLLOW TARGET** button is present | A "FOLLOW TARGET" button is displayed (keeps FoV adjuster on target) | | |
| 10 | Click **FOLLOW TARGET** | Detection status changes to `is_follow: true`; button changes to "CLEAR FOLLOW" | | |
| 11 | For an external detection: verify **APPROACH TARGET** button | An "APPROACH TARGET" button is displayed for external detections | | |
| 12 | Press SHIFT+D with a detection active | Detection scanning mode toggles on/off | | |
| 13 | Press SHIFT+R | All detections are removed for all swarm agents | | |

---

### 6.5 Control Panel

#### ATP-CP-001 — Consolidated Situational Awareness per Agent

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Display all situational awareness in one place per agent |
| **Preconditions**   | At least one agent is active |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe the control panel at the bottom of the screen (collapsed view) | Each agent has a cell showing: agent icon, agent name (e.g. "uav1"), ALT (AMSL), SPEED (GROUND), status bar, and any active issue icons | | |
| 2 | Verify agent icon | Icon matches agent type (UAV or MR) and online/offline state | | |
| 3 | Verify ALT AMSL value | Numeric altitude in meters is displayed and updating | | |
| 4 | Verify SPEED GROUND value | Numeric ground speed is displayed and updating | | |
| 5 | Verify status bar color | Status bar reflects overall agent health: **green** (ok), **yellow** (warning), **red** (critical) — driven by battery, GPS, signal, and connection status | | |
| 6 | Verify issue icons | If any subsystem is degraded, alert icons appear (battery, GPS, signal) with blinking red "X" overlays | | |
| 7 | Click the control panel to expand | Expanded view opens with tabbed menu per agent: STATUS, TOOLS, LAYERS | | |
| 8 | Navigate to STATUS tab | Overview shows battery, GPS, and signal status cells; sub-tabs show detailed GPS and Network information | | |

---

#### ATP-CP-002 — Centralized Tools, and Layers

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Centralized tools, and layers in one place |
| **Preconditions**   | Control panel is open and expanded |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Navigate to the **TOOLS** tab | Tool components are accessible from within the panel | | |
| 2 | Navigate to the **LAYERS** tab | Layer visibility toggles are available (PATH, and DYNAMIC FOV when radar is active) | | |
| 3 | Toggle the PATH layer off | Agent path trail disappears from the map | | |
| 4 | Toggle it back on | Path trail reappears on the map | | |

---

#### ATP-CP-003 — Agent Visual Feedback on Radar Activity

| Field               | Detail |
|---------------------|--------|
| **Feature**         | The agent's display turns visually distinct when radar beams are active |
| **Preconditions**   | Agent is active; radar data is being received |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe the agent cell on the control panel with no active radar beams | Agent cell has default background | | |
| 2 | Trigger or wait for radar beam data to arrive for the agent | Agent cell background changes to a **purple gradient** animation (wave effect) indicating active radar beams | | |
| 3 | When radar beam data stops | Purple gradient animation ceases; cell returns to default background | | |

---

### 6.6 Alerts Menu

#### ATP-AL-001 — System Health Reflection (Top Bar)

| Field               | Detail |
|---------------------|--------|
| **Feature**         | A component that reflects the current health of the system (top bar) |
| **Preconditions**   | System is running with at least one agent |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe the top toolbar of the application | An alerts icon is present | | |
| 2 | When alerts are present and unread | A notification badge appears on the alerts icon showing the unread count | | |
| 3 | Click the alerts icon | The alerts side panel expands on the right side of the screen | | |
| 4 | When a critical unread alert is generated | The alerts panel auto-expands (via `useAlertMonitor`) to bring attention to the critical alert | | |

---

#### ATP-AL-002 — Alert Messages from Health Matrix

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Generates alert messages by a pre-defined health matrix (right-hand side panel) |
| **Preconditions**   | System is running; health matrix rules are active (defined in `health_matrix.json`) |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the alerts panel (click the alerts icon or wait for auto-expand) | Alerts panel is visible on the right side (~300px wide) | | |
| 2 | Verify alerts are sorted | Unread alerts appear first, then sorted by timestamp (newest first) | | |
| 3 | Trigger a GPS degradation condition | A GPS-related alert is generated (e.g. `GPS_LOST`) with severity from the health matrix; the alert appears with a **red** (critical), **yellow** (warning), or **blue** (info) severity indicator | | |
| 4 | Trigger a low battery condition (< 30%) | A `CRITICAL_BATTERY` alert is generated and displayed | | |
| 5 | Verify alert content | Each alert shows: severity icon, agent name, descriptive message, and timestamp | | |
| 6 | Click on a GPS alert | Alert is marked as read; the control panel expands and navigates to the GPS sub-tab for the affected agent | | |
| 7 | Click on a battery alert | Control panel expands and navigates to the Overview section showing the battery cell | | |
| 8 | Resolve the condition (e.g. GPS recovers) | Alert updates or clears to reflect resolution | | |

---

### 6.7 Display Scanner

#### ATP-DS-001 — 3D Display with Markers and Detections

| Field               | Detail |
|---------------------|--------|
| **Feature**         | A 3D-like display that shows markers and detections relative to an agent |
| **Preconditions**   | At least one agent is active; markers and/or detections are present |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the display scanner (draggable window) | Scanner view renders with a radar-scope style display; the agent is at the center | | |
| 2 | Verify range rings | Concentric rings are displayed at 500 m, 1000 m, 1500 m, and 2000 m distances | | |
| 3 | Place a marker on the map within 2000 m of the agent | A `ScannerMarker` icon appears in the scanner at the correct relative bearing and distance from the agent, with an altitude line and label | | |
| 4 | Observe a detection within 2000 m | A `ScannerDetection` icon appears at the correct relative position, color-coded by classification: **red** (confirmed), **orange** (approaching), **pink** (sentinel), **green** (external) | | |
| 5 | Select a detection | Selected detection is highlighted in **magenta** | | |
| 6 | Move the agent (wait for flight path movement) | Marker and detection positions update relative to the agent's new position and heading | | |
| 7 | Verify perspective projection | Positions are rendered with a 65° 3D perspective rotation for depth effect | | |

---

#### ATP-DS-002 — Radar Data: Full Envelope, Dynamic FoV, Artificial Horizon

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Radar data including full envelope, dynamic FoV, and artificial horizon |
| **Preconditions**   | Radar data source is active and transmitting; `radar_fov_configuration` is available |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Open the display scanner with radar data active | Scanner shows radar overlay via `DynamicScannerFrustum` | | |
| 2 | Verify full radar envelope | Radar coverage area is rendered as SVG arcs showing the azimuth and elevation extents | | |
| 3 | Verify dynamic FoV | The Field of View indicator (frustum shape) updates in real time as the sensor azimuth/elevation changes; derived from `processedFOVData` min/max azimuth and elevation | | |
| 4 | Verify artificial horizon | A small (60x60 px) canvas in the `ArtificialHorizonData` component shows the agent's pitch and roll attitude as a horizon line | | |
| 5 | Change sensor orientation | FoV frustum rotates/resizes accordingly | | |
| 6 | Toggle radar layers | Radar FoV overlay can be shown or hidden via layer toggles | | |

---

### 6.8 Video Streaming

#### ATP-VS-001 — Video Streaming Display

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Designated display for video streaming |
| **Preconditions**   | A video source is active and streaming; `video_feeding` is enabled |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Verify video feeding is available | A PIP (Picture-in-Picture) placeholder appears on the map with text "Video Feeding Available" and a fullscreen button | | |
| 2 | Click the fullscreen button on the PIP | `SplitScreenVideoManager` opens as a full-screen video view | | |
| 3 | Select a video topic from the `SelectVideoTopic` dropdown | Dropdown lists available agents and their video topics | | |
| 4 | Select an agent/topic | MJPEG video stream renders in the video panel via `http://localhost:<httpPort>` at 1440x1080 aspect ratio | | |
| 5 | Verify stream stability over 60 seconds | No freezing, artifacts, or disconnections | | |
| 6 | Close the full-screen view | Returns to the map view with PIP | | |

---

### 6.9 Additional Features

#### ATP-AF-001 — Right-Click Context Menu for Markers

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Right-click manual for marker adjustments |
| **Preconditions**   | A marker is placed on the map |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Right-click on an empty area of the map (with a marker present) | A context menu appears with marker-related options: "Start Scan" / "Stop Scan", "Start Orbit Marker" / "Stop Orbit Marker", "Remove marker" | | |
| 2 | Select "Start Scan" | Marker enters scanning mode; scanner display reflects the scanning state | | |
| 3 | Select "Stop Scan" | Marker exits scanning mode | | |
| 4 | Select "Remove marker" (hold ~2 seconds to confirm) | Marker is removed from the map; associated circle, distance line, and delete icon are also removed | | |
| 5 | Right-click on an empty map with no marker present | Context menu shows "Add lookout marker" | | |
| 6 | Select "Add lookout marker" | A new marker appears at the clicked position | | |

---

#### ATP-AF-002 — Detection Display Details

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Detection display with 3rd-party labeling, target classification, and certainty |
| **Preconditions**   | Detections are active from one or more sources |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | Observe detections on the map | Each detection is displayed with an icon, color, and `track_id` label | | |
| 2 | Verify 3rd-party detection labeling | Detections with `source: "external"` are visually distinct (green icon, "EXTERNAL DETECTION" label in popup) from sentinel detections (pink icon) | | |
| 3 | Verify target classification | Classification states are reflected in icons: unconfirmed (pink/green), confirmed hostile (red), approaching (orange), scanning (orange pulsing), follow (red) | | |
| 4 | Click a detection to open the threats popup | Popup displays detection details including ID, velocity, altitude, and distance | | |
| 5 | Verify detection path trail | Recent detection positions leave a trail on the map showing movement history | | |

---

#### ATP-AF-003 — Hotkeys Dialog

| Field               | Detail |
|---------------------|--------|
| **Feature**         | Keyboard shortcuts dialog and hotkey support |
| **Preconditions**   | Application is loaded |

| Step | Action | Expected Result | Result | Comment |
|------|--------|-----------------|--------|---------|
| 1 | On first application load | Hotkeys dialog appears automatically | | |
| 2 | Click OK to dismiss | Dialog closes and does not reappear on subsequent loads | | |
| 3 | Press and hold F1 | Hotkeys overlay appears temporarily showing all available shortcuts | | |
| 4 | Release F1 | Hotkeys overlay disappears | | |
| 5 | Verify the dialog lists Map Markers hotkeys | CTRL+←/→ (radius), CTRL+↑/↓ (altitude), SHIFT+Arrow Keys (position), Enter+Enter (scan toggle) are shown | | |
| 6 | Verify the dialog lists Detections hotkeys | D+D (detection window), SHIFT+D (detection scan), SHIFT+R (remove all detections) are shown | | |

---

## 7. Test Summary

| Section                   | Total Tests | Pass | Fail | N/T | N/A |
|---------------------------|:-----------:|:----:|:----:|:---:|:---:|
| Situational Awareness     | 6           |      |      |     |     |
| Mission Layers            | 1           |      |      |     |     |
| Markers                   | 5           |      |      |     |     |
| Threats / Detections      | 3           |      |      |     |     |
| Control Panel             | 3           |      |      |     |     |
| Alerts Menu               | 2           |      |      |     |     |
| Display Scanner           | 2           |      |      |     |     |
| Video Streaming           | 1           |      |      |     |     |
| Additional Features       | 3           |      |      |     |     |
| **Total**                 | **26**      |      |      |     |     |

---

## 8. Sign-Off

| Role            | Name | Signature | Date |
|-----------------|------|-----------|------|
| Test Lead       |      |           |      |
| Project Manager |      |           |      |
| Customer Rep    |      |           |      |

---

## Appendix A — Future Considerations

| Item | Notes |
|------|-------|
| MIL-STD-2525C alignment | Threat icons and classification to align with military standard 2525C in a future version |
| GPS health documentation | Traffic-light indication thresholds: green (fix ≥ 3, sats ≥ 10, eph < 150, h_acc < 1000), yellow (fix 2–3, sats 6–9, eph 150–300, h_acc 1000–2000), red (fix < 2, sats < 6, eph > 300, h_acc > 2000) |
| Alerts health matrix documentation | Categories: GPS, battery, silvus, connection, swarm, visnav, monitoring — thresholds defined in `health_matrix.json` |
| Certainty of detection | Currently no explicit certainty/confidence field in detection data; `potentially_stale` exists but is not exposed as certainty in the UI |
| Unit settings | Limited implementation; distances shown in meters, coordinates in decimal degrees — full unit switching not yet available |
| Logs export | Not yet fully implemented in the frontend |