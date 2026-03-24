import type { AgentPathData } from "../../../../../types";

export const splitPathIntoSegments = (
  agentPath: AgentPathData,
): [number, number][][] => {
  const segments: [number, number][][] = [];

  if (Array.isArray(agentPath) && agentPath.length > 1) {
    const coordinates: [number, number][] = [];

    for (const point of agentPath) {
      if (
        typeof point.lon === "number" &&
        typeof point.lat === "number" &&
        !isNaN(point.lon) &&
        !isNaN(point.lat) &&
        Math.abs(point.lon) > 0.000001 &&
        Math.abs(point.lat) > 0.000001 &&
        point.lon !== 0 &&
        point.lat !== 0
      ) {
        coordinates.push([point.lon, point.lat]);
      }
    }

    if (coordinates.length > 1) {
      segments.push(coordinates);
    }
  }

  return segments;
};

export const createCircleCoordinates = (
  center: [number, number],
  radiusKm: number,
): [number, number][] => {
  const coordinates: [number, number][] = [];
  const segments = 32;

  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * 2 * Math.PI;
    const lat = center[1] + (radiusKm / 111.32) * Math.cos(angle);
    const lon =
      center[0] +
      (radiusKm / (111.32 * Math.cos((center[1] * Math.PI) / 180))) *
        Math.sin(angle);
    coordinates.push([lon, lat]);
  }

  return coordinates;
};
