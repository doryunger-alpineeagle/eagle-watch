import React, { useState, useEffect } from "react";

export interface NodeWrapperProps {
  componentName: string;
  wrapperClassName?: string;
  componentProps?: Record<string, unknown>;
  loadingSpinnerProps?: {
    width?: number | string;
    height?: number | string;
    loadingText?: string;
    spinnerColor?: string;
    backgroundColor?: string;
    textColor?: string;
    borderRadius?: string;
    padding?: string;
    showComponentName?: boolean;
  };
  isLoading?: boolean;
}

const componentCache = new Map<string, React.ComponentType<unknown>>();

const NodeWrapper: React.FC<NodeWrapperProps> = ({
  componentName,
  wrapperClassName = "",
  componentProps = {},
  loadingSpinnerProps = {},
  isLoading = false,
}) => {
  const [Component, setComponent] =
    useState<React.ComponentType<unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSpinner, setShowSpinner] = useState(true);

  useEffect(() => {
    const loadComponent = async () => {
      if (componentCache.has(componentName)) {
        setComponent(componentCache.get(componentName)!);
        setShowSpinner(false);
        return;
      }

      try {
        const components = await import("../../components");
        const ComponentToRender = (components as Record<string, unknown>)[
          componentName
        ];

        if (!ComponentToRender) {
          throw new Error(
            `Component "${componentName}" not found in components index`,
          );
        }

        const component = ComponentToRender as React.ComponentType<unknown>;

        componentCache.set(componentName, component);
        setComponent(component);
        setError(null);
        setShowSpinner(false);
      } catch (err) {
        console.error(`Failed to load component "${componentName}":`, err);
        setError(`Component "${componentName}" not found`);
        setShowSpinner(false);
      }
    };

    loadComponent();
  }, [componentName]);

  if (isLoading || showSpinner) {
    const {
      width = "auto",
      height = "auto",
      loadingText = "Loading...",
      spinnerColor = "#007bff",
      backgroundColor = "transparent",
      textColor = "#666",
      borderRadius = "4px",
      padding = "20px",
      showComponentName = false,
    } = loadingSpinnerProps;

    const widthValue = typeof width === "number" ? `${width}px` : width;
    const heightValue = typeof height === "number" ? `${height}px` : height;

    return (
      <div
        className={wrapperClassName}
        style={{ width: widthValue, height: heightValue }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            padding,
            color: textColor,
            textAlign: "center",
            background: backgroundColor,
            borderRadius,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              width: "32px",
              height: "32px",
              border: "3px solid #e0e0e0",
              borderTop: `3px solid ${spinnerColor}`,
              borderRadius: "50%",
              animation: "spin 1s linear infinite",
              marginBottom: "12px",
            }}
          />
          <p
            style={{ margin: "0 0 8px 0", fontSize: "14px", fontWeight: "500" }}
          >
            {loadingText}
          </p>
          {showComponentName && (
            <small style={{ opacity: 0.6, fontSize: "12px" }}>
              {componentName}
            </small>
          )}
          <style>
            {`
              @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}
          </style>
        </div>
      </div>
    );
  }

  if (error || !Component) {
    return (
      <div className={wrapperClassName}>
        <div className="text-red-500 text-sm">
          {error || `Component "${componentName}" not found`}
        </div>
      </div>
    );
  }

  return (
    <div className={wrapperClassName}>
      <Component {...componentProps} />
    </div>
  );
};

export default NodeWrapper;
