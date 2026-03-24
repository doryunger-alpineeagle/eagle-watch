# EagleWatch GCS -- Operator Manual

---

## 1. Overview

### 1.1 What is EagleWatch GCS

EagleWatch GCS is a Ground Control Station for real-time monitoring and control of Sentinel UAVs and airspace detections. It provides operators with a map-centric interface to observe Sentinel positions, track radar detections, receive system alerts, and interact with scan markers.

### 1.2 What the Operator Sees

The GCS displays real-time information from Sentinels operating in the field. On the interface, the operator can see:

- **Sentinel positions and flight paths** on the map, updated in real time
- **Altitude** (AMSL) and **ground speed** for each Sentinel
- **Battery**, **GPS**, and **signal strength** status indicators
- **Radar field-of-view** showing each Sentinel's radar coverage area
- **Detections** -- airborne objects tracked by the Sentinels' radars, displayed on the map with status-based color coding
- **Alerts** -- notifications for critical conditions such as low battery, GPS issues, connectivity loss, or excessive distance from home

### 1.3 External Data Integration

The GCS supports interoperability with external command-and-control systems:

- It can **receive** detection data from external sources, which appear as "external" detections on the map
- It can **share** Sentinel status reports and detection data outward, with support for TAK and SAPIENT-compliant data exchange

---

## 2. User Interface Overview

The EagleWatch GCS is a single-screen application. The operator sees a full-screen layout composed of the following regions:

### 2.1 Toolbar

The toolbar is a fixed bar at the top of the screen.

- In its default state it displays the **EagleWatch** logo and title
- In **mission mode** it shows the mission name, mission type, current status ("IN PROGRESS" or "PLANNING"), and mission action buttons (Edit Mission, End Mission)
- On the **right side**, an alerts bell icon opens the Alerts Menu. A badge appears on the icon when there are unread alerts
- A **tracking timer** is displayed in the toolbar to track elapsed time

### 2.2 Map

The map occupies the full screen and serves as the primary workspace. It displays:

- **Sentinel icons** -- each active Sentinel appears as an icon on the map with a name label and an altitude reading (AMSL). The Sentinel's recent flight path is drawn as a trail behind it
- **Radar field-of-view** -- shown as a semi-circular area around each Sentinel, representing the coverage area of the onboard radar
- **Detections** -- tracked airborne objects appear as icons surrounded by a colored ring. The color indicates the detection status:
  - Red -- confirmed / hostile
  - Orange -- approaching
  - Pink -- sentinel-sourced
  - Cyan -- external source
- **Lookout markers** -- operator-placed scan areas, shown as a pin with a surrounding radius circle (see Section 4)
- **Mission overlays** -- orbit and geofence areas when a mission is active

**Map control buttons** are located in the top-right corner of the map:

| Button | Action |
|--------|--------|
| Zoom in / Zoom out | Adjust the map view closer or farther |
| Fly-to-agent | One button per active Sentinel; centers the map on that Sentinel |
| Fly-to-marker | Centers the map on the placed lookout marker |
| Home | Returns the map view to the home position |

### 2.3 Control Panel

The Control Panel appears at the bottom center of the screen when agents are active. In its **collapsed** (default) view it shows a compact row of agent cells. Each cell displays:

- Sentinel icon and ID
- Alert indicators for battery, GPS, and signal
- Altitude (AMSL)
- Ground speed
- A color-coded status bar:
  - Green -- operational
  - Yellow -- warning
  - Red -- critical
  - Gray -- unknown

The panel can be **expanded** using the toggle button to reveal detailed per-agent tabs:

| Tab | Content |
|-----|---------|
| STATUS | Overview of the Sentinel's health, network connectivity, and GPS data |
| TOOLS | Access to the Scanner Display and Video Stream (when available) for the selected Sentinel |
| LAYERS | Toggles for path visibility, altitude display, and dynamic FOV display per Sentinel |

### 2.4 Alerts Menu

The Alerts Menu opens as a side panel on the right when the operator clicks the alerts bell icon in the toolbar. It contains a scrollable list of alerts, each showing:

- **Timestamp** -- when the alert was generated
- **Context** -- whether the alert relates to all agents or a specific Sentinel
- **Message** -- description of the alert condition
- **Severity coloring**:
  - Red background -- critical
  - Yellow background -- warning
  - Blue background -- informational

Unread alerts are marked with a red dot. Clicking an alert marks it as read and navigates to the relevant Sentinel's data in the Control Panel.

---

## 3. Basic Functionalities

### 3.1 Map Interaction

- **Pan** the map by clicking and dragging
- **Zoom** in and out using the scroll wheel or the zoom buttons in the top-right corner
- Use the **fly-to** buttons to quickly center the map on a specific Sentinel, a placed marker, or the home position

### 3.2 Sentinel Monitoring

Each active Sentinel is represented on the map by an icon showing its current position. Additional information displayed around the icon includes:

