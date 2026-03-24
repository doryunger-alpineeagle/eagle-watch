import React from "react";
import { useSelector } from "react-redux";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { RootState } from "../../store";
import { isAlertActive } from "../../utils/alertHelpers";

interface StatusBarProps {
  className?: string;
}

const StatusBar: React.FC<StatusBarProps> = ({ className = "" }) => {
  const alerts = useSelector((state: RootState) => state.alerts.alerts);
  const activeAlerts = alerts.filter((alert) =>
    isAlertActive(alert, alert.agentId),
  );
  const hasCriticalOrWarningAlerts = activeAlerts.some(
    (alert) => alert.severity === "critical" || alert.severity === "warning",
  );

  const getErrorSeverityClass = () => {
    if (!activeAlerts.length) return "";

    const hasCritical = activeAlerts.some(
      (alert) => alert.severity === "critical",
    );
    const hasWarning = activeAlerts.some(
      (alert) => alert.severity === "warning",
    );

    if (hasCritical) return "error-critical";
    if (hasWarning) return "error-warning";
    return "error-info";
  };

  return (
    <ComponentFactory
      type="box"
      props={{
        className: `status-bar ${hasCriticalOrWarningAlerts ? `error-animation ${getErrorSeverityClass()}` : ""} ${className}`,
        straightEdges: true,
      }}
    />
  );
};

export default StatusBar;
