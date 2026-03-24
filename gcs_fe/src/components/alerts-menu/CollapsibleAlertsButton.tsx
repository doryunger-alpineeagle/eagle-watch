import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import classNames from "classnames";
import store, { RootState } from "../../store";
import { setSideMenuExpanded } from "../../store/appDataSlice";
import { alertsMenuIcon } from "../map/map-utils/svgCreator";
import AlertsMenu from "./AlertsMenu";
import CollapsibleButton from "../../components-factory/buttons/CollapsibleButton";

interface CollapsibleAlertsButtonProps {
  className?: string;
}

const CollapsibleAlertsButton: React.FC<CollapsibleAlertsButtonProps> = ({
  className = "",
}) => {
  const sideMenuExpanded = useSelector(
    (state: RootState) => state.appData.appState.sideMenuExpanded,
  ) as boolean;

  const alerts = useSelector((state: RootState) => state.alerts.alerts);
  const unreadAlertsCount = useMemo(
    () => alerts.filter((alert) => !alert.read).length,
    [alerts],
  );

  const alertsIconUrl = useMemo(() => {
    const alertsIconSvg = alertsMenuIcon("#FFFFFF");
    const alertsIconBlob = new Blob([alertsIconSvg], { type: "image/svg+xml" });
    return URL.createObjectURL(alertsIconBlob);
  }, []);

  const handleToggle = (isOpen: boolean) => {
    store.dispatch(setSideMenuExpanded(isOpen));
  };

  const showNotificationBadge = unreadAlertsCount > 0 && !sideMenuExpanded;

  return (
    <div className={`collapsible-alerts-button-container ${className}`}>
      <div className="collapsible-alerts-wrapper">
        <CollapsibleButton
          title=""
          isOpen={sideMenuExpanded}
          onToggle={handleToggle}
          buttonClassName={classNames(
            "collapsible-alerts-button flex items-center justify-center relative transition-all duration-300 ease-out",
            showNotificationBadge ? "has-unread-alerts" : "",
          )}
          contentClassName="collapsible-alerts-content"
          content={
            sideMenuExpanded ? (
              <div className="absolute top-0 left-[50px] w-[300px] h-full border-l border-buttonOutline shadow-lg">
                <AlertsMenu isVisible={true} />
              </div>
            ) : null
          }
          buttonWidth={sideMenuExpanded ? "350px" : "50px"}
          buttonHeight={
            sideMenuExpanded ? "calc(100vh - var(--map-y-offset))" : "50px"
          }
          buttonBackground="var(--toolbarBackground)"
          contentBackground="var(--sideMenuBackground)"
          initialWidth="300px"
          initialHeight="calc(100vh - var(--map-y-offset))"
        />
        <div
          className={classNames(
            "absolute pointer-events-none",
            sideMenuExpanded
              ? "top-2 left-2"
              : "inset-0 flex items-center justify-center",
          )}
          style={{ zIndex: 1 }}
        >
          <img
            src={alertsIconUrl}
            alt="Alerts"
            className="w-[37px] h-[37px] max-w-[37px]"
          />
        </div>
      </div>
    </div>
  );
};

export default CollapsibleAlertsButton;
