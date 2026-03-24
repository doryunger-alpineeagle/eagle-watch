import * as turf from "@turf/turf";

export interface ProcessedFOVData {
  startAngle: number;
  endAngle: number;
  firstNormalizedAngle: number;
  lastNormalizedAngle: number;
  angleSpread: number;
  maxDistance: number;
  minAltitude: number;
  maxAltitude: number;
  radarOrigin: [number, number];
}

export interface BeamEndpoint {
  geometry: {
    coordinates: [number, number][];
  };
  properties?: {
    azimuth?: number;
    elevation?: number;
    planned_range_km?: number;
    start_alt?: number;
    end_alt?: number;
  };
}

export const processBeamsForFOV = (
  beamsEndpoints: BeamEndpoint[],
  center: [number, number],
): ProcessedFOVData | null => {
  if (!beamsEndpoints || beamsEndpoints.length === 0) {
    return null;
  }

  const firstBeamStart = beamsEndpoints[0]?.geometry?.coordinates?.[0];
  const radarOrigin = firstBeamStart || center;

  let maxDist = 0;
  let minAltitude = Infinity;
  let maxAltitude = -Infinity;
  let minElevation = Infinity;
  let maxElevation = -Infinity;

  const beamBearings: Array<{
    bearing: number;
    normalizedBearing: number;
    endpoint: [number, number];
    beam: BeamEndpoint;
  }> = [];

  beamsEndpoints.forEach((beam) => {
    if (!beam.geometry.coordinates || beam.geometry.coordinates.length === 0) {
      return;
    }

    const beamEnd =
      beam.geometry.coordinates[beam.geometry.coordinates.length - 1];
    if (!beamEnd) return;

    const distance = turf.distance(radarOrigin, beamEnd, {
      units: "kilometers",
    });
    maxDist = Math.max(maxDist, distance);

    if (beam.properties?.start_alt !== undefined) {
      minAltitude = Math.min(minAltitude, beam.properties.start_alt);
      maxAltitude = Math.max(maxAltitude, beam.properties.start_alt);
    }
    if (beam.properties?.end_alt !== undefined) {
      minAltitude = Math.min(minAltitude, beam.properties.end_alt);
      maxAltitude = Math.max(maxAltitude, beam.properties.end_alt);
    }

    if (beam.properties?.elevation !== undefined) {
      const elevation = beam.properties.elevation;
      minElevation = Math.min(minElevation, elevation);
      maxElevation = Math.max(maxElevation, elevation);
    }

    const bearing = turf.bearing(turf.point(radarOrigin), turf.point(beamEnd));
    const normalizedBearing = ((bearing % 360) + 360) % 360;
    beamBearings.push({
      bearing,
      normalizedBearing,
      endpoint: beamEnd as [number, number],
      beam,
    });
  });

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

  let finalMinAltitude = minAltitude === Infinity ? 0 : minAltitude;
  let finalMaxAltitude = maxAltitude === -Infinity ? 0 : maxAltitude;

  if (
    finalMinAltitude === 0 &&
    finalMaxAltitude === 0 &&
    minElevation !== Infinity &&
    maxElevation !== -Infinity
  ) {
    const rangeM = maxDist * 1000;
    const minElevationRad = (minElevation * Math.PI) / 180;
    const maxElevationRad = (maxElevation * Math.PI) / 180;

    const altitudeFromMinElevation = rangeM * Math.sin(minElevationRad);
    const altitudeFromMaxElevation = rangeM * Math.sin(maxElevationRad);

    finalMinAltitude = Math.min(
      altitudeFromMinElevation,
      altitudeFromMaxElevation,
    );
    finalMaxAltitude = Math.max(
      altitudeFromMinElevation,
      altitudeFromMaxElevation,
    );
  }

  return {
    startAngle: firstAngle,
    endAngle: lastAngle,
    firstNormalizedAngle,
    lastNormalizedAngle,
    angleSpread,
    maxDistance: maxDist * 1000,
    minAltitude: finalMinAltitude,
    maxAltitude: finalMaxAltitude,
    radarOrigin: radarOrigin as [number, number],
  };
};
