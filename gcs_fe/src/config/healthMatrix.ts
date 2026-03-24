import type { HealthAssessmentConfig } from "../utils/healthAssessmentEngine";
import healthMatrixJson from "../../config/health_matrix.json";

export const healthMatrix: HealthAssessmentConfig =
  healthMatrixJson as unknown as HealthAssessmentConfig;
