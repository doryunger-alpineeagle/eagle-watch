import maplibregl from "maplibre-gl";
import { store } from "../../store";
import { MapMarker } from "../../store/mapMarkersSlice";
import { pinIcon } from "./map-utils/svgCreator";
import {
  MARKER_COLORS,
  SCANNING_COLORS,
} from "./map-utils/mapMarkers/constants";

class CustomMapControls {
  private unsubscribe: (() => void) | null = null;
  private homePositionDiv: HTMLDivElement | null = null;
  private toggleDiv: HTMLDivElement | null = null;
  private markerButtonsContainer: HTMLDivElement | null = null;
  private agentButtonsContainer: HTMLDivElement | null = null;
  private markerButtons: Map<string, HTMLDivElement> = new Map();
  private agentButtons: Map<string, HTMLDivElement> = new Map();
  private markerImageUrls: Map<string, string> = new Map();
  private markerPositions: Map<string, string> = new Map();
  private agentPositions: Map<string, string> = new Map();
  private markerScanningStates: Map<string, boolean> = new Map();
  private agentOnlineStates: Map<string, boolean> = new Map();
  private lastMarkersCount: number = 0;
  private lastAgentsCount: number = 0;
  private markerUpdateInterval: NodeJS.Timeout | null = null;
  private agentUpdateInterval: NodeJS.Timeout | null = null;
  private homePositionUpdateInterval: NodeJS.Timeout | null = null;
  private readonly MARKER_UPDATE_INTERVAL_MS = 2000;
  private readonly AGENT_UPDATE_INTERVAL_MS = 2000;
  private readonly HOME_POSITION_UPDATE_INTERVAL_MS = 5000;
  private mapRef: maplibregl.Map | null = null;
  private lastHomePositionHash: string = "";

  private getPositionHash(position: [number, number]): string {
    return `${position[0].toFixed(6)},${position[1].toFixed(6)}`;
  }

  private getHomePositionHash(position: {
    latitude: number;
    longitude: number;
    altitude: number;
  }): string {
    return `${position.latitude.toFixed(6)},${position.longitude.toFixed(6)}`;
  }

  private createMarkerImageUrl(marker: MapMarker): string {
    const isScanning = marker.scanning || false;

    const color = isScanning ? SCANNING_COLORS[0] : MARKER_COLORS[0];
    const svgString = pinIcon(color);
    const blob = new Blob([svgString], { type: "image/svg+xml" });
    return URL.createObjectURL(blob);
  }

  private hasMarkersChanged(markers: MapMarker[]): boolean {
    if (markers.length !== this.lastMarkersCount) {
      return true;
    }

    const currentMarkerIds = new Set(markers.map((marker) => marker.id));
    const storedMarkerIds = new Set(this.markerPositions.keys());

    if (currentMarkerIds.size !== storedMarkerIds.size) {
      return true;
    }

    for (const markerId of currentMarkerIds) {
      if (!storedMarkerIds.has(markerId)) {
        return true;
      }
    }

    for (const marker of markers) {
      const currentScanningState = marker.scanning || false;
      const storedScanningState =
        this.markerScanningStates.get(marker.id) || false;

      if (currentScanningState !== storedScanningState) {
        this.markerScanningStates.set(marker.id, currentScanningState);
        return true;
      }
    }

    for (const marker of markers) {
      const currentPositionHash = this.getPositionHash(marker.position);
      const storedPositionHash = this.markerPositions.get(marker.id);

      if (storedPositionHash !== currentPositionHash) {
        return true;
      }
    }

    return false;
  }

  private hasAgentsChanged(
    agents: {
      name: string;
      global_position?: { lat: number; lon: number; alt: number };
    }[],
  ): boolean {
    if (agents.length !== this.lastAgentsCount) {
      return true;
    }

    const currentAgentIds = new Set(agents.map((agent) => agent.name));
    const storedAgentIds = new Set(this.agentPositions.keys());

    if (currentAgentIds.size !== storedAgentIds.size) {
      return true;
    }

    for (const agentId of currentAgentIds) {
      if (!storedAgentIds.has(agentId)) {
        return true;
      }
    }

    for (const agent of agents) {
      const currentOnlineState = this.isAgentOnline(agent.name);
      const storedOnlineState = this.agentOnlineStates.get(agent.name) || false;

      if (currentOnlineState !== storedOnlineState) {
        this.agentOnlineStates.set(agent.name, currentOnlineState);
        return true;
      }
    }

    for (const agent of agents) {
      const currentPositionHash = this.getAgentPositionHash(agent);
      const storedPositionHash = this.agentPositions.get(agent.name);

      if (storedPositionHash !== currentPositionHash) {
        return true;
      }
    }

    return false;
  }

