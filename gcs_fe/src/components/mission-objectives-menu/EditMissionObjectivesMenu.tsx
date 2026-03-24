import React, { useEffect, useMemo } from "react";
import { NestedStoreObject } from "../../store/appDataSlice";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { removeEditData } from "../../services/controller/helpers";
import { useMap } from "../../contexts/MapContext";
import { removeEditLayers } from "../map/map-utils/missionLayersUtils";
interface EditMissionObjectivesMenuProps {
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

const EditMissionObjectivesMenu: React.FC<EditMissionObjectivesMenuProps> = ({
  missionDetails,
  handleMissionInputChange,
  updateMissionDetailsState,
  isReadOnly,
}) => {
  const stepCompletion = missionDetails?.stepCompletion as NestedStoreObject;
  const appErrors = useSelector(
    (state: RootState) => state.appData.appState.errors,
  );
  const { map } = useMap();
  const defineEditOrbitCompleted = useMemo(() => {
    return (
      missionDetails.editOrbitCenterCoordinates !== undefined &&
      missionDetails.editOrbitCenterCoordinates !== "" &&
      missionDetails.editOrbitRadius !== undefined &&
      missionDetails.editOrbitRadius !== "" &&
      missionDetails.editMinOrbitAltitude !== undefined &&
      missionDetails.editMinOrbitAltitude !== ""
    );
  }, [
    missionDetails.editOrbitCenterCoordinates,
    missionDetails.editOrbitRadius,
    missionDetails.editMinOrbitAltitude,
  ]);
  const editGeofenceCompleted = useMemo(() => {
    return (
      missionDetails.editGeofenceCenterCoordinates !== undefined &&
      missionDetails.editGeofenceCenterCoordinates !== "" &&
      missionDetails.editGeofenceRadius !== undefined &&
      missionDetails.editGeofenceRadius !== "" &&
      missionDetails.editMinGeofenceAltitude !== undefined &&
      missionDetails.editMinGeofenceAltitude !== ""
    );
  }, [
    missionDetails.editGeofenceCenterCoordinates,
    missionDetails.editGeofenceRadius,
    missionDetails.editMinGeofenceAltitude,
  ]);

  const editMissionObjectivesCompleted = useMemo(() => {
    return (
      stepCompletion?.editDefineOrbit === true ||
      (stepCompletion?.editGeofence === true &&
        stepCompletion?.editDefineOrbit === (true as boolean))
    );
  }, [stepCompletion]);

  useEffect(() => {
    if (stepCompletion.editDefineOrbit !== defineEditOrbitCompleted) {
      const defineOrbitErrors = (appErrors as NestedStoreObject)
        .editOrbit as boolean;
      updateMissionDetailsState(
        "editDefineOrbit",
        defineEditOrbitCompleted && !defineOrbitErrors,
        "stepCompletion",
      );
    }
    if (stepCompletion.editGeofence !== editGeofenceCompleted) {
      const geofenceErrors = (appErrors as NestedStoreObject)
        .editGeofence as boolean;
      updateMissionDetailsState(
        "editGeofence",
        editGeofenceCompleted && !geofenceErrors,
        "stepCompletion",
      );
    }
    if (
      stepCompletion.editMissionObjectives !== editMissionObjectivesCompleted
    ) {
      updateMissionDetailsState(
        "editMissionObjectives",
        editMissionObjectivesCompleted,
        "stepCompletion",
      );
    }
  }, [
    editMissionObjectivesCompleted,
    stepCompletion,
    defineEditOrbitCompleted,
    editGeofenceCompleted,
  ]);

  return (
    <>
      <ComponentFactory
        type="menu"
        props={{
          className:
            "font-roboto bg-background flex flex-col start absolute w-[415px] z-10 p-[20px] top-[110px] left-[120px] tracking-widest",
          title: "MISSION OBJECTIVES",
          items: [
            {
              title: "DEFINE ORBIT",
              keyMenuItem: "editDefineOrbit",
              className: `w-[378px] pl-[10px] flex flex-col align-start tracking-widest mb-[10px]`,
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                "w-2 h-2 rounded-full bg-yellowStatusDot relative left-[95.5%] top-[8px]",
              errorDotClassName: `w-2 h-2 rounded-full bg-errorDot relative left-[95.5%] top-[8px]`,
              editDotClassName: `w-2 h-2 rounded-full bg-editDot relative left-[95.5%] top-[8px]`,
              titleClassName:
                "font-roboto text-textPrimary text-[18px] mt-[5px] relative left-[10px] ",
              componentMaxHeight: 700,
              isexpandable: false,
              transitionDivClassName: "mb-[15px]",
              hasErros: (appErrors as NestedStoreObject)
                ?.editDefineOrbit as boolean,
              isEditDone: defineEditOrbitCompleted,
              undoChanges: {
                className:
                  "font-space text-expandableText cursor-pointer text-[16px] inline-flex pt-[8px] gap-[7px] ml-[59px]",
                label: "undo changes",
                icon: "/icons/undo-icon.png",
                iconClassName: "w-[18px] h-[18px] max-w-[18px]",
                onClick: () => {
                  removeEditLayers(map as maplibregl.Map, "orbit");
                  removeEditData("orbit");
                },
              },
              itemsData: [
                {
                  type: "doubleTextInput",
                  storeKey: "editOrbitCenterCoordinates",
                  placeholder: "tap on map",
                  title: "Center Coordinates",
                  value: missionDetails?.editOrbitCenterCoordinatesText
                    ? (missionDetails.editOrbitCenterCoordinatesText as string)
                        .split(",")
                        .map((coord) => parseFloat(coord).toFixed(4))
                        .join(",")
                    : undefined,
                  originalValue: missionDetails?.orbitCenterCoordinatesText
                    ? `(${(missionDetails.orbitCenterCoordinatesText as string)
                        .split(",")
                        .map((coord) => parseFloat(coord).toFixed(4))
                        .join(",")})`
                    : undefined,
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary inline-flex  tracking-wide mt-[8px] mb-[5px]",
                  inputTextClassName:
                    "w-[170px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[170px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  wrapperClassName: "w-[339px]",
                  readOnly: true,
                },
                {
                  type: "doubleTextInput",
                  storeKey: "editOrbitRadius",
                  layerName: "editOrbit",
                  layerAttributeKey: "radius",
                  placeholder: "",
                  title: "Radius",
                  value:
                    (missionDetails?.editOrbitRadius as string) ?? undefined,
                  originalValue: missionDetails?.orbitRadius
                    ? `(${missionDetails.orbitRadius as string})`
                    : undefined,
                  inputTextClassName:
                    "w-[60px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[81px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                },
                {
                  type: "doubleTextInput",
                  storeKey: "editMinOrbitAltitude",
                  layerName: "editOrbit",
                  layerAttributeKey: "alt",
                  placeholder: "",
                  title: "min. Altitude AGL",
                  value:
                    (missionDetails?.editMinOrbitAltitude as string) ??
                    undefined,
                  originalValue: missionDetails?.minOrbitAltitude
                    ? `(${missionDetails.minOrbitAltitude as string})`
                    : undefined,

                  inputTextClassName:
                    "w-[60px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[81px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px]",
                },
              ],
              isCompleted:
                missionDetails && stepCompletion
                  ? (stepCompletion.editDefineOrbit as boolean)
                  : false,
            },
            {
              title: "GEOFENCE",
              keyMenuItem: "editGeofence",
              className: `w-[378px] pl-[10px] flex flex-col align-start tracking-widest mb-[10px]`,
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                "w-2 h-2 rounded-full bg-yellowStatusDot relative left-[95.5%] top-[8px]",
              errorDotClassName: `w-2 h-2 rounded-full bg-errorDot relative left-[95.5%] top-[8px]`,
              editDotClassName: `w-2 h-2 rounded-full bg-editDot relative left-[95.5%] top-[8px]`,
              titleClassName:
                "font-roboto text-textPrimary text-[18px] mt-[5px] relative left-[10px] ",
              componentMaxHeight: 700,
              isexpandable: false,
              transitionDivClassName: "mb-[15px]",
              hasErros: (appErrors as NestedStoreObject)
                ?.editGeofence as boolean,
              isEditDone: editGeofenceCompleted,
              undoChanges: {
                className:
                  "font-space text-expandableText cursor-pointer text-[16px] inline-flex pt-[8px] gap-[7px] ml-[87px]",
                label: "undo changes",
                icon: "/icons/undo-icon.png",
                iconClassName: "w-[18px] h-[18px] max-w-[18px]",
                onClick: () => {
                  removeEditLayers(map as maplibregl.Map, "geofence");
                  removeEditData("geofence");
                },
              },
              itemsData: [
                {
                  type: "doubleTextInput",
                  storeKey: "editGeofenceCenterCoordinates",
                  placeholder: "tap on map",
                  title: "Center Coordinates",
                  value: missionDetails?.editGeofenceCenterCoordinatesText
                    ? (
                        missionDetails.editGeofenceCenterCoordinatesText as string
                      )
                        .split(",")
                        .map((coord) => parseFloat(coord).toFixed(4))
                        .join(",")
                    : undefined,
                  originalValue: missionDetails?.geofenceCenterCoordinatesText
                    ? `(${(
                        missionDetails.geofenceCenterCoordinatesText as string
                      )
                        .split(",")
                        .map((coord) => parseFloat(coord).toFixed(4))
                        .join(",")})`
                    : undefined,
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary inline-flex tracking-wide mt-[8px] mb-[5px]",
                  inputTextClassName:
                    "w-[170px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[170px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  wrapperClassName: "w-[339px]",
                  readOnly: true,
                },
                {
                  type: "doubleTextInput",
                  storeKey: "editGeofenceRadius",
                  layerName: "editGeofence",
                  layerAttributeKey: "radius",
                  placeholder: "",
                  title: "Radius",
                  value:
                    (missionDetails?.editGeofenceRadius as string) ?? undefined,
                  originalValue: missionDetails?.geofenceRadius
                    ? `(${missionDetails.geofenceRadius as string})`
                    : undefined,
                  inputTextClassName:
                    "w-[60px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[81px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                },
                {
                  type: "doubleTextInput",
                  storeKey: "editMinGeofenceAltitude",
                  layerName: "editGeofence",
                  layerAttributeKey: "alt",
                  placeholder: "",
                  title: "min. Altitude AGL",
                  value:
                    (missionDetails?.editMinGeofenceAltitude as string) ??
                    undefined,
                  originalValue: missionDetails?.minGeofenceAltitude
                    ? `(${missionDetails.minGeofenceAltitude as string})`
                    : undefined,
                  inputTextClassName:
                    "w-[60px] h-[47px] text-[14px] relative text-textPrimary  focus:outline-none bg-transparent font-space tracking-wide",
                  inputNewValueClassName:
                    "w-[81px] h-[47px] text-[14px] relative text-editText  focus:outline-none bg-transparent font-space tracking-wide",
                  inputBackgroundClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                },
              ],
              isCompleted:
                missionDetails && stepCompletion
                  ? (stepCompletion.editGeofence as boolean)
                  : false,
            },
            {
              title: "DEPARTURE/APPROACH DIRECTION",
              className:
                "w-[378px] pl-[10px] flex flex-col align-start tracking-widest",
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName:
                "w-2 h-2 rounded-full bg-yellowStatusDot relative left-[95.5%] top-[8px]",
              titleClassName:
                "font-roboto text-textPrimary text-[18px] mt-[5px] relative left-[10px] ",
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
                  inputTextClassName:
                    "w-full h-[47px] left-[10px] text-[14px]  relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "w-[162px] font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "°",
                  wrapperClassName: "w-[162px] mr-[15px]",
                  readOnly: isReadOnly,
                },
                {
                  type: "text",
                  storeKey: "endAngle",
                  placeholder: "type here",
                  title: "Until",
                  value:
                    missionDetails.endAngle !== undefined &&
                    missionDetails.endAngle !== ""
                      ? parseInt(missionDetails.endAngle as string)
                      : 0,
                  inputTextClassName:
                    "w-full h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  unitSymbol: "°",
                  wrapperClassName: "w-[162px]",
                  readOnly: isReadOnly,
                },
              ],
              isDisabled: true,
              isCompleted: true,
            },
          ],
        }}
      />
    </>
  );
};

export default EditMissionObjectivesMenu;
