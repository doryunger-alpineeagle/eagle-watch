import { circle } from "@turf/circle";
import { distance, point, bearing } from "@turf/turf";
import { ValidationResult } from "../components/map/map-utils/mapMarkers/types";
import maplibregl from "maplibre-gl";
import { DEFAULT_MARKER_CONFIG } from "../components/map/map-utils/mapMarkers/constants";
import { LAYER_CONSTANTS } from "../components/map/map-utils/deckgl/layerConstants";
import { MapMarker } from "../store/mapMarkersSlice";
import { DetectionData } from "../types/types";

export const createCirclePolygon = (
  center: { lat: number; lon: number },
  radius: number,
) => {
  const circleCenter = [center.lon, center.lat];
  return circle(circleCenter, radius / 1000);
};

export const calculateDistance = (
  point1: [number, number],
  point2: [number, number],
): number => {
  return distance(point(point1), point(point2), { units: "meters" });
};

export const calculateBearing = (
  point1: [number, number],
  point2: [number, number],
): number => {
  return bearing(point(point1), point(point2));
};

export const validateRadius = (
  radius: number,
  config = DEFAULT_MARKER_CONFIG,
): ValidationResult => {
  const { minRadius, maxRadius } = config;

  if (radius < minRadius) {
    return {
      isValid: false,
      value: minRadius,
      message: `Radius must be at least ${minRadius}m`,
    };
  }

  if (radius > maxRadius) {
    return {
      isValid: false,
      value: maxRadius,
      message: `Radius must be at most ${maxRadius}m`,
    };
  }

  return {
    isValid: true,
    value: radius,
  };
};

export const validateAltitude = (
  altitude: number,
  config = DEFAULT_MARKER_CONFIG,
): ValidationResult => {
  const { minAltitude, maxAltitude } = config;

  if (altitude < minAltitude) {
    return {
      isValid: false,
      value: minAltitude,
      message: `Altitude must be at least ${minAltitude}m`,
    };
  }

  if (altitude > maxAltitude) {
    return {
      isValid: false,
      value: maxAltitude,
      message: `Altitude must be at most ${maxAltitude}m`,
    };
  }

  return {
    isValid: true,
    value: altitude,
  };
};

export const constrainValue = (
  value: number,
  min: number,
  max: number,
): number => {
  return Math.max(min, Math.min(max, value));
};

export const calculateConstrainedRadius = (
  distanceInMeters: number,
  config = DEFAULT_MARKER_CONFIG,
): number => {
  return constrainValue(distanceInMeters, config.minRadius, config.maxRadius);
};

export const snapRadiusToSteps = (
  radius: number,
  stepSize: number = 10,
  config = DEFAULT_MARKER_CONFIG,
): number => {
  const snappedRadius = Math.round(radius / stepSize) * stepSize;
  return constrainValue(snappedRadius, config.minRadius, config.maxRadius);
};

export const calculateConstrainedAltitude = (
  baseAltitude: number,
  distanceInMeters: number,
  isNorth: boolean,
  config = DEFAULT_MARKER_CONFIG,
): number => {
  const calculatedAltitude = isNorth
    ? baseAltitude + distanceInMeters
    : baseAltitude - Math.abs(distanceInMeters);

  return constrainValue(
    calculatedAltitude,
    config.minAltitude,
    config.maxAltitude,
  );
};

export const convertScreenToMapCoordinates = (
  event: MouseEvent,
  mapRef: maplibregl.Map,
): [number, number] | null => {
  if (!mapRef) return null;

  const rect = mapRef.getContainer().getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const point = new maplibregl.Point(x, y);
  const lngLat = mapRef.unproject(point);
  return [lngLat.lng, lngLat.lat];
};

export const convertReactEventToMapCoordinates = (
  event: React.MouseEvent,
  mapRef: maplibregl.Map,
): [number, number] | null => {
  if (!mapRef) return null;

  const rect = mapRef.getContainer().getBoundingClientRect();
  const point = new maplibregl.Point(
    event.clientX - rect.left,
    event.clientY - rect.top,
  );
  const lngLat = mapRef.unproject(point);
  return [lngLat.lng, lngLat.lat];
};