  private isAgentOnline(agentName: string): boolean {
    const activeNodes = store.getState().swarmData.activeNodes;
    return activeNodes && activeNodes.includes(agentName);
  }

  private getAgentPositionHash(agent: {
    name: string;
    global_position?: { lat: number; lon: number; alt: number };
  }): string {
    if (
      !agent.global_position ||
      typeof agent.global_position.lat !== "number" ||
      typeof agent.global_position.lon !== "number" ||
      typeof agent.global_position.alt !== "number" ||
      agent.global_position.lat === 0 ||
      agent.global_position.lon === 0 ||
      agent.global_position.alt === 0
    ) {
      return "invalid";
    }

    const hash = `${agent.global_position.lat.toFixed(6)},${agent.global_position.lon.toFixed(6)}`;
    return hash;
  }

  private hasHomePositionChanged(): boolean {
    const currentPosition = store.getState().appData.appState
      .currentPosition as {
      latitude: number;
      longitude: number;
      altitude: number;
    };

    if (!currentPosition) return false;

    const currentHash = this.getHomePositionHash(currentPosition);
    const hasChanged = currentHash !== this.lastHomePositionHash;

    if (hasChanged) {
      this.lastHomePositionHash = currentHash;
    }

    return hasChanged;
  }

  private startMarkerUpdateInterval() {
    if (this.markerUpdateInterval) {
      clearInterval(this.markerUpdateInterval);
    }

    this.markerUpdateInterval = setInterval(() => {
      this.updateMarkerButtons();
    }, this.MARKER_UPDATE_INTERVAL_MS);
  }

  private stopMarkerUpdateInterval() {
    if (this.markerUpdateInterval) {
      clearInterval(this.markerUpdateInterval);
      this.markerUpdateInterval = null;
    }
  }

  private startAgentUpdateInterval() {
    if (this.agentUpdateInterval) {
      clearInterval(this.agentUpdateInterval);
    }

    this.agentUpdateInterval = setInterval(() => {
      this.updateAgentButtons();
    }, this.AGENT_UPDATE_INTERVAL_MS);
  }

  private stopAgentUpdateInterval() {
    if (this.agentUpdateInterval) {
      clearInterval(this.agentUpdateInterval);
      this.agentUpdateInterval = null;
    }
  }

  private startHomePositionUpdateInterval() {
    if (this.homePositionUpdateInterval) {
      clearInterval(this.homePositionUpdateInterval);
    }

    this.homePositionUpdateInterval = setInterval(() => {
      this.updateHomePositionButton();
    }, this.HOME_POSITION_UPDATE_INTERVAL_MS);
  }

  private stopHomePositionUpdateInterval() {
    if (this.homePositionUpdateInterval) {
      clearInterval(this.homePositionUpdateInterval);
      this.homePositionUpdateInterval = null;
    }
  }

  private updateHomePositionButton() {
    if (!this.homePositionDiv) return;

    const currentPosition = store.getState().appData.appState
      .currentPosition as {
      latitude: number;
      longitude: number;
      altitude: number;
    };

    const isValidHomePosition =
      currentPosition &&
      currentPosition.latitude !== 0 &&
      currentPosition.longitude !== 0;

    const currentDisplay = this.homePositionDiv.style.display;
    const shouldDisplay = isValidHomePosition ? "block" : "none";

    if (currentDisplay !== shouldDisplay) {
      this.homePositionDiv.style.display = shouldDisplay;
    }
  }

