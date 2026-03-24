import * as turf from "@turf/turf";

type EdgeAnglesCache = {
  startAngle: number;
  endAngle: number;
  firstNormalizedAngle: number;
  lastNormalizedAngle: number;
  angleSpread: number;
  firstBeam: [number, number];
  lastBeam: [number, number];
  radarOrigin: [number, number];
  maxDistance: number;
};

type FovFeatureCache = {
  type: string;
  features: Array<{
    type: string;
    properties: { section: number; opacity: number };
    geometry: {
      type: string;
      coordinates: [number, number][][];
    };
  }>;
  edgeAngles?: {
    startAngle: number;
    endAngle: number;
    firstBeam: [number, number];
    lastBeam: [number, number];
  };
};

const edgeAnglesCache = new Map<string, EdgeAnglesCache>();
const fovFeatureCache = new Map<string, FovFeatureCache>();

const computeBeamHash = (
  beams: Array<{ geometry: { coordinates: [number, number][] } }>,
): string => {
  if (!beams || beams.length === 0) return "";
  const first =
    beams[0]?.geometry?.coordinates?.[beams[0].geometry.coordinates.length - 1];
  const last =
    beams[beams.length - 1]?.geometry?.coordinates?.[
      beams[beams.length - 1].geometry.coordinates.length - 1
    ];
  return `${beams.length}_${first?.[0]}_${first?.[1]}_${last?.[0]}_${last?.[1]}`;
};

const computeFovHash = (
  center: [number, number],
  beamHash: string,
  useBeamData: boolean,
  isDebugMode: boolean,
): string => {
  return `${center[0]}_${center[1]}_${beamHash}_${useBeamData}_${isDebugMode}`;
};

