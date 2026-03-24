import maplibregl from "maplibre-gl";

interface PulseManager {
  createPulseEffect: (markerId: string, mapRef: maplibregl.Map) => void;
  destroyPulseEffect: (markerId: string, mapRef: maplibregl.Map) => void;
  destroyAllPulseEffects: (mapRef: maplibregl.Map) => void;
  pausePulseEffect: (markerId: string, mapRef: maplibregl.Map) => void;
  resumePulseEffect: (markerId: string) => void;
}

class PulseManagerImpl implements PulseManager {
  private activePulses: Set<string> = new Set();
  private pausedPulses: Set<string> = new Set();

  createPulseEffect(markerId: string, mapRef: maplibregl.Map): void {
    if (this.activePulses.has(markerId)) {
      return;
    }

    this.addPulseAnimation(markerId, mapRef);
    this.activePulses.add(markerId);
  }

  destroyPulseEffect(markerId: string, mapRef: maplibregl.Map): void {
    if (!this.activePulses.has(markerId)) {
      return;
    }

    const markerLayerId = `lookout-layer-${markerId}`;
    if (mapRef && mapRef.getLayer(markerLayerId)) {
      mapRef.setLayoutProperty(markerLayerId, "icon-size", 1);
    }

    this.activePulses.delete(markerId);
    this.pausedPulses.delete(markerId);
  }

  destroyAllPulseEffects(mapRef: maplibregl.Map): void {
    this.activePulses.forEach((markerId) => {
      this.destroyPulseEffect(markerId, mapRef);
    });
  }

  pausePulseEffect(markerId: string, mapRef: maplibregl.Map): void {
    if (this.activePulses.has(markerId) && !this.pausedPulses.has(markerId)) {
      this.pausedPulses.add(markerId);

      const markerLayerId = `lookout-layer-${markerId}`;
      if (mapRef && mapRef.getLayer(markerLayerId)) {
        mapRef.setLayoutProperty(markerLayerId, "icon-size", 1);
      }
    }
  }

  resumePulseEffect(markerId: string): void {
    if (this.pausedPulses.has(markerId)) {
      this.pausedPulses.delete(markerId);
    }
  }

  private addPulseAnimation(markerId: string, mapRef: maplibregl.Map): void {
    let phase = 0;

    const animate = () => {
      if (!this.activePulses.has(markerId)) {
        return;
      }

      if (this.pausedPulses.has(markerId)) {
        requestAnimationFrame(animate);
        return;
      }

      phase += 0.03;
      const scale = 0.85 + 0.3 * Math.sin(phase);

      const markerLayerId = `lookout-layer-${markerId}`;
      if (mapRef && mapRef.getLayer(markerLayerId)) {
        mapRef.setLayoutProperty(markerLayerId, "icon-size", scale);
      }

      requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }
}

export const pulseManager = new PulseManagerImpl();