  private updateMarkerButtons() {
    if (!this.markerButtonsContainer || !this.mapRef) return;

    const markers = store.getState().mapMarkers.markers as MapMarker[];

    if (markers.length === 0) {
      this.stopMarkerUpdateInterval();
      this.clearAllMarkerButtons();
      return;
    }

    if (!this.markerUpdateInterval) {
      this.startMarkerUpdateInterval();
    }

    if (!this.hasMarkersChanged(markers)) {
      return;
    }

    this.lastMarkersCount = markers.length;

    const currentMarkerIds = new Set(markers.map((marker) => marker.id));
    for (const [markerId, buttonDiv] of this.markerButtons.entries()) {
      if (!currentMarkerIds.has(markerId)) {
        this.markerButtonsContainer?.removeChild(buttonDiv);
        this.markerButtons.delete(markerId);
        const imageUrl = this.markerImageUrls.get(markerId);
        if (imageUrl) {
          URL.revokeObjectURL(imageUrl);
          this.markerImageUrls.delete(markerId);
        }
        this.markerPositions.delete(markerId);
      }
    }

    markers.forEach((marker) => {
      let buttonDiv = this.markerButtons.get(marker.id);
      let imageUrl = this.markerImageUrls.get(marker.id);

      const expectedHash = `${marker.id}-${marker.scanning || false}`;
      const currentHash = imageUrl
        ? this.markerImageUrls.get(`${marker.id}-hash`)
        : null;

      if (!imageUrl || currentHash !== expectedHash) {
        if (imageUrl) {
          URL.revokeObjectURL(imageUrl);
        }
        imageUrl = this.createMarkerImageUrl(marker);
        this.markerImageUrls.set(marker.id, imageUrl);
        this.markerImageUrls.set(`${marker.id}-hash`, expectedHash);
      }

      this.markerPositions.set(
        marker.id,
        this.getPositionHash(marker.position),
      );

      if (!buttonDiv) {
        buttonDiv = document.createElement("div");
        buttonDiv.className = "h-[35px] w-[35px] m-[3px]";
        this.markerButtons.set(marker.id, buttonDiv);
        this.markerButtonsContainer?.appendChild(buttonDiv);
      }

      buttonDiv.innerHTML = `
        <button class="bg-background border-[1px] border-buttonOutline cursor-pointer rounded-[4px] p-[8px] h-[35px] w-full flex items-center justify-center">
          <div class="relative top-[1px]">
            <img class="h-[30px] w-[30px]" src="${imageUrl}" alt="Fly to Marker" />
          </div>
        </button>
      `;

      const markerButton = buttonDiv.querySelector("button");
      if (markerButton) {
        markerButton.addEventListener("mouseenter", () => {
          (markerButton as HTMLElement).style.backgroundColor = "#0246438A";
        });
        markerButton.addEventListener("mouseleave", () => {
          (markerButton as HTMLElement).style.backgroundColor = "";
        });
        markerButton.addEventListener("click", () => {
          this.mapRef!.flyTo({
            center: marker.position,
            zoom: 15,
            essential: true,
          });
        });
      }
    });
  }

  private clearAllMarkerButtons() {
    if (!this.markerButtonsContainer) return;

    for (const [markerId, buttonDiv] of this.markerButtons.entries()) {
      this.markerButtonsContainer.removeChild(buttonDiv);
      const imageUrl = this.markerImageUrls.get(markerId);
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
        this.markerImageUrls.delete(markerId);
      }
      this.markerPositions.delete(markerId);
      this.markerScanningStates.delete(markerId);
    }