export const calculateExtrapolatedPosition = (
  currentPosition: [number, number],
  velocity: number,
  heading: number,
  timeDeltaMs: number,
): [number, number] => {
  if (velocity <= 0 || timeDeltaMs <= 0) {
    return currentPosition;
  }

  const EARTH_RADIUS_KM = 6371;
  const timeDeltaSeconds = timeDeltaMs / 1000;
  const distanceKm = (velocity * timeDeltaSeconds) / 1000;
  const distanceRadians = distanceKm / EARTH_RADIUS_KM;

  const [currentLon, currentLat] = currentPosition;
  const currentLatRad = (currentLat * Math.PI) / 180;
  const currentLonRad = (currentLon * Math.PI) / 180;
  const headingRad = (heading * Math.PI) / 180;

  const newLatRad = Math.asin(
    Math.sin(currentLatRad) * Math.cos(distanceRadians) +
      Math.cos(currentLatRad) *
        Math.sin(distanceRadians) *
        Math.cos(headingRad),
  );

  const newLonRad =
    currentLonRad +
    Math.atan2(
      Math.sin(headingRad) *
        Math.sin(distanceRadians) *
        Math.cos(currentLatRad),
      Math.cos(distanceRadians) - Math.sin(currentLatRad) * Math.sin(newLatRad),
    );

  return [(newLonRad * 180) / Math.PI, (newLatRad * 180) / Math.PI];
};

export interface AltitudeLayerDimensions {
  widthMeters: number;
  heightMeters: number;
}

export interface AltitudeLayerCoordinates {
  widthDegrees: number;
  heightDegrees: number;
  textOffsetDegrees: [number, number];
}

export const metersToLatitudeDegrees = (meters: number): number => {
  const earthRadius = 6371000;
  return (meters / earthRadius) * (180 / Math.PI);
};

export const metersToLongitudeDegrees = (
  meters: number,
  latitude: number,
): number => {
  const earthRadius = 6371000;
  const latitudeRadians = (latitude * Math.PI) / 180;
  return meters / (earthRadius * Math.cos(latitudeRadians));
};

export const calculateAltitudeLayerDimensions = (
  baseDimensions: AltitudeLayerDimensions,
  currentZoom: number,
  baseZoom: number = LAYER_CONSTANTS.ALTITUDE.BASE_ZOOM,
  zoomMultiplier: number = LAYER_CONSTANTS.ALTITUDE.ZOOM_MULTIPLIER,
  agentLatitude: number,
): AltitudeLayerCoordinates => {
  let sizeMultiplier: number;

  if (currentZoom >= baseZoom) {
    sizeMultiplier = 1;
  } else {
    const zoomLevelDiff = baseZoom - currentZoom;
    sizeMultiplier = zoomLevelDiff * zoomMultiplier;
  }

  sizeMultiplier = Math.max(1, sizeMultiplier);

  const widthMeters = baseDimensions.widthMeters * sizeMultiplier;
  const heightMeters = baseDimensions.heightMeters * sizeMultiplier;

  return {
    widthDegrees: metersToLongitudeDegrees(widthMeters, agentLatitude),
    heightDegrees: metersToLatitudeDegrees(heightMeters),
    textOffsetDegrees: [
      metersToLongitudeDegrees(widthMeters / 2, agentLatitude),
      metersToLatitudeDegrees(heightMeters / 2),
    ],
  };
};

