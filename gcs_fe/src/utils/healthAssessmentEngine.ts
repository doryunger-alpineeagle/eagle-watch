import { AlertSeverity, AlertType } from "../types";

export interface ValueRange {
  min?: number | null;
  max?: number | null;
  value?: boolean | string | number;
  length?: number;
  exists?: boolean;
  severity: AlertSeverity;
  alertType: AlertType;
  errorKey: string;
  messageTemplate: string;
  threshold?: number;
  section?: string;
  when?: {
    field: string;
    length?: {
      gt?: number;
      lt?: number;
      eq?: number;
    };
    value?: unknown;
  };
  and?: Array<{
    field: string;
    operator: "eq" | "neq" | "lt" | "lte" | "gt" | "gte";
    value: unknown;
  }>;
  actions?: HealthAction[];
}

export interface ComponentConfig {
  field: string;
  fallbackField?: string;
  fallbackMultiplier?: number;
  type: "number" | "boolean" | "string" | "exists" | "array";
  valueRanges: ValueRange[];
}

export interface CategoryConfig {
  description: string;
  dataPath: string;
  components: Record<string, ComponentConfig>;
}

export interface HealthAssessmentConfig {
  version: string;
  categories: Record<string, CategoryConfig>;
}

export interface HealthAssessmentResult {
  category: string;
  component: string;
  errorKey: string;
  severity: AlertSeverity;
  alertType: AlertType;
  message: string;
  threshold: number;
  matched: boolean;
  value?: unknown;
  section?: string;
}

export class HealthAssessmentEngine {
  private config: HealthAssessmentConfig;

  constructor(config: HealthAssessmentConfig) {
    this.config = config;
  }

  static fromJSON(configJson: HealthAssessmentConfig): HealthAssessmentEngine {
    return new HealthAssessmentEngine(configJson);
  }

  detectErrors(
    data: Record<string, unknown>,
    category?: string,
  ): HealthAssessmentResult[] {
    const results: HealthAssessmentResult[] = [];

    const categoriesToCheck = category
      ? [category]
      : Object.keys(this.config.categories);

    for (const cat of categoriesToCheck) {
      const categoryConfig = this.config.categories[cat];
      if (!categoryConfig) continue;

      const categoryData = categoryConfig.dataPath
        ? (this.getNestedFieldValue(data, categoryConfig.dataPath) as Record<
            string,
            unknown
          >)
        : data;

      if (!categoryData || typeof categoryData !== "object") {
        continue;
      }

      for (const [componentName, componentConfig] of Object.entries(
        categoryConfig.components,
      )) {
        const componentResults = this.evaluateComponent(
          cat,
          componentName,
          componentConfig,
          categoryData,
          data,
        );
        results.push(...componentResults);
      }
    }

    return results;
  }

  private evaluateComponent(
    category: string,
    componentName: string,
    componentConfig: ComponentConfig,
    categoryData: Record<string, unknown>,
    fullData: Record<string, unknown>,
  ): HealthAssessmentResult[] {
    const results: HealthAssessmentResult[] = [];

    let fieldValue: unknown = this.getNestedFieldValue(
      categoryData,
      componentConfig.field,
    );

    if (fieldValue === undefined && componentConfig.fallbackField) {
      const fallbackValue = this.getNestedFieldValue(
        fullData,
        componentConfig.fallbackField,
      );
      if (fallbackValue !== undefined) {
        fieldValue = fallbackValue;
        if (
          componentConfig.fallbackMultiplier &&
          typeof fieldValue === "number"
        ) {
          fieldValue = fieldValue * componentConfig.fallbackMultiplier;
        }
      }
    }

    if (componentConfig.type === "exists") {
      const exists = fieldValue !== undefined && fieldValue !== null;
      for (const range of componentConfig.valueRanges) {
        if (range.exists !== undefined && range.exists === exists) {
          if (this.checkAdditionalConditions(range, fullData)) {
            results.push(
              this.createResult(
                category,
                componentName,
                range,
                fieldValue,
                fullData,
              ),
            );
          }
        }
      }
      return results;
    }

    for (const range of componentConfig.valueRanges) {
      const matches = this.evaluateValueRange(range, fieldValue, fullData);

      if (matches) {
        results.push(
          this.createResult(
            category,
            componentName,
            range,
            fieldValue,
            fullData,
          ),
        );
      }
    }

    return results;
  }