export const createRadarFovSemicircle = (
  center: [number, number],
  yawDegrees: number,
  beamsEndpoints?: Array<{
    geometry: {
      coordinates: [number, number][];
    };
    properties?: {
      azimuth?: number;
      elevation?: number;
      planned_range_km?: number;
    };
  }>,
  useRadarBeams: boolean = false,
  isDebugMode: boolean = false,
  fovConfig?: {
    min_azimuth_deg?: number;
    max_azimuth_deg?: number;
    min_elevation_deg?: number;
    max_elevation_deg?: number;
    max_range_km?: number;
  },
) => {
  const hasBeamData = beamsEndpoints && beamsEndpoints.length > 0;
  const useBeamData = !!(useRadarBeams && hasBeamData);

  if (useRadarBeams && !hasBeamData) {
    return null;
  }

  const beamHash = useBeamData ? computeBeamHash(beamsEndpoints) : "";
  const fovHash = computeFovHash(center, beamHash, useBeamData, !!isDebugMode);
  const cachedFov = fovFeatureCache.get(fovHash);

  if (cachedFov) {
    return cachedFov;
  }

  let radarOrigin = center;
  let startAngle: number;
  let endAngle: number;
  let maxDistance: number;
  let cachedEdgeAngles: EdgeAnglesCache | undefined;

  if (useBeamData) {
    cachedEdgeAngles = edgeAnglesCache.get(beamHash);

    if (!cachedEdgeAngles) {
      const firstBeamStart = beamsEndpoints[0]?.geometry?.coordinates?.[0];
      if (firstBeamStart) {
        radarOrigin = firstBeamStart as [number, number];
      }

      let maxDist = 0;
      const beamBearings: Array<{
        bearing: number;
        normalizedBearing: number;
        endpoint: [number, number];
        beam: (typeof beamsEndpoints)[0];
      }> = [];

      beamsEndpoints.forEach((beam) => {
        if (
          !beam.geometry.coordinates ||
          beam.geometry.coordinates.length === 0
        ) {
          return;
        }

        const beamEnd =
          beam.geometry.coordinates[beam.geometry.coordinates.length - 1];
        if (!beamEnd) return;

        const distance = turf.distance(radarOrigin, beamEnd, {
          units: "kilometers",
        });
        maxDist = Math.max(maxDist, distance);

        const bearing = turf.bearing(
          turf.point(radarOrigin),
          turf.point(beamEnd),
        );
        const normalizedBearing = ((bearing % 360) + 360) % 360;
        beamBearings.push({
          bearing,
          normalizedBearing,
          endpoint: beamEnd as [number, number],
          beam,
        });
      });

      maxDistance = maxDist * 1000;

      if (beamBearings.length === 0) {
        return null;
      }

      const sortedBearings = beamBearings.sort(
        (a, b) => a.normalizedBearing - b.normalizedBearing,
      );

      let maxGap = 0;
      let gapStartIndex = 0;

      for (let i = 0; i < sortedBearings.length; i++) {
        const current = sortedBearings[i].normalizedBearing;
        const next =
          sortedBearings[(i + 1) % sortedBearings.length].normalizedBearing;

        let gap = next - current;
        if (gap < 0) gap += 360;

        if (gap > maxGap) {
          maxGap = gap;
          gapStartIndex = (i + 1) % sortedBearings.length;
        }
      }

      const firstBeamData = sortedBearings[gapStartIndex];
      const lastBeamData =
        sortedBearings[
          (gapStartIndex - 1 + sortedBearings.length) % sortedBearings.length
        ];

      const firstBeamEndpoint = firstBeamData.endpoint;
      const lastBeamEndpoint = lastBeamData.endpoint;

      const firstAngle = firstBeamData.bearing;
      const lastAngle = lastBeamData.bearing;
      const firstNormalizedAngle = firstBeamData.normalizedBearing;
      const lastNormalizedAngle = lastBeamData.normalizedBearing;

      let angleSpread = lastNormalizedAngle - firstNormalizedAngle;
      if (angleSpread < 0) {
        angleSpread = 360 + angleSpread;
      }
      if (Math.abs(angleSpread) < 0.1) {
        angleSpread = 1;
      }

      cachedEdgeAngles = {
        startAngle: firstAngle,
        endAngle: lastAngle,
        firstNormalizedAngle,
        lastNormalizedAngle,
        angleSpread,
        firstBeam: firstBeamEndpoint,
        lastBeam: lastBeamEndpoint,
        radarOrigin,
        maxDistance,
      };

      edgeAnglesCache.set(beamHash, cachedEdgeAngles);

      if (edgeAnglesCache.size > 10) {
        const firstKey = edgeAnglesCache.keys().next().value;
        if (firstKey !== undefined) {
          edgeAnglesCache.delete(firstKey);
        }
      }
    } else {
      radarOrigin = cachedEdgeAngles.radarOrigin;
      maxDistance = cachedEdgeAngles.maxDistance;
    }
  } else {
    const radarYawOffset = process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET
      ? parseInt(process.env.REACT_APP_DEFAULT_RADAR_YAW_OFFSET)
      : 0;

    let maxRangeKm: number | undefined;
    if (fovConfig?.max_range_km !== undefined) {
      maxRangeKm = fovConfig.max_range_km;
    } else if (beamsEndpoints && beamsEndpoints.length > 0) {
      const ranges = beamsEndpoints
        .map((f) => f.properties?.planned_range_km)
        .filter((r): r is number => r !== undefined && r !== null);
      if (ranges.length > 0) {
        maxRangeKm = Math.max(...ranges);
      }
    }

    maxDistance = maxRangeKm
      ? maxRangeKm * 1000
      : process.env.REACT_APP_MAX_RADAR_DISTANCE
        ? parseInt(process.env.REACT_APP_MAX_RADAR_DISTANCE)
        : 2000;

    const normalizedYaw = ((yawDegrees % 360) + 360) % 360;

    if (
      fovConfig?.min_azimuth_deg !== undefined &&
      fovConfig?.max_azimuth_deg !== undefined
    ) {
      const radarForwardDirection = normalizedYaw + radarYawOffset;
      startAngle = radarForwardDirection + fovConfig.min_azimuth_deg;
      endAngle = radarForwardDirection + fovConfig.max_azimuth_deg;
    } else {
      const totalAngle = process.env.REACT_APP_RADAR_FOV_ANGLE
        ? parseInt(process.env.REACT_APP_RADAR_FOV_ANGLE)
        : 25;
      const halfAngle = totalAngle / 2;
      const adjustedYaw = normalizedYaw + radarYawOffset;
      startAngle = adjustedYaw - halfAngle;
      endAngle = adjustedYaw + halfAngle;
    }
  }

  const numPoints = 64;

  const baseOpacity = isDebugMode ? 0.3 : 0.08;
  const maxDistanceM = Math.min(maxDistance, 2000);
  const sections = [];

  const SECTION_500M = 500;
  const SECTION_1000M = 1000;

  const OPACITY_BRIGHTEST = baseOpacity + 0.17;
  const OPACITY_MEDIUM = baseOpacity + 0.12;
  const OPACITY_FAINTEST = baseOpacity + 0.08;

  sections.push({ distance: maxDistanceM, opacity: OPACITY_FAINTEST });

  if (maxDistanceM > SECTION_1000M + 50) {
    sections.push(
      { distance: SECTION_1000M, opacity: OPACITY_MEDIUM },
      { distance: SECTION_500M, opacity: OPACITY_BRIGHTEST },
    );
  } else if (maxDistanceM > SECTION_500M) {
    sections.push({ distance: SECTION_500M, opacity: OPACITY_BRIGHTEST });
  } else {
    sections.push({ distance: SECTION_500M, opacity: OPACITY_BRIGHTEST });
  }

  let edgeAngles:
    | {
        startAngle: number;
        endAngle: number;
        firstNormalizedAngle: number;
        lastNormalizedAngle: number;
        angleSpread: number;
        firstBeam: [number, number];
        lastBeam: [number, number];
      }
    | undefined;

  if (useBeamData && cachedEdgeAngles) {
    edgeAngles = cachedEdgeAngles;
  }

  const features: Array<{
    type: string;
    properties: { section: number; opacity: number };
    geometry: {
      type: string;
      coordinates: [number, number][][];
    };
  }> = [];

  sections.forEach((section, index) => {
    const points: [number, number][] = [];
    points.push(radarOrigin);

    if (edgeAngles) {
      const sectionDistance = section.distance / 1000;

      for (let i = 0; i <= numPoints; i++) {
        const t = i / numPoints;
        const angle =
          edgeAngles.firstNormalizedAngle + edgeAngles.angleSpread * t;

        const destination = turf.destination(
          turf.point(radarOrigin),
          sectionDistance,
          angle,
          { units: "kilometers" },
        );

        points.push(destination.geometry.coordinates as [number, number]);
      }
    } else {
      for (let i = 0; i <= numPoints; i++) {
        const angle = startAngle + ((endAngle - startAngle) * i) / numPoints;
        const bearing = angle;
        const destination = turf.destination(
          turf.point(radarOrigin),
          section.distance / 1000,
          bearing,
          { units: "kilometers" },
        );
        points.push(destination.geometry.coordinates as [number, number]);
      }
    }

    points.push(radarOrigin);

    features.push({
      type: "Feature",
      properties: { section: index, opacity: section.opacity },
      geometry: {
        type: "Polygon",
        coordinates: [points],
      },
    });
  });

  const result = {
    type: "FeatureCollection",
    features,
    edgeAngles: edgeAngles
      ? {
          startAngle: edgeAngles.startAngle,
          endAngle: edgeAngles.endAngle,
          firstBeam: edgeAngles.firstBeam,
          lastBeam: edgeAngles.lastBeam,
        }
      : undefined,
  };

  fovFeatureCache.set(fovHash, result);

  if (fovFeatureCache.size > 10) {
    const firstKey = fovFeatureCache.keys().next().value;
    if (firstKey !== undefined) {
      fovFeatureCache.delete(firstKey);
    }
  }

  return result;
};