export const calculate3DDistance = (
  pos1: { lat: number; lon: number; alt: number },
  pos2: { lat: number; lon: number; alt: number },
): number => {
  const EARTH_RADIUS_METERS = 6371000;

  const lat1Rad = (pos1.lat * Math.PI) / 180;
  const lat2Rad = (pos2.lat * Math.PI) / 180;
  const deltaLatRad = ((pos2.lat - pos1.lat) * Math.PI) / 180;
  const deltaLonRad = ((pos2.lon - pos1.lon) * Math.PI) / 180;

  const a =
    Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
    Math.cos(lat1Rad) *
      Math.cos(lat2Rad) *
      Math.sin(deltaLonRad / 2) *
      Math.sin(deltaLonRad / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const horizontalDistance = EARTH_RADIUS_METERS * c;

  const altitudeDifference = Math.abs(pos2.alt - pos1.alt);
  const totalDistance = Math.sqrt(
    horizontalDistance * horizontalDistance +
      altitudeDifference * altitudeDifference,
  );

  return totalDistance;
};

export const calculateDangerLevel = (
  distance: number,
  threshold: number = LAYER_CONSTANTS.COLLISION.THRESHOLD_METERS,
): string => {
  if (distance > threshold) {
    return "safe";
  }

  const dangerPercentage = Math.round((1 - distance / threshold) * 100);
  return `${dangerPercentage}% danger`;
};

export const extractAgentPosition = (
  agentData: unknown,
): { lat: number; lon: number; alt: number } | null => {
  if (
    agentData &&
    typeof agentData === "object" &&
    (agentData as Record<string, unknown>).global_position &&
    typeof (agentData as Record<string, unknown>).global_position === "object"
  ) {
    const position = (agentData as Record<string, unknown>)
      .global_position as Record<string, unknown>;
    if (
      typeof position.lat === "number" &&
      typeof position.lon === "number" &&
      typeof position.alt === "number" &&
      !isNaN(position.lat) &&
      !isNaN(position.lon) &&
      !isNaN(position.alt) &&
      position.lat !== 0 &&
      position.lon !== 0 &&
      Math.abs(position.lat) > 0.001 &&
      Math.abs(position.lon) > 0.001
    ) {
      return {
        lat: position.lat,
        lon: position.lon,
        alt: position.alt,
      };
    }
  }
  return null;
};

export const calculateHomeDistance = (
  homePosition: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
    lat?: number;
    lon?: number;
    alt?: number;
  },
  agentPosition: {
    latitude?: number;
    longitude?: number;
    altitude?: number;
    lat?: number;
    lon?: number;
    alt?: number;
  },
): string | null => {
  const homeLat = homePosition.lat ?? homePosition.latitude;
  const homeLon = homePosition.lon ?? homePosition.longitude;
  const homeAlt = homePosition.alt ?? homePosition.altitude;

  const agentLat = agentPosition.lat ?? agentPosition.latitude;
  const agentLon = agentPosition.lon ?? agentPosition.longitude;
  const agentAlt = agentPosition.alt ?? agentPosition.altitude;

  if (
    !homePosition ||
    !agentPosition ||
    homeLat === 0 ||
    homeLon === 0 ||
    agentLat === 0 ||
    agentLon === 0 ||
    homeLat === undefined ||
    homeLon === undefined ||
    homeAlt === undefined ||
    agentLat === undefined ||
    agentLon === undefined ||
    agentAlt === undefined
  ) {
    return null;
  }

  const distance = calculate3DDistance(
    {
      lat: homeLat,
      lon: homeLon,
      alt: homeAlt,
    },
    {
      lat: agentLat,
      lon: agentLon,
      alt: agentAlt,
    },
  );

  return distance.toFixed(2);
};

export interface CircleIntersection {
  markerId: string;
  detectionId: string;
  intersectionArea: number;
}

export const checkCircleIntersection = (
  center1: [number, number],
  radius1: number,
  center2: [number, number],
  radius2: number,
): boolean => {
  const distanceBetweenCenters = distance(point(center1), point(center2), {
    units: "meters",
  });

  return distanceBetweenCenters <= radius1 + radius2;
};

export const checkMarkerDetectionIntersection = (
  marker: MapMarker,
  detection: DetectionData,
): boolean => {
  const markerCenter: [number, number] = marker.position;
  const markerRadius = marker.radius || 150;

  const detectionCenter: [number, number] = [
    detection.longitude,
    detection.latitude,
  ];
  const detectionRadius = 150;

  return checkCircleIntersection(
    markerCenter,
    markerRadius,
    detectionCenter,
    detectionRadius,
  );
};

