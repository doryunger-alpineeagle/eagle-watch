import { ScannerPosition } from "./types";

export type ScannerFocusFlip = "none" | "x" | "y" | "xy";

export const normalizeTo180 = (angleDeg: number): number => {
  let a = angleDeg;
  while (a < -180) a += 360;
  while (a > 180) a -= 360;
  return a;
};

export const applyFocusFlip = (
  position: Pick<ScannerPosition, "x" | "y">,
  flip: ScannerFocusFlip,
): { x: number; y: number } => {
  if (flip === "x") return { x: -position.x, y: position.y };
  if (flip === "y") return { x: position.x, y: -position.y };
  if (flip === "xy") return { x: -position.x, y: -position.y };
  return { x: position.x, y: position.y };
};

export const radarPositionToRadarMountAzimuthDeg = (
  position: Pick<ScannerPosition, "x" | "y">,
  radarYawOffsetDeg: number,
): number => {
  const angleDeg = (Math.atan2(position.x, -position.y) * 180) / Math.PI;
  return normalizeTo180(angleDeg - radarYawOffsetDeg);
};

export const projectRadarXYToScreenXY = (
  position: Pick<ScannerPosition, "x" | "y">,
): { x: number; y: number } => {
  const rotationAngleRad = (65 * Math.PI) / 180;
  const perspective = 1000;
  const rotatedY = position.y * Math.cos(rotationAngleRad);
  const rotatedZ = position.y * Math.sin(rotationAngleRad);
  const scale = perspective / (perspective - rotatedZ);
  return { x: position.x, y: rotatedY * scale };
};

export const radarPositionToProjectedRadarMountAzimuthDeg = (
  position: Pick<ScannerPosition, "x" | "y">,
  radarYawOffsetDeg: number,
): number => {
  const projected = projectRadarXYToScreenXY(position);
  const angleDeg = (Math.atan2(projected.x, -projected.y) * 180) / Math.PI;
  return normalizeTo180(angleDeg - radarYawOffsetDeg);
};

export const getFocusedAzimuthWindowDeg = (params: {
  currentMinAzimuthDeg: number;
  currentMaxAzimuthDeg: number;
  targetAzimuthDeg: number;
  focusFraction: number;
}): { minAzimuthDeg: number; maxAzimuthDeg: number } => {
  const azimuthRange =
    params.currentMaxAzimuthDeg - params.currentMinAzimuthDeg;
  const focusRange = azimuthRange * params.focusFraction;
  return {
    minAzimuthDeg: params.targetAzimuthDeg - focusRange / 2,
    maxAzimuthDeg: params.targetAzimuthDeg + focusRange / 2,
  };
};

export const normalizeTo360 = (angleDeg: number): number => {
  let a = angleDeg % 360;
  if (a < 0) a += 360;
  return a;
};

export const circularSpanDeg = (minDeg: number, maxDeg: number): number => {
  const min360 = normalizeTo360(minDeg);
  const max360 = normalizeTo360(maxDeg);
  return (max360 - min360 + 360) % 360;
};
