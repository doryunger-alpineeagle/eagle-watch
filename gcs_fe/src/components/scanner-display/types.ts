export interface ScannerPosition {
  x: number;
  y: number;
  distance: number;
  altitude: number;
  isValid: boolean;
  convertedYaw?: number;
}

export interface ScannerCalculationSteps {
  rawYaw: number;
  deltaLat: number;
  deltaLon: number;
  enuX: number;
  enuY: number;
  enuZ: number;
  frontHeading: number;
  wrappedHeading: number;
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  radarX: number;
  radarY: number;
  finalRadarY: number;
  quadrant: string;
  distance3D: number;
}

export interface SentinelData {
  latitude: number;
  longitude: number;
  altitude: number;
  hgl?: number;
  yaw: number;
  pitch?: number;
  roll?: number;
  speed?: number;
  homeAltitude?: number;
  agentType?: string;
}

export interface ScannerConfig {
  maxRange: number;
  radarRadius: number;
  perspectiveAngle: number;
}
