/**
 * Animation Testing Utilities
 *
 * This file contains debugging methods for testing animation performance and accuracy.
 * These methods are not actively used in production but kept for debugging purposes.
 */

import { store } from "../../../../store";
import {
  addLatencyMeasurement,
  getLatencyStats,
  type LatencyMeasurement,
} from "../../../../store/appDataSlice";

interface LatencySession {
  sessionId: string;
  startTime: number;
  startTimeISO: string;
  measurements: LatencyLogEntry[];
}

interface LatencyLogEntry {
  agentId: string;
  deviation: string;
  refPos: string;
  animPos: string;
  timestamp: number;
  logTime: string;
  stats: {
    average: number;
    min: number;
    max: number;
    count: number;
    period: string;
  } | null;
}

interface TestPosition {
  lat: number;
  lon: number;
  timestamp: number;
}

interface DeviationTestResult {
  agentId: string;
  deviation: number;
  distance: number;
  timestamp: number;
}

const testPositions: Record<string, TestPosition[]> = {};

const lastRefPositions: Record<
  string,
  { lat: number; lon: number; timestamp: number }
> = {};

const lastLogTimes: Record<string, number> = {};

function calculateDistance(
  pos1: [number, number],
  pos2: [number, number],
): number {
  const dLat = pos2[1] - pos1[1];
  const dLon = pos2[0] - pos1[0];
  const distanceInDegrees = Math.sqrt(dLat * dLat + dLon * dLon);
  return distanceInDegrees * 111320; // Convert to meters
}

export function recordTestPosition(
  agentId: string,
  lat: number,
  lon: number,
): void {
  if (!testPositions[agentId]) {
    testPositions[agentId] = [];
  }

  testPositions[agentId].push({
    lat,
    lon,
    timestamp: Date.now(),
  });

  if (testPositions[agentId].length > 100) {
    testPositions[agentId] = testPositions[agentId].slice(-100);
  }
}

export function calculateDeviation(
  agentId: string,
  lat: number,
  lon: number,
): DeviationTestResult | null {
  const positions = testPositions[agentId];

  if (!positions || positions.length === 0) {
    const now = Date.now();
    const result: DeviationTestResult = {
      agentId,
      deviation: 0,
      distance: 0,
      timestamp: now,
    };

    const measurement: LatencyMeasurement = {
      agentId,
      deviation: 0,
      timestamp: now,
      refPos: { lat, lon },
      animPos: { lat, lon },
    };

    store.dispatch(
      addLatencyMeasurement({
        agentId,
        measurement,
      }),
    );

    return result;
  }

  const lastPos = positions[positions.length - 1];
  const currentPos: [number, number] = [lon, lat];
  const lastPosArray: [number, number] = [lastPos.lon, lastPos.lat];
  const deviation = calculateDistance(currentPos, lastPosArray);
  const now = Date.now();

  const result: DeviationTestResult = {
    agentId,
    deviation,
    distance: deviation,
    timestamp: now,
  };

  const measurement: LatencyMeasurement = {
    agentId,
    deviation: deviation,
    timestamp: now,
    refPos: { lat: lastPos.lat, lon: lastPos.lon },
    animPos: { lat, lon },
  };

  store.dispatch(
    addLatencyMeasurement({
      agentId,
      measurement,
    }),
  );

  return result;
}

export function getDeviationStats(agentId: string): {
  average: number;
  max: number;
  min: number;
  count: number;
} | null {
  const state = store.getState();
  const measurements = state.appData.latencyMeasurements[agentId];

  return getLatencyStats(measurements);
}

export function clearLatencyData(olderThanDays: number = 7): void {
  const cutoffTime = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;

  Object.keys(localStorage).forEach((key) => {
    if (key.startsWith("latency_session_")) {
      const timestamp = parseInt(key.replace("latency_session_", ""));
      if (timestamp < cutoffTime) {
        localStorage.removeItem(key);
      }
    }
  });
}

export function getLatencyData(): Array<LatencySession> {
  const sessions: Array<LatencySession> = [];

  Object.keys(localStorage).forEach((key) => {
    if (key.startsWith("latency_session_")) {
      try {
        const item = localStorage.getItem(key);
        if (item) {
          sessions.push(JSON.parse(item) as LatencySession);
        }
      } catch (e) {
        console.error(`Error parsing latency session data for key ${key}:`, e);
      }
    }
  });

  return sessions.sort((a, b) => a.startTime - b.startTime);
}

