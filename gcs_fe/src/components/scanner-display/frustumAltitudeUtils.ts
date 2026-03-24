export interface AltitudeWindow {
  minAltitude: number;
  maxAltitude: number;
}

const ELEVATION_CONSERVATIVE_FACTOR = process.env
  .REACT_APP_FRUSTUM_ELEVATION_CONSERVATIVE_FACTOR
  ? parseFloat(process.env.REACT_APP_FRUSTUM_ELEVATION_CONSERVATIVE_FACTOR)
  : 0.75;

export const calculateAltitudeWindow = (
  sensorAltitude: number,
  distanceM: number,
  elevationAngleDeg: number,
): AltitudeWindow => {
  const effectiveElevationAngleDeg =
    elevationAngleDeg * ELEVATION_CONSERVATIVE_FACTOR;

  const elevationAngleRad = (effectiveElevationAngleDeg * Math.PI) / 180;
  const tanElevation = Math.tan(elevationAngleRad);

  const hTop = sensorAltitude + distanceM * tanElevation;

  const hBottom = Math.max(0, sensorAltitude - distanceM * tanElevation);

  return {
    minAltitude: hBottom,
    maxAltitude: hTop,
  };
};

export const isAltitudeWithinFrustum = (
  targetAltitude: number,
  sensorAltitude: number,
  distanceM: number,
  elevationAngleDeg: number,
): boolean => {
  const window = calculateAltitudeWindow(
    sensorAltitude,
    distanceM,
    elevationAngleDeg,
  );

  return (
    targetAltitude >= window.minAltitude && targetAltitude <= window.maxAltitude
  );
};

export const getElevationConservativeFactor = (): number => {
  return ELEVATION_CONSERVATIVE_FACTOR;
};