- **Name label** -- the Sentinel's identifier
- **Altitude** -- current altitude in meters AMSL
- **Flight path** -- a trail showing recent movement, with the most recent segment drawn in a brighter color
- **Radar FOV** -- a semi-circle showing the radar coverage area

For detailed Sentinel data, expand the Control Panel and select the relevant Sentinel:

- The **STATUS** tab shows health overview, network connectivity, and GPS information
- The **TOOLS** tab provides access to the Scanner Display (a radar-style visualization of the Sentinel's sensor data) and Video Stream when available
- The **LAYERS** tab allows toggling the visibility of the path, altitude display, and dynamic FOV overlay for that Sentinel

### 3.3 Detection Monitoring

Detections are airborne objects tracked by the Sentinels' radars. Each detection appears on the map as an icon surrounded by a colored ring:

| Color | Meaning |
|-------|---------|
| Red | Confirmed / hostile |
| Orange | Approaching |
| Pink | Sentinel-sourced |
| Cyan | External source |

- **Selecting a detection**: Click on a detection icon to select it. The selected detection is highlighted while other detections are dimmed. A details popup appears with additional information about the selected detection
- **Detection clusters**: When multiple detections overlap in the same area, a cluster popup appears showing all detections in that group, allowing the operator to distinguish between them

### 3.4 Alerts

The system continuously monitors Sentinel health and generates real-time alerts for the following conditions:

| Alert Category | Conditions |
|----------------|------------|
| Battery | Low battery, critical battery |
| GPS | GPS lost, GPS weak signal, GPS data unavailable |
| Connectivity | Sentinel offline, weak signal, critical signal |
| Multi-agent | No agents available, all agents offline |
| Distance | Home distance critical |

Alerts appear in the Alerts Menu (right side panel) with severity-based color coding. Clicking an alert navigates directly to the affected Sentinel's relevant data:

- Battery alerts open the Sentinel's Overview
- GPS alerts open the GPS data view
- Connectivity alerts open the Network data view

### 3.5 Control Panel Operations

The Control Panel at the bottom of the screen provides at-a-glance status for all active Sentinels:

- **Collapsed view** -- shows a compact row with each Sentinel's icon, ID, key alert indicators, altitude, speed, and status color
- **Expanded view** -- use the toggle button to expand the panel. Each Sentinel then shows detailed tabbed menus for status information and layer configuration

---

## 4. Markers Functionality (Scanning Mode)

### 4.1 What Are Markers

Lookout markers are circular scan areas that the operator can place on the map to designate a region of interest for sensor focus. Each marker has the following properties:

| Property | Default | Range |
|----------|---------|-------|
| Position | Where the operator places it | Anywhere on the map |
| Radius | 250 m | 50 m -- 500 m |
| Altitude (AMSL) | Set automatically based on current conditions | 10 m -- 5000 m |

Only **one marker** can exist on the map at a time. Adding a new marker removes the previous one.

### 4.2 Creating a Marker

1. **Right-click** on an empty area of the map
2. In the context menu that appears, hover over **"Markers"**
3. Click **"Add lookout marker"**
4. The marker appears at the clicked position, displayed as a pin icon with a surrounding circle representing the scan radius

### 4.3 Interacting with a Marker

Marker interactions require the map to be zoomed in close enough to the marker.

**Reposition**

Click and drag the marker to move it to a new location on the map.

**Resize (change radius)**

1. Double-click on the **circle outline** of the marker to enter resize mode
2. Adjust the radius by:
   - Dragging the circle outline inward or outward
   - Using the **mouse scroll wheel**
   - Pressing **Ctrl + Arrow keys** (left/right)
3. The radius can be set between 50 m and 500 m

**Change altitude**

1. Double-click on the **marker center** (the pin) to enter altitude mode
2. Adjust the altitude by:
   - Dragging **vertically** (up to increase, down to decrease)
   - Pressing **Ctrl + Arrow Up / Arrow Down**
3. The altitude can be set between 10 m and 5000 m AMSL

**Delete a marker**

- Hover over the marker to reveal the **delete icon**, then **long-press** it to confirm deletion
- Alternatively: right-click the map, go to **"Markers"**, and hold the **"Remove marker"** button for 2 seconds to confirm

### 4.4 Scanning Mode (Target Bubble)

Scanning mode directs sensor focus to the area defined by a marker. When scanning is active, the Sentinels adjust their sensor focus to the designated area.

**Start scanning**

1. Ensure a lookout marker is placed on the map
2. Right-click the map to open the context menu
3. Hover over **"Markers"**
4. Click **"Start Scan"**

**Stop scanning**

1. Right-click the map to open the context menu
2. Hover over **"Markers"**
3. Click **"Stop Scan"**

**Key behaviors:**

- Only **one scan target** can be active at a time
- **Detections can also be scanned** -- scanning a detection directs sensor focus to that detection's position
- When scanning is stopped, the Sentinels return to their default sensor behavior