    this.markerButtons.clear();
    this.lastMarkersCount = 0;
  }

  private updateAgentButtons() {
    if (!this.agentButtonsContainer || !this.mapRef) return;

    const swarmData = store.getState().swarmData;
    const agentsData = swarmData.agentsData;

    if (!agentsData || Object.keys(agentsData).length === 0) {
      this.clearAllAgentButtons();
      return;
    }

    if (!this.agentUpdateInterval) {
      this.startAgentUpdateInterval();
    }

    const agents = Object.keys(agentsData)
      .map((agentId: string) => {
        const agent = agentsData[agentId];
        if (agent && typeof agent === "object") {
          return { ...agent, name: agentId };
        }
        return null;
      })
      .filter((agent) => !!agent) as {
      name: string;
      global_position?: { lat: number; lon: number; alt: number };
    }[];

    if (!this.hasAgentsChanged(agents)) {
      return;
    }

    this.lastAgentsCount = agents.length;

    const currentAgentIds = new Set(agents.map((agent) => agent.name));
    for (const [agentId, buttonDiv] of this.agentButtons.entries()) {
      if (!currentAgentIds.has(agentId)) {
        this.agentButtonsContainer?.removeChild(buttonDiv);
        this.agentButtons.delete(agentId);
        this.agentPositions.delete(agentId);
      }
    }

    agents.forEach((agent) => {
      const positionHash = this.getAgentPositionHash(agent);
      if (positionHash === "invalid") {
        return;
      }

      let buttonDiv = this.agentButtons.get(agent.name);
      this.agentPositions.set(agent.name, positionHash);

      if (!buttonDiv) {
        buttonDiv = document.createElement("div");
        buttonDiv.className = "h-[35px] w-[35px] m-[3px]";
        this.agentButtons.set(agent.name, buttonDiv);
        this.agentButtonsContainer?.appendChild(buttonDiv);
      }

      const isOnline = this.isAgentOnline(agent.name);
      const iconSrc = isOnline
        ? "/icons/agent-icon-button.png"
        : "/icons/agent-offline-icon-button.png";
      const agentName = agent.name;

      buttonDiv.innerHTML = `
        <button class="bg-background border-[1px] border-buttonOutline cursor-pointer rounded-[4px] p-[8px] h-[35px] w-full flex items-center justify-center relative">
          <img class="h-[20px] w-[20px] relative top-[5.5px] -right-2" src="${iconSrc}" alt="Fly to Agent ${agentName}" />
          <span class="absolute -top-[2px] text-[8.5px] text-center text-white font-extrabold">${agentName}</span>
        </button>
      `;

      const agentButton = buttonDiv.querySelector("button");
      if (agentButton) {
        agentButton.addEventListener("mouseenter", () => {
          (agentButton as HTMLElement).style.backgroundColor = "#0246438A";
        });
        agentButton.addEventListener("mouseleave", () => {
          (agentButton as HTMLElement).style.backgroundColor = "";
        });
        agentButton.addEventListener("click", () => {
          if (agent.global_position) {
            this.mapRef!.flyTo({
              center: [agent.global_position.lon, agent.global_position.lat],
              zoom: 15,
              essential: true,
            });
          }
        });
      }
    });
  }

  private clearAllAgentButtons() {
    if (!this.agentButtonsContainer) return;

    for (const [agentId, buttonDiv] of this.agentButtons.entries()) {
      this.agentButtonsContainer.removeChild(buttonDiv);
      this.agentPositions.delete(agentId);
    }

    this.agentButtons.clear();
    this.lastAgentsCount = 0;
  }

  onAdd(map: maplibregl.Map) {
    this.mapRef = map;
    const mapControllersContainer = document.createElement("div");
    mapControllersContainer.className =
      "maplibregl-ctrl flex flex-col absolute top-[100px] right-[3px] z-10";
    mapControllersContainer.id = "map-controllers-container";

    const zoomInDiv = document.createElement("div");
    zoomInDiv.className = "h-[35px] w-[35px] m-[3px]";
    zoomInDiv.innerHTML = `
      <button class="bg-background border-[1px] border-buttonOutline cursor-pointer rounded-[4px] p-[12px] h-[35px] w-full flex items-center justify-center">
        <img class="h-auto w-auto" src="/icons/zoom-in-map-controller.png" alt="Zoom in" />
      </button>
    `;
    const zoomInButton = zoomInDiv.querySelector("button");
    if (zoomInButton) {
      zoomInButton.addEventListener("mouseenter", () => {
        (zoomInButton as HTMLElement).style.backgroundColor = "#0246438A";
      });
      zoomInButton.addEventListener("mouseleave", () => {
        (zoomInButton as HTMLElement).style.backgroundColor = "";
      });
      zoomInButton.addEventListener("click", () => map.zoomIn());
    }
    mapControllersContainer.appendChild(zoomInDiv);

    const zoomOutDiv = document.createElement("div");
    zoomOutDiv.className = "h-[35px] w-[35px] m-[3px]";
    zoomOutDiv.innerHTML = `
      <button class="bg-background border-[1px] border-buttonOutline cursor-pointer rounded-[4px] p-[12px] h-[35px] w-full flex items-center justify-center">
        <img class="h-auto w-auto" src="/icons/zoom-out-map-controller.png" alt="Zoom out" />
      </button>
    `;
    const zoomOutButton = zoomOutDiv.querySelector("button");
    if (zoomOutButton) {
      zoomOutButton.addEventListener("mouseenter", () => {
        (zoomOutButton as HTMLElement).style.backgroundColor = "#0246438A";
      });
      zoomOutButton.addEventListener("mouseleave", () => {
        (zoomOutButton as HTMLElement).style.backgroundColor = "";
      });
      zoomOutButton.addEventListener("click", () => map.zoomOut());
    }
    mapControllersContainer.appendChild(zoomOutDiv);

    const useMapButtons = store.getState().featureFlags.useMapButtons;
    if (useMapButtons) {
      this.homePositionDiv = document.createElement("div");
      this.homePositionDiv.className = "h-[35px] w-[35px] m-[3px] hidden";
      this.homePositionDiv.innerHTML = `
      <button class="bg-background border-[1px] border-buttonOutline cursor-pointer rounded-[4px] p-[8px] h-[35px] w-full flex items-center justify-center">
        <img class="h-[20px] w-[20px]" src="/icons/home-position-icon.png" alt="Fly to Home Position" />
      </button>
    `;
      const homePositionButton = this.homePositionDiv.querySelector("button");
      if (homePositionButton) {
        homePositionButton.addEventListener("mouseenter", () => {
          (homePositionButton as HTMLElement).style.backgroundColor =
            "#0246438A";
        });
        homePositionButton.addEventListener("mouseleave", () => {
          (homePositionButton as HTMLElement).style.backgroundColor = "";
        });
        homePositionButton.addEventListener("click", () => {
          const currentPosition = store.getState().appData.appState
            .currentPosition as {
            latitude: number;
            longitude: number;
            altitude: number;
          };
          if (
            currentPosition &&
            currentPosition.latitude !== 0 &&
            currentPosition.longitude !== 0
          ) {
            map.flyTo({
              center: [currentPosition.longitude, currentPosition.latitude],
              zoom: 14,
              essential: true,
            });
          }
        });
      }
      mapControllersContainer.appendChild(this.homePositionDiv);

      this.agentButtonsContainer = document.createElement("div");
      this.agentButtonsContainer.className = "flex flex-col";
      mapControllersContainer.appendChild(this.agentButtonsContainer);

      this.markerButtonsContainer = document.createElement("div");
      this.markerButtonsContainer.className = "flex flex-col";
      mapControllersContainer.appendChild(this.markerButtonsContainer);

      this.startHomePositionUpdateInterval();
      this.startMarkerUpdateInterval();
      this.startAgentUpdateInterval();

      this.updateHomePositionButton();
      this.updateMarkerButtons();
      this.updateAgentButtons();
    }

    if (useMapButtons) {
      let previousMarkersCount = 0;
      this.unsubscribe = store.subscribe(() => {
        const markers = store.getState().mapMarkers.markers as MapMarker[];
        const currentMarkersCount = markers.length;

        if (currentMarkersCount !== previousMarkersCount) {
          previousMarkersCount = currentMarkersCount;

          if (currentMarkersCount > 0 && !this.markerUpdateInterval) {
            this.startMarkerUpdateInterval();
          }

          this.updateMarkerButtons();
        }
      });

      const videoContainer = document.createElement("div");
      videoContainer.id = "map-video-container";
      videoContainer.style.position = "relative";
      videoContainer.style.marginTop = "6px";
      mapControllersContainer.appendChild(videoContainer);
    }

    return mapControllersContainer;
  }

  onRemove() {
    this.stopMarkerUpdateInterval();
    this.stopAgentUpdateInterval();
    this.stopHomePositionUpdateInterval();

    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }

    for (const imageUrl of this.markerImageUrls.values()) {
      if (imageUrl && !imageUrl.includes("hash")) {
        URL.revokeObjectURL(imageUrl);
      }
    }
    this.markerImageUrls.clear();
    this.markerPositions.clear();
    this.agentPositions.clear();

    const element = document.getElementById("map-controls-wrapper");
    if (element) {
      element.parentNode?.removeChild(element);
    }
  }
}

export default CustomMapControls;
