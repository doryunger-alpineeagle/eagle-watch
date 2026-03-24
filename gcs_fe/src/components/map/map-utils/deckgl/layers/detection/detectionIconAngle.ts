export const UNKNOWN_GROUND_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG = 90;

export const UNKNOWN_UAV_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG = -100;

export function normalizeCourseDegrees(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

export function isGroundRadarAerialTrack(
  source: string,
  objectClass: string,
): boolean {
  return source === "ground-radar" && objectClass !== "unknown_ground";
}

function normalizeSignedAngleDeg(deg: number): number {
  let a = deg;
  while (a > 180) {
    a -= 360;
  }
  while (a < -180) {
    a += 360;
  }
  return a === 0 ? 0 : a;
}

export function shouldApplyDetectionIconHemisphereFlip(
  geographicCourseNorm: number,
): boolean {
  return geographicCourseNorm > 180 && geographicCourseNorm < 360;
}

export type DetectionIconSpriteKind =
  | "unknown_ground"
  | "unknown_uav_atlas"
  | "default_aerial";

export type DetectionIconAngleLabResult = {
  normalizedGeographicDeg: number;
  objectClass: string;
  source: string;
  spriteKind: DetectionIconSpriteKind;
  spriteForwardOffsetDeg: number;
  rawBeforeHemisphereFlipDeg: number;
  hemisphereFlipApplies: boolean;
  hemisphereBackArcNegationApplied: boolean;
  hemisphereGroundWestSpecialCase: boolean;
  deckAngleDeg: number;
  cssHorizontalMirror: boolean;
  previewSpriteRotateDeg: number;
};

function computeRawDeckAngle(
  objectClass: string,
  normalizedGeographicDeg: number,
  source: string,
): Pick<
  DetectionIconAngleLabResult,
  "spriteKind" | "spriteForwardOffsetDeg" | "rawBeforeHemisphereFlipDeg"
> {
  const y = normalizedGeographicDeg;
  if (objectClass === "unknown_ground") {
    return {
      spriteKind: "unknown_ground",
      spriteForwardOffsetDeg: UNKNOWN_GROUND_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG,
      rawBeforeHemisphereFlipDeg: normalizeSignedAngleDeg(
        y - UNKNOWN_GROUND_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG,
      ),
    };
  }
  const usesUnknownUavAtlasSprite =
    source === "sentinel" || isGroundRadarAerialTrack(source, objectClass);
  if (usesUnknownUavAtlasSprite) {
    const raw = normalizeSignedAngleDeg(
      y - UNKNOWN_UAV_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG,
    );
    return {
      spriteKind: "unknown_uav_atlas",
      spriteForwardOffsetDeg: UNKNOWN_UAV_MAP_ICON_SPRITE_FORWARD_OFFSET_DEG,
      rawBeforeHemisphereFlipDeg: raw,
    };
  }
  return {
    spriteKind: "default_aerial",
    spriteForwardOffsetDeg: 0,
    rawBeforeHemisphereFlipDeg: normalizeSignedAngleDeg(-y),
  };
}

export function getDetectionIconAngleLab(
  objectClass: string,
  geographicDeg: number,
  source: string,
): DetectionIconAngleLabResult {
  const y = normalizeCourseDegrees(geographicDeg);
  const rawParts = computeRawDeckAngle(objectClass, y, source);
  const hemisphereFlipApplies = shouldApplyDetectionIconHemisphereFlip(y);
  const raw = rawParts.rawBeforeHemisphereFlipDeg;
  const deckAngleDeg = raw;
  const cssHorizontalMirror =
    rawParts.spriteKind === "unknown_ground" &&
    hemisphereFlipApplies &&
    (raw < 0 || raw > 92);
  const previewSpriteRotateDeg = cssHorizontalMirror
    ? normalizeSignedAngleDeg(raw - 180)
    : raw;

  return {
    normalizedGeographicDeg: y,
    objectClass,
    source,
    spriteKind: rawParts.spriteKind,
    spriteForwardOffsetDeg: rawParts.spriteForwardOffsetDeg,
    rawBeforeHemisphereFlipDeg: raw,
    hemisphereFlipApplies,
    hemisphereBackArcNegationApplied: false,
    hemisphereGroundWestSpecialCase: false,
    deckAngleDeg,
    cssHorizontalMirror,
    previewSpriteRotateDeg,
  };
}

export function getDetectionIconDeckAngleDeg(
  objectClass: string,
  geographicDeg: number,
  source: string,
): number {
  return getDetectionIconAngleLab(objectClass, geographicDeg, source)
    .deckAngleDeg;
}

export type DetectionIconMapTransform = {
  angleDeg: number;
  flipHorizontal: boolean;
};

export function getDetectionIconMapTransform(
  objectClass: string,
  geographicDeg: number,
  source: string,
): DetectionIconMapTransform {
  const lab = getDetectionIconAngleLab(objectClass, geographicDeg, source);
  if (lab.cssHorizontalMirror) {
    return {
      angleDeg: lab.previewSpriteRotateDeg,
      flipHorizontal: true,
    };
  }
  return {
    angleDeg: lab.deckAngleDeg,
    flipHorizontal: false,
  };
}
