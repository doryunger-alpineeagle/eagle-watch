export const getAdaptiveYawSmoothingFactor = (angleDiff: number): number => {
  const absDiff = Math.abs(angleDiff);

  if (absDiff > 45) return 0.4;
  if (absDiff > 15) return 0.25;
  if (absDiff > 5) return 0.2;
  return 0.15;
};

export const normalizeAngleDifference = (
  angle1: number,
  angle2: number,
): number => {
  let diff = angle1 - angle2;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return diff;
};

export const normalizeAngle = (angle: number): number => {
  return ((angle % 360) + 360) % 360;
};

export const calculateDistanceInMeters = (
  pos1: [number, number],
  pos2: [number, number],
): number => {
  const dLat = pos2[1] - pos1[1];
  const dLon = pos2[0] - pos1[0];
  const distanceInDegrees = Math.sqrt(dLat * dLat + dLon * dLon);
  return distanceInDegrees * 111320;
};