export function createLatencySession(): string {
  const sessionId = Date.now().toString();
  const session: LatencySession = {
    sessionId,
    startTime: Date.now(),
    startTimeISO: new Date().toISOString(),
    measurements: [],
  };

  localStorage.setItem(`latency_session_${sessionId}`, JSON.stringify(session));
  return sessionId;
}

function getMostRecentSession(): LatencySession | null {
  const sessionKeys = Object.keys(localStorage)
    .filter((key) => key.startsWith("latency_session_"))
    .sort((a, b) => {
      const timestampA = parseInt(a.replace("latency_session_", ""));
      const timestampB = parseInt(b.replace("latency_session_", ""));
      return timestampB - timestampA;
    });

  if (sessionKeys.length === 0) return null;

  const mostRecentKey = sessionKeys[0];
  const sessionData = localStorage.getItem(mostRecentKey);

  if (sessionData) {
    try {
      return JSON.parse(sessionData) as LatencySession;
    } catch (e) {
      console.error(`Error parsing session data for key ${mostRecentKey}:`, e);
    }
  }

  return null;
}

function addMeasurementToSession(measurement: LatencyLogEntry): void {
  let session = getMostRecentSession();

  if (!session) {
    createLatencySession();
    session = getMostRecentSession();
    if (!session) return;
  }

  session.measurements.push(measurement);

  localStorage.setItem(
    `latency_session_${session.sessionId}`,
    JSON.stringify(session),
  );
}

export function measureLatency(
  agentId: string,
  refPosition: { lat: number; lon: number; timestamp?: number },
  animatedPos: [number, number],
  isTestMode: boolean = false,
): DeviationTestResult | null {
  if (!isTestMode) return null;

  const refKey = `${agentId}_ref`;

  recordTestPosition(refKey, refPosition.lat, refPosition.lon);

  const deviation = calculateDeviation(refKey, animatedPos[1], animatedPos[0]);

  return deviation;
}

export function isNewReferencePosition(
  agentId: string,
  refPosition: { lat: number; lon: number; timestamp?: number },
): boolean {
  if (refPosition.lat === undefined || refPosition.lon === undefined) {
    return false;
  }

  const lastRef = lastRefPositions[agentId];

  if (!lastRef) {
    return true;
  }

  if (lastRef.lat !== refPosition.lat || lastRef.lon !== refPosition.lon) {
    return true;
  }

  if (refPosition.timestamp && refPosition.timestamp > lastRef.timestamp) {
    return true;
  }

  return false;
}

export function measureLatencyIfNew(
  agentId: string,
  refPosition: { lat: number; lon: number; timestamp?: number },
  animatedPos: [number, number],
  isTestMode: boolean = false,
): void {
  if (!isTestMode) return;

  const currentTime = Date.now();

  if (isNewReferencePosition(agentId, refPosition)) {
    lastRefPositions[agentId] = {
      lat: refPosition.lat,
      lon: refPosition.lon,
      timestamp: currentTime,
    };

    const deviation = measureLatency(
      agentId,
      refPosition,
      animatedPos,
      isTestMode,
    );

    const lastLogTime = lastLogTimes[agentId] || 0;
    const timeSinceLastLog = currentTime - lastLogTime;

    if (timeSinceLastLog >= 5000) {
      if (deviation) {
        const state = store.getState();
        const measurements = state.appData.latencyMeasurements[agentId];
        const stats = getLatencyStats(measurements);

        const logData: LatencyLogEntry = {
          agentId,
          deviation: `${deviation.deviation.toFixed(2)}m`,
          refPos: `${refPosition.lat.toFixed(6)}, ${refPosition.lon.toFixed(6)}`,
          animPos: `${animatedPos[1].toFixed(6)}, ${animatedPos[0].toFixed(6)}`,
          timestamp: currentTime,
          logTime: new Date(currentTime).toISOString(),
          stats: stats
            ? {
                average: stats.average,
                min: stats.min,
                max: stats.max,
                count: stats.count,
                period: `${Math.round(timeSinceLastLog / 1000)}s`,
              }
            : null,
        };

        addMeasurementToSession(logData);

        lastLogTimes[agentId] = currentTime;
      }
    }
  }
}

export function clearTestData(): void {
  Object.keys(testPositions).forEach((key) => delete testPositions[key]);
  Object.keys(lastRefPositions).forEach((key) => delete lastRefPositions[key]);
  Object.keys(lastLogTimes).forEach((key) => delete lastLogTimes[key]);

  Object.keys(localStorage).forEach((key) => {
    if (key.startsWith("latency_session_")) {
      localStorage.removeItem(key);
    }
  });
}
