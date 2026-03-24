import React, { useEffect, useMemo } from "react";
import { NestedStoreObject } from "../../store/appDataSlice";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";

interface MissionObjectivesMenuProps {
  missionDetails: NestedStoreObject;
  updateMissionDetailsState: (
    key: string,
    value: string | boolean | number,
    nestedKey: string,
  ) => void;
  handleMissionInputChange?: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    key: string,
    layerAttributeKey?: string,
    layerName?: string,
  ) => void;
  isReadOnly?: boolean;
}

const MissionObjectivesMenu: React.FC<MissionObjectivesMenuProps> = ({
  missionDetails,
  handleMissionInputChange,
  updateMissionDetailsState,
  isReadOnly,
}) => {
  const stepCompletion = missionDetails?.stepCompletion as NestedStoreObject;
  const appErrors = useSelector(
    (state: RootState) => state.appData.appState.errors,
  );

  const departureApproachDirectionCompleted = useMemo(() => {
    return (
      missionDetails.startAngle !== undefined &&
      missionDetails.startAngle !== "" &&
      missionDetails.endAngle !== undefined &&
      missionDetails.endAngle !== ""
    );
  }, [missionDetails.startAngle, missionDetails.endAngle]);

  const defineOrbitCompleted = useMemo(() => {
    return (
      missionDetails.orbitCenterCoordinates !== undefined &&
      missionDetails.orbitCenterCoordinates !== "" &&
      missionDetails.orbitRadius !== undefined &&
      missionDetails.orbitRadius !== "" &&
      missionDetails.minOrbitAltitude !== undefined &&
      missionDetails.minOrbitAltitude !== ""
    );
  }, [
    missionDetails.orbitCenterCoordinates,
    missionDetails.orbitRadius,
    missionDetails.minOrbitAltitude,
  ]);
  const geofenceCompleted = useMemo(() => {
    return (
      missionDetails.geofenceCenterCoordinates !== undefined &&
      missionDetails.geofenceCenterCoordinates !== "" &&
      missionDetails.geofenceRadius !== undefined &&
      missionDetails.geofenceRadius !== "" &&
      missionDetails.minGeofenceAltitude !== undefined &&
      missionDetails.minGeofenceAltitude !== ""
    );
  }, [
    missionDetails.geofenceCenterCoordinates,
    missionDetails.geofenceRadius,
    missionDetails.minGeofenceAltitude,
  ]);

  const missionObjectivesCompleted = useMemo(() => {
    return (
      stepCompletion?.defineOrbit === true &&
      stepCompletion?.geofence === true &&
      stepCompletion?.departureApproachDirection === true
    );
  }, [
    stepCompletion.defineOrbit,
    stepCompletion.geofence,
    stepCompletion.departureApproachDirection,
  ]);

  useEffect(() => {
    if (stepCompletion.defineOrbit !== defineOrbitCompleted) {
      const defineOebitErrors = (appErrors as NestedStoreObject)
        .defineOrbit as boolean;
      updateMissionDetailsState(
        "defineOrbit",
        defineOrbitCompleted && !defineOebitErrors,
        "stepCompletion",
      );
    }
    if (stepCompletion.geofence !== geofenceCompleted) {
      const geofenceErrors = (appErrors as NestedStoreObject)
        .gofence as boolean;
      updateMissionDetailsState(
        "geofence",
        geofenceCompleted && !geofenceErrors,
        "stepCompletion",
      );
    }
    if (
      stepCompletion.departureApproachDirection !==
      departureApproachDirectionCompleted
    )
      updateMissionDetailsState(
        "departureApproachDirection",
        departureApproachDirectionCompleted,
        "stepCompletion",
      );
    if (stepCompletion.missionObjectives !== missionObjectivesCompleted)
      updateMissionDetailsState(
        "missionObjectives",
        missionObjectivesCompleted,
        "stepCompletion",
      );
  }, [
    departureApproachDirectionCompleted,
    missionObjectivesCompleted,
    stepCompletion,
    defineOrbitCompleted,
    geofenceCompleted,
  ]);

  return (
    <>
      <ComponentFactory
        type="menu"
        props={{
          className: "standard-menu top-[110px] left-[120px]",
          title: "MISSION OBJECTIVES",
          items: [
            {
              title: "DEFINE ORBIT",
              keyMenuItem: "defineOrbit",
              className: "menu-item-container mb-[10px]",
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                missionDetails.missionStatus !== "active"
                  ? "status-dot-relative status-dot-yellow status-dot-mission"
                  : "",
              errorDotClassName:
                "status-dot-relative status-dot-error status-dot-mission",
              titleClassName: "menu-item-title",
              componentMaxHeight: 700,
              isexpandable: false,
              transitionDivClassName: "mb-[15px]",
              hasErros: (appErrors as NestedStoreObject)
                ?.defineOrbit as boolean,
              itemsData: [
                {
                  type: "text",
                  storeKey: "orbitCenterCoordinates",
                  placeholder: "tap on map",
                  title: "Center Coordinates",
                  value:
                    (missionDetails?.orbitCenterCoordinatesText as string) ??
                    undefined,
                  wrapperClassName: "w-[339px]",
                  readOnly: true,
                },
                {
                  type: "text",
                  storeKey: "orbitRadius",
                  placeholder: "type here",
                  layerName: "orbit",
                  layerAttributeKey: "radius",
                  title: "Radius",
                  value: (missionDetails?.orbitRadius as string) ?? undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                  readOnly: isReadOnly,
                },
                {
                  type: "text",
                  storeKey: "minOrbitAltitude",
                  placeholder: "type here",
                  layerName: "orbit",
                  layerAttributeKey: "alt",
                  title: "Min Altitude",
                  value:
                    (missionDetails?.minOrbitAltitude as string) ?? undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px]",
                  readOnly: isReadOnly,
                },
              ],
            },
            {
              title: "GEOFENCE",
              keyMenuItem: "geofence",
              className: "menu-item-container mb-[10px]",
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                missionDetails.missionStatus !== "active"
                  ? "status-dot-relative status-dot-yellow status-dot-mission"
                  : "",
              errorDotClassName:
                "status-dot-relative status-dot-error status-dot-mission",
              titleClassName: "menu-item-title",
              componentMaxHeight: 700,
              isexpandable: false,
              transitionDivClassName: "mb-[15px]",
              hasErros: (appErrors as NestedStoreObject)?.geofence as boolean,
              itemsData: [
                {
                  type: "text",
                  storeKey: "geofenceCenterCoordinates",
                  placeholder: "tap on map",
                  title: "Center Coordinates",
                  value:
                    (missionDetails?.geofenceCenterCoordinatesText as string) ??
                    undefined,
                  wrapperClassName: "w-[339px]",
                  readOnly: true,
                },
                {
                  type: "text",
                  storeKey: "geofenceRadius",
                  placeholder: "type here",
                  layerName: "geofence",
                  layerAttributeKey: "radius",
                  title: "Radius",
                  value:
                    (missionDetails?.geofenceRadius as string) ?? undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                  readOnly: isReadOnly,
                },
                {
                  type: "text",
                  storeKey: "minGeofenceAltitude",
                  placeholder: "type here",
                  layerName: "geofence",
                  layerAttributeKey: "alt",
                  title: "Min Altitude",
                  value:
                    (missionDetails?.minGeofenceAltitude as string) ??
                    undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px]",
                  readOnly: isReadOnly,
                },
              ],
            },
            {
              title: "DEPARTURE/APPROACH DIRECTION",
              className: "menu-item-container",
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                missionDetails.missionStatus !== "active"
                  ? "status-dot-relative status-dot-yellow status-dot-mission"
                  : "",
              titleClassName: "menu-item-title",
              componentMaxHeight: 700,
              isexpandable: false,
              transitionDivClassName: "mb-[15px]",
              compassIncludeds: true,
              itemsData: [
                {
                  type: "text",
                  storeKey: "startAngle",
                  placeholder: "type here",
                  title: "Opening Angle from",
                  value:
                    missionDetails.startAngle !== undefined &&
                    missionDetails.startAngle !== ""
                      ? parseInt(missionDetails.startAngle as string)
                      : 0,
                  unitSymbol: "°",
                  wrapperClassName: "w-[162px] mr-[15px]",
                  readOnly: isReadOnly,
                },
                {
                  type: "text",
                  storeKey: "endAngle",
                  placeholder: "type here",
                  title: "Opening Angle to",
                  value:
                    missionDetails.endAngle !== undefined &&
                    missionDetails.endAngle !== ""
                      ? parseInt(missionDetails.endAngle as string)
                      : 0,
                  unitSymbol: "°",
                  wrapperClassName: "w-[162px]",
                  restrictDigits: true,
                  readOnly: isReadOnly,
                },
              ],
            },
          ],
        }}
      />
    </>
  );
};

export default MissionObjectivesMenu;
