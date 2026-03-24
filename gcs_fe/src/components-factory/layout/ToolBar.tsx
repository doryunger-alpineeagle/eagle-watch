import React from "react";
import Button from "../buttons/Button";
import { ButtonProps } from "../buttons/Button";
import IconSet, { IconsSetProps } from "./IconsSet";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import ComponentFactory from "../utils/ComponentsFactory";
import { ComponentConfig } from "../types";
import { isAlertActive } from "../../utils/alertHelpers";

export interface ToolBarProps<T> {
  className?: string;
  mainTitle: { text: string; className?: string };
  subtitle?: { text: string; className?: string };
  statusLabel?: { text: string; className?: string };
  backButton?: ButtonProps<T>;
  iconSets?: IconsSetProps<T>[];
  centerContentConfig?: {
    type: "multiNodeWrapper";
    components: ComponentConfig[];
    wrapperClassName?: string;
  };
}

const ToolBar = <T,>({
  mainTitle,
  subtitle,
  statusLabel,
  backButton,
  iconSets,
  centerContentConfig,
}: ToolBarProps<T>) => {
  const isMissionMode = useSelector(
    (state: RootState) => state.appData.appState.isMissionMode,
  );
  const alerts = useSelector((state: RootState) => state.alerts.alerts);
  const activeAlerts = alerts.filter((alert) =>
    isAlertActive(alert, alert.agentId),
  );
  const unreadActiveAlerts = activeAlerts.filter((alert) => !alert.read);
  const hasUnreadAlerts = unreadActiveAlerts && unreadActiveAlerts.length > 0;
  const hasCriticalOrWarningUnreadAlerts = unreadActiveAlerts.some(
    (alert) => alert.severity === "critical" || alert.severity === "warning",
  );

  const getErrorSeverityClass = () => {
    if (!hasUnreadAlerts) return "";

    const hasCritical = unreadActiveAlerts.some(
      (alert) => alert.severity === "critical",
    );
    const hasWarning = unreadActiveAlerts.some(
      (alert) => alert.severity === "warning",
    );

    if (hasCritical) return "error-critical";
    if (hasWarning) return "error-warning";
    return "error-info";
  };

  return (
    <div
      className={`toolbar-container ${hasCriticalOrWarningUnreadAlerts ? `error-animation ${getErrorSeverityClass()}` : ""}`}
      data-tutorial="toolbar"
    >
      <div className="toolbar-content">
        <div
          className={`toolbar-title-wrapper ${!isMissionMode ? "only-logo-wrapper" : ""}`}
        >
          {isMissionMode ? (
            <>
              {backButton && (
                <Button
                  onClick={backButton.onClick}
                  className="toolbar-back-button"
                  icon={backButton.icon}
                />
              )}
              <div className="toolbar-title-group">
                <h1 className={mainTitle.className}>{mainTitle.text}</h1>
                <p className="toolbar-subtitle">{subtitle?.text || " "}</p>
              </div>
              {statusLabel && (
                <p className={statusLabel.className}>{statusLabel.text}</p>
              )}
            </>
          ) : (
            <div className="toolbar-logo-group">
              <img
                src="/icons/eaglewatch-logo.png"
                alt="logo"
                className="toolbar-logo"
              />
              <h1 className="toolbar-title text-logoTextColor">EagleWatch</h1>
            </div>
          )}
        </div>
        {centerContentConfig && (
          <div className="toolbar-center-content">
            <ComponentFactory
              type={centerContentConfig.type}
              props={{
                components: centerContentConfig.components,
                wrapperClassName:
                  centerContentConfig.wrapperClassName ||
                  "flex items-center gap-4",
              }}
            />
          </div>
        )}
        {iconSets && (
          <div className="toolbar-icon-sets-wrapper">
            {iconSets.map((iconSet, index) => (
              <IconSet
                key={index}
                box={iconSet.box}
                buttons={iconSet.buttons}
                index={index}
                showDividers={iconSet.showDividers}
                isExpanded={iconSet.isExpanded}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolBar;
