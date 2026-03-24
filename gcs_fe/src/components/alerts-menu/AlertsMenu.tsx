import React, { useCallback } from "react";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import { markAlertAsRead } from "../../store/alertsSlice";
import {
  setSelectedAgentTab,
  setControlPanelState,
} from "../../store/appDataSlice";
import {
  AlertSeverity,
  AgentStatusTab,
  AlertType,
  AlertObject,
} from "../../types";

interface AlertsMenuProps {
  isVisible: boolean;
}

const SEVERITY_CONFIG: Record<
  AlertSeverity,
  { bgColor: string; legendColor: string; label: string }
> = {
  critical: {
    bgColor: "bg-red-100",
    legendColor: "bg-red-600",
    label: "CRITICAL",
  },
  warning: {
    bgColor: "bg-yellow-100",
    legendColor: "bg-yellow-500",
    label: "WARNING",
  },
  info: {
    bgColor: "bg-blue-100",
    legendColor: "bg-blue-500",
    label: "INFO",
  },
};

const getAlertContext = (
  alert: AlertObject,
): { icon: string; name: string } => {
  const isSwarmAlert =
    alert.agentId === "swarm" ||
    alert.alertType === "SWARM_NO_AGENTS" ||
    alert.alertType === "SWARM_ALL_OFFLINE";

  if (isSwarmAlert) {
    return { icon: "/icons/swarm-vtol-icon.png", name: "Swarm" };
  }

  const agentId = alert.agentId;
  const agentsData = store.getState().swarmData.agentsData;

  const agentData = agentsData[agentId] as Record<string, unknown> | undefined;
  const agentType =
    (agentData?.agent_type as string | undefined) ||
    (store.getState().appData.appState.agentType as string);

  if (agentType === "mr") {
    return {
      icon: "/icons/mr-alerts-icon.png",
      name: agentId,
    };
  }

  return {
    icon: "/icons/vtol-alerts-icon.png",
    name: agentId,
  };
};

const removeAgentNameFromMessage = (
  message: string,
  agentId: string,
): string => {
  if (agentId === "swarm") {
    return message;
  }

  const trimmedMessage = message.trim();
  const agentIdPattern = new RegExp(`^${agentId}\\s+`, "i");

  if (agentIdPattern.test(trimmedMessage)) {
    return trimmedMessage.replace(agentIdPattern, "").trim();
  }

  return message;
};

const AlertsMenu: React.FC<AlertsMenuProps> = ({ isVisible }) => {
  const alerts = useSelector((state: RootState) => state.alerts.alerts);

  const sortedAlerts = React.useMemo(() => {
    return [...alerts].sort((a, b) => {
      if (a.read !== b.read) {
        return a.read ? 1 : -1;
      }
      return b.timestamp - a.timestamp;
    });
  }, [alerts]);

  const mapAlertTypeToSubTab = useCallback((alertType: AlertType): string => {
    if (alertType === "CRITICAL_BATTERY" || alertType === "LOW_BATTERY") {
      return "overview";
    }
    if (
      alertType === "GPS_DATA_UNAVAILABLE" ||
      alertType === "GPS_LOST" ||
      alertType === "GPS_WEAK"
    ) {
      return "gps";
    }
    if (
      alertType === "AGENT_OFFLINE" ||
      alertType === "SILVUS_DATA_UNAVAILABLE" ||
      alertType === "SIGNAL_WEAK"
    ) {
      return "network";
    }
    return "overview";
  }, []);

  const handleAlertClick = useCallback(
    (
      alertId: string,
      targetTab: AgentStatusTab,
      alertType: AlertType,
      agentId: string,
      section?: string,
    ) => {
      store.dispatch(markAlertAsRead(alertId));

      const isSwarmAlert =
        alertType === "SWARM_NO_AGENTS" || alertType === "SWARM_ALL_OFFLINE";

      if (!isSwarmAlert) {
        const subTab = mapAlertTypeToSubTab(alertType);

        store.dispatch(setSelectedAgentTab(targetTab));

        const controlPanelState: {
          expanded: boolean;
          selectedAgent: string;
          selectedSubTab: string;
          activeTab: string;
          expandedCategory?: string;
        } = {
          expanded: true,
          selectedAgent: agentId,
          selectedSubTab: subTab,
          activeTab: "status",
        };

        if (section === "commands") {
          controlPanelState.activeTab = "commands";
          if (alertType === "MONITORING") {
            const alert = alerts.find((a) => a.id === alertId);
            if (alert?.airframeComponent === "airspeed_control") {
              controlPanelState.expandedCategory = "airframe";
            }
          }
        }

        store.dispatch(setControlPanelState(controlPanelState));
      }
    },
    [mapAlertTypeToSubTab, alerts],
  );

  if (!isVisible) return null;

  return (
    <div className="alerts-menu bg-sideMenuBackground" data-tutorial="alerts">
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3">
        {sortedAlerts.length === 0 ? (
          <div className="text-textSecondary font-roboto text-[16px] mt-4 text-center">
            No active alerts
          </div>
        ) : (
          <div className="space-y-3 w-full">
            {sortedAlerts.map((alert) => {
              const config = SEVERITY_CONFIG[alert.severity];
              const context = getAlertContext(alert);
              const displayMessage = removeAgentNameFromMessage(
                alert.message,
                alert.agentId,
              );

              return (
                <div
                  key={alert.id}
                  onClick={() =>
                    handleAlertClick(
                      alert.id,
                      alert.targetTab,
                      alert.alertType,
                      alert.agentId,
                      alert.section,
                    )
                  }
                  className={`alert-item rounded-lg p-4 min-h-[80px] ${config.bgColor} cursor-pointer hover:opacity-80 transition-opacity w-full max-w-full`}
                  style={{ boxSizing: "border-box" }}
                >
                  <div className="flex items-start gap-3">
                    {!alert.read && (
                      <div className="w-3 h-3 bg-red-600 rounded-full mt-1 flex-shrink-0" />
                    )}
                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                      <div className="text-gray-600 text-[13px] italic">
                        {alert.formattedTimestamp}
                      </div>
                      <div className="flex items-center gap-2 mb-1">
                        <img
                          src={context.icon}
                          alt={context.name}
                          className="w-7 h-7 flex-shrink-0 alert-context-icon"
                        />
                        <span className="text-gray-700 font-roboto text-[14px] font-semibold">
                          {context.name}
                        </span>
                      </div>
                      <div className="text-black font-roboto text-[16px] leading-relaxed font-medium break-words">
                        {displayMessage}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AlertsMenu;
