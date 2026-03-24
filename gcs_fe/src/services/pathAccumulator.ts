import type { AgentPathPoint } from "../types";

interface GlobalPositionData {
  lat: number;
  lon: number;
  alt?: number;
  hgl?: number;
}

export const PATH_ACCUMULATOR_CONFIG = {
  MAX_PATH_LENGTH: 6000,
  SIMPLIFICATION_FACTOR: 5,
  UPDATE_INTERVAL_MS: 500,
  MIN_HGL_THRESHOLD: 5.0,
  MIN_COORD_THRESHOLD: 0.000001,
  BACKUP_INTERVAL_MS: 3000,
};

class PathAccumulator {
  private paths: Record<string, AgentPathPoint[]> = {};
  private lastUpdateTimes: Record<string, number> = {};
  private pathResetFlags: Record<string, boolean> = {};

  addPosition(agentId: string, position: GlobalPositionData): void {
    if (!agentId || !position) return;

    const { lat, lon, alt, hgl } = position;

    if (typeof lat !== "number" || typeof lon !== "number") return;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
    if (
      Math.abs(lat) < PATH_ACCUMULATOR_CONFIG.MIN_COORD_THRESHOLD ||
      Math.abs(lon) < PATH_ACCUMULATOR_CONFIG.MIN_COORD_THRESHOLD
    )
      return;
    if (
      Number.isNaN(lat) ||
      Number.isNaN(lon) ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon)
    )
      return;

    if (
      alt !== undefined &&
      typeof alt === "number" &&
      !Number.isNaN(alt) &&
      hgl !== undefined &&
      typeof hgl === "number" &&
      !Number.isNaN(hgl)
    ) {
      if (hgl <= PATH_ACCUMULATOR_CONFIG.MIN_HGL_THRESHOLD) {
        this.pathResetFlags[agentId] = false;
        return;
      }

      if (!this.pathResetFlags[agentId]) {
        this.paths[agentId] = [];
        this.pathResetFlags[agentId] = true;
      }
    }

    const now = Date.now();
    const lastUpdate = this.lastUpdateTimes[agentId] ?? 0;
    if (now - lastUpdate < PATH_ACCUMULATOR_CONFIG.UPDATE_INTERVAL_MS) return;

    if (!this.paths[agentId]) {
      this.paths[agentId] = [];
    }

    const point: AgentPathPoint = {
      lat,
      lon,
      alt,
      timestamp: now / 1000,
    };
    this.paths[agentId].push(point);

    if (this.paths[agentId].length > PATH_ACCUMULATOR_CONFIG.MAX_PATH_LENGTH) {
      this.paths[agentId] = this.simplifyPath(this.paths[agentId]);
    }

    this.lastUpdateTimes[agentId] = now;
  }

  getPath(agentId: string): AgentPathPoint[] {
    return this.paths[agentId] ? [...this.paths[agentId]] : [];
  }

  setPath(agentId: string, path: AgentPathPoint[]): void {
    if (Array.isArray(path)) {
      this.paths[agentId] = [...path];
      this.pathResetFlags[agentId] = true;
    }
  }

  getAllPaths(): Record<string, AgentPathPoint[]> {
    return { ...this.paths };
  }

  clear(agentId?: string): void {
    if (agentId) {
      delete this.paths[agentId];
      delete this.lastUpdateTimes[agentId];
      delete this.pathResetFlags[agentId];
    } else {
      this.paths = {};
      this.lastUpdateTimes = {};
      this.pathResetFlags = {};
    }
  }

  private simplifyPath(path: AgentPathPoint[]): AgentPathPoint[] {
    const simplified: AgentPathPoint[] = [];
    for (let i = 0; i < path.length; i++) {
      if (
        i % PATH_ACCUMULATOR_CONFIG.SIMPLIFICATION_FACTOR === 0 ||
        i === path.length - 1
      ) {
        simplified.push(path[i]);
      }
    }
    return simplified;
  }
}

const pathAccumulator = new PathAccumulator();
export default pathAccumulator;