export const findIntersectingDetections = (
  marker: MapMarker,
  detections: Record<string, DetectionData>,
): CircleIntersection[] => {
  const intersections: CircleIntersection[] = [];

  Object.entries(detections).forEach(([detectionId, detection]) => {
    if (checkMarkerDetectionIntersection(marker, detection)) {
      const markerCenter: [number, number] = marker.position;
      const detectionCenter: [number, number] = [
        detection.longitude,
        detection.latitude,
      ];

      const markerRadius = marker.radius || 150;
      const detectionRadius = 150;

      const distanceBetweenCenters = distance(
        point(markerCenter),
        point(detectionCenter),
        { units: "meters" },
      );

      const intersectionArea = calculateCircleIntersectionArea(
        markerRadius,
        detectionRadius,
        distanceBetweenCenters,
      );

      intersections.push({
        markerId: marker.id,
        detectionId,
        intersectionArea,
      });
    }
  });

  return intersections;
};

export const calculateCircleIntersectionArea = (
  radius1: number,
  radius2: number,
  distanceBetweenCenters: number,
): number => {
  if (distanceBetweenCenters >= radius1 + radius2) {
    return 0;
  }

  if (distanceBetweenCenters <= Math.abs(radius1 - radius2)) {
    const smallerRadius = Math.min(radius1, radius2);
    return Math.PI * smallerRadius * smallerRadius;
  }

  const r1 = radius1;
  const r2 = radius2;
  const d = distanceBetweenCenters;

  const part1 = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const part2 = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  const part3 =
    0.5 *
    Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));

  return part1 + part2 - part3;
};

export const getAllMarkerDetectionIntersections = (
  markers: MapMarker[],
  detections: Record<string, DetectionData>,
): CircleIntersection[] => {
  const allIntersections: CircleIntersection[] = [];

  markers.forEach((marker) => {
    const intersections = findIntersectingDetections(marker, detections);
    allIntersections.push(...intersections);
  });

  return allIntersections;
};

export interface DetectionCluster {
  detectionIds: string[];
  center: [number, number];
}

export const findDetectionClusters = (
  detections: Record<string, DetectionData>,
  ringRadius: number,
): DetectionCluster[] => {
  const detectionEntries = Object.entries(detections);
  if (detectionEntries.length < 2) {
    return [];
  }

  const parent: Record<string, string> = {};

  const find = (id: string): string => {
    if (parent[id] !== id) {
      parent[id] = find(parent[id]);
    }
    return parent[id];
  };

  const union = (a: string, b: string) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) {
      parent[rootA] = rootB;
    }
  };

  detectionEntries.forEach(([id]) => {
    parent[id] = id;
  });

  for (let i = 0; i < detectionEntries.length; i++) {
    const [idA, detA] = detectionEntries[i];
    const centerA: [number, number] = [detA.longitude, detA.latitude];

    for (let j = i + 1; j < detectionEntries.length; j++) {
      const [idB, detB] = detectionEntries[j];
      const centerB: [number, number] = [detB.longitude, detB.latitude];

      if (checkCircleIntersection(centerA, ringRadius, centerB, ringRadius)) {
        union(idA, idB);
      }
    }
  }

  const groups: Record<string, string[]> = {};
  detectionEntries.forEach(([id]) => {
    const root = find(id);
    if (!groups[root]) {
      groups[root] = [];
    }
    groups[root].push(id);
  });

  const clusters: DetectionCluster[] = [];

  Object.values(groups).forEach((ids) => {
    if (ids.length < 2) {
      return;
    }

    let sumLon = 0;
    let sumLat = 0;
    ids.forEach((id) => {
      const det = detections[id];
      sumLon += det.longitude;
      sumLat += det.latitude;
    });

    clusters.push({
      detectionIds: ids,
      center: [sumLon / ids.length, sumLat / ids.length],
    });
  });

  return clusters;
};
