/* eslint-disable react/prop-types */
import React, { Suspense, lazy, useMemo } from "react";
import { ComponentConfig } from "../types";

export type { ComponentConfig };

export interface MultiNodeWrapperProps {
  components: ComponentConfig[];
  wrapperClassName?: string;
}

const MultiNodeWrapper: React.FC<MultiNodeWrapperProps> = React.memo(
  ({ components, wrapperClassName = "" }) => {
    const loadComponent = async (componentName: string) => {
      try {
        const componentsModule = await import("../../components");
        const ComponentToRender = (componentsModule as Record<string, unknown>)[
          componentName
        ];

        if (!ComponentToRender) {
          throw new Error(
            `Component "${componentName}" not found in components index`,
          );
        }

        return ComponentToRender as React.ComponentType<unknown>;
      } catch (error) {
        console.error(`Failed to load component "${componentName}":`, error);
        const ErrorComponent = () => (
          <div className="text-red-500 text-sm">
            Component &quot;{componentName}&quot; not found
          </div>
        );
        ErrorComponent.displayName = "ErrorComponent";
        return ErrorComponent;
      }
    };

    interface ComponentWrapperProps {
      config: ComponentConfig;
    }

    const ComponentWrapper: React.FC<ComponentWrapperProps> = React.memo(
      ({ config }) => {
        const Component = useMemo(
          () =>
            lazy(() =>
              loadComponent(config.componentName).then((comp) => ({
                default: comp,
              })),
            ),
          [config.componentName],
        );

        return (
          <Suspense fallback={<div />}>
            <Component {...(config.componentProps || {})} />
          </Suspense>
        );
      },
    );

    ComponentWrapper.displayName = "ComponentWrapper";

    const visibleComponents = components.filter(
      (config) => config.condition !== false,
    );

    if (visibleComponents.length === 0) {
      return null;
    }

    return (
      <div className={wrapperClassName}>
        {visibleComponents.map((config) => (
          <ComponentWrapper key={config.componentName} config={config} />
        ))}
      </div>
    );
  },
);

MultiNodeWrapper.displayName = "MultiNodeWrapper";

export default MultiNodeWrapper;
