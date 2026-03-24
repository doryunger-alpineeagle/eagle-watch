import {
  HealthAssessmentEngine,
  HealthAssessmentConfig,
  HealthAssessmentResult,
} from "./healthAssessmentEngine";
import { healthMatrix } from "../config/healthMatrix";

let healthAssessmentEngine: HealthAssessmentEngine | null = null;

export function loadHealthAssessmentConfig(
  config: HealthAssessmentConfig,
): HealthAssessmentEngine {
  healthAssessmentEngine = HealthAssessmentEngine.fromJSON(config);
  return healthAssessmentEngine;
}

export function getHealthAssessmentEngine(): HealthAssessmentEngine | null {
  return healthAssessmentEngine;
}

export async function loadHealthMatrixFromFile(
  configPath: string = "/config/health_matrix.json",
): Promise<HealthAssessmentEngine> {
  try {
    const response = await fetch(configPath);
    if (!response.ok) {
      throw new Error(`Failed to load health matrix: ${response.statusText}`);
    }
    const config: HealthAssessmentConfig = await response.json();
    return loadHealthAssessmentConfig(config);
  } catch (error) {
    console.error("Error loading health matrix configuration:", error);
    throw error;
  }
}

export function initializeHealthAssessment(
  config?: HealthAssessmentConfig,
): HealthAssessmentEngine {
  if (config) {
    return loadHealthAssessmentConfig(config);
  }

  return loadHealthAssessmentConfig(healthMatrix);
}

export function assessHealthForAgent(
  agentData: Record<string, unknown>,
  agentId: string,
  category?: string,
): HealthAssessmentResult[] {
  const engine = getHealthAssessmentEngine();
  if (!engine) {
    return [];
  }

  const dataWithAgentId = {
    ...agentData,
    agentId,
  };

  const results = engine.detectErrors(dataWithAgentId, category);

  return results.map((result: HealthAssessmentResult) => ({
    ...result,
    message: result.message.replace(/{agentId}/g, agentId),
  }));
}