  private evaluateValueRange(
    range: ValueRange,
    value: unknown,
    fullData: Record<string, unknown>,
  ): boolean {
    if (range.value !== undefined) {
      if (Array.isArray(range.value) && Array.isArray(value)) {
        const matches =
          range.value.length === value.length &&
          range.value.every((v, i) => v === value[i]);
        if (matches) {
          if (range.when) {
            return (
              this.checkWhenCondition(range.when, fullData) &&
              this.checkAdditionalConditions(range, fullData)
            );
          }
          return this.checkAdditionalConditions(range, fullData);
        }
        return false;
      }
      if (range.value === value) {
        if (range.when) {
          return (
            this.checkWhenCondition(range.when, fullData) &&
            this.checkAdditionalConditions(range, fullData)
          );
        }
        return this.checkAdditionalConditions(range, fullData);
      }
      return false;
    }

    if (range.length !== undefined) {
      if (Array.isArray(value) && value.length === range.length) {
        if (range.when) {
          return (
            this.checkWhenCondition(range.when, fullData) &&
            this.checkAdditionalConditions(range, fullData)
          );
        }
        return this.checkAdditionalConditions(range, fullData);
      }
      return false;
    }

    if (range.exists !== undefined) {
      const exists = value !== undefined && value !== null;
      if (range.exists === exists) {
        return this.checkAdditionalConditions(range, fullData);
      }
      return false;
    }

    if (typeof value === "number") {
      const min = range.min === null ? -Infinity : (range.min ?? -Infinity);
      const max = range.max === null ? Infinity : (range.max ?? Infinity);

      if (value >= min && value < max) {
        return this.checkAdditionalConditions(range, fullData);
      }
    }

    return false;
  }

  private checkWhenCondition(
    when: ValueRange["when"],
    fullData: Record<string, unknown>,
  ): boolean {
    if (!when) return true;

    const whenValue = this.getNestedFieldValue(fullData, when.field);

    if (when.length) {
      if (!Array.isArray(whenValue)) return false;

      if (when.length.gt !== undefined && whenValue.length <= when.length.gt) {
        return false;
      }
      if (when.length.lt !== undefined && whenValue.length >= when.length.lt) {
        return false;
      }
      if (when.length.eq !== undefined && whenValue.length !== when.length.eq) {
        return false;
      }
    }

    if (when.value !== undefined && whenValue !== when.value) {
      return false;
    }

    return true;
  }

  private checkAdditionalConditions(
    range: ValueRange,
    fullData: Record<string, unknown>,
  ): boolean {
    if (!range.and || range.and.length === 0) {
      return true;
    }

    for (const condition of range.and) {
      const fieldValue = this.getNestedFieldValue(fullData, condition.field);

      let matches = false;
      switch (condition.operator) {
        case "eq":
          matches = fieldValue === condition.value;
          break;
        case "neq":
          matches = fieldValue !== condition.value;
          break;
        case "lt":
          matches =
            typeof fieldValue === "number" &&
            typeof condition.value === "number" &&
            fieldValue < condition.value;
          break;
        case "lte":
          matches =
            typeof fieldValue === "number" &&
            typeof condition.value === "number" &&
            fieldValue <= condition.value;
          break;
        case "gt":
          matches =
            typeof fieldValue === "number" &&
            typeof condition.value === "number" &&
            fieldValue > condition.value;
          break;
        case "gte":
          matches =
            typeof fieldValue === "number" &&
            typeof condition.value === "number" &&
            fieldValue >= condition.value;
          break;
      }

      if (!matches) {
        return false;
      }
    }

    return true;
  }

  private createResult(
    category: string,
    component: string,
    range: ValueRange,
    value: unknown,
    fullData: Record<string, unknown>,
  ): HealthAssessmentResult {
    const message = this.formatMessage(range.messageTemplate, fullData, value);

    return {
      category,
      component,
      errorKey: range.errorKey,
      severity: range.severity,
      alertType: range.alertType,
      message,
      threshold: range.threshold ?? 1,
      matched: true,
      value,
      section: range.section,
    };
  }

  private formatMessage(
    template: string,
    data: Record<string, unknown>,
    value: unknown,
  ): string {
    let message = template.replace(/\{value\}/g, String(value ?? "N/A"));

    const regex = /\{(\w+(?:\.\w+)*)\}/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(template)) !== null) {
      const fieldPath = match[1];
      if (fieldPath !== "value" && fieldPath !== "agentId") {
        const fieldValue = this.getNestedFieldValue(data, fieldPath);
        message = message.replace(
          `{${fieldPath}}`,
          String(fieldValue ?? "N/A"),
        );
      }
    }

    return message;
  }

  private getNestedFieldValue(
    data: Record<string, unknown>,
    fieldPath: string,
  ): unknown {
    const parts = fieldPath.split(".");
    let value: unknown = data;

    for (const part of parts) {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        part in value
      ) {
        value = (value as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }

    return value;
  }

  getCategoryConfig(category: string): CategoryConfig | undefined {
    return this.config.categories[category];
  }

  getAllCategories(): string[] {
    return Object.keys(this.config.categories);
  }
}

export interface HealthAction {
  type: "log" | "dispatch" | "callback" | "notification";
  config?: Record<string, unknown>;
}
