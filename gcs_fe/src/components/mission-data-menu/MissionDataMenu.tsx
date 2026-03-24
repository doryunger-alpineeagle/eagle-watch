import React, { useEffect, useMemo } from "react";
import { NestedStoreObject } from "../../store/appDataSlice";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";

interface MissionDataMenuProps {
  missionDetails: NestedStoreObject;
  updateMissionDetailsState: (
    key: string,
    value: string | boolean | number,
    nestedKey: string,
  ) => void;
  handleMissionInputChange?: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    key: string,
    layerName?: string,
    layerAttributeKey?: string,
  ) => void;
  isReadOnly?: boolean;
}

const MissionDataMenu: React.FC<MissionDataMenuProps> = ({
  missionDetails,
  handleMissionInputChange,
  updateMissionDetailsState,
  isReadOnly,
}) => {
  const stepCompletion = missionDetails?.stepCompletion as NestedStoreObject;
  const missionDataCompleted = useMemo(() => {
    return (
      missionDetails.missionType !== undefined &&
      missionDetails.missionType !== ""
    );
  }, [missionDetails.missionType]);

  useEffect(() => {
    if (stepCompletion.missionData !== missionDataCompleted) {
      updateMissionDetailsState(
        "missionData",
        missionDataCompleted,
        "stepCompletion",
      );
    }
  }, [missionDataCompleted, stepCompletion, updateMissionDetailsState]);

  return (
    <>
      <ComponentFactory
        type="menu"
        props={{
          className:
            "font-roboto bg-background flex flex-col start absolute w-[415px] z-10 p-[20px] top-[110px] left-[120px] tracking-widest",
          title: "INFORMATION",
          items: [
            {
              title: "MISSION DATA",
              className:
                "w-[378px] pl-[10px] flex flex-col align-start tracking-widest",
              handleMissionInputChange: handleMissionInputChange ?? (() => {}),
              completionDotClassName: `${missionDetails.missionStatus !== "active" ? "w-2 h-2 rounded-full bg-yellowStatusDot relative left-[95.5%] top-[8px]" : ""}`,
              titleClassName:
                "font-roboto text-textPrimary text-[18px] mt-[5px] relative left-[10px] ",
              componentMaxHeight: 700,
              isexpandable: false,
              itemsData: [
                {
                  type: "text",
                  storeKey: "missionName",
                  placeholder: "Mission Name",
                  title: "Name",
                  value: (missionDetails?.missionName as string) ?? undefined,
                  inputTextClassName:
                    "w-[339px] h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                  inputTitleClassName:
                    "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] tracking-wide mt-[8px] mb-[5px]",
                  readOnly: isReadOnly,
                },
                {
                  type: "select",
                  placeholder: "Select a mission type",
                  storeKey: "missionType",
                  title: "Mission Type",
                  options: ["Secure Asset/Position", "Surveillance"],
                  value: (missionDetails?.missionType as string) ?? undefined,
                  inputTitleClassName:
                    "font-space  text-[14px] font-semibold	text-textPrimary relative left-[10px] mt-[8px] mb-[5px] tracking-wide",
                  inputSelectClassName:
                    " relative w-[339px] h-[47px] left-[10px] border border-inputBorder p-2 rounded-lg focus:outline-none text-textPrimary bg-inputBackground font-space text-[14px] mb-[5px] custom-select tracking-wide",
                  readOnly: isReadOnly,
                },
              ],

              expandableSection: {
                label: "advanced settings",
                className:
                  "relative left-[10px] w-[339px] mt-[10px] mb-[22px] text-[18px] flex flex-col align-start cursor-pointer font-space rounded-lg bg-inactiveMenuItemBackground tracking-widest",
                fields: [
                  {
                    type: "text",
                    storeKey: "verticalOffset",
                    placeholder: "type here",
                    title: "Vertical Offset",
                    value:
                      (missionDetails?.verticalOffset as string) ?? undefined,
                    onChange: handleMissionInputChange,
                    inputTextClassName:
                      "w-[321px] h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                    inputTitleClassName:
                      "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] mb-[5px] tracking-wide",
                    unitSymbol: "m",
                    readOnly: isReadOnly,
                  },
                  {
                    type: "text",
                    storeKey: "horizontalOffset",
                    placeholder: "type here",
                    title: "Horizontal Offset",
                    value:
                      (missionDetails?.horizontalOffset as string) ?? undefined,
                    onChange: handleMissionInputChange,
                    inputTextClassName:
                      "w-[321px] h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                    inputTitleClassName:
                      "font-space text-[14px] font-semibold	 text-textPrimary relative left-[10px] mt-[15px] mb-[5px] tracking-wide",
                    unitSymbol: "m",
                    readOnly: isReadOnly,
                  },
                  {
                    type: "text",
                    storeKey: "cruiseAirSpeed",
                    placeholder: "type here",
                    title: "Cruise Air Speed",
                    value:
                      (missionDetails?.cruiseAirSpeed as string) ?? undefined,
                    onChange: handleMissionInputChange,
                    inputTextClassName:
                      "w-[321px] h-[47px] left-[10px] text-[14px] relative text-textPrimary border border-inputBorder p-2 rounded-lg focus:outline-none bg-inputBackground font-space tracking-wide",
                    inputTitleClassName:
                      "font-space text-[14px] font-semibold	text-textPrimary relative left-[10px] mt-[15px] mb-[5px] tracking-wide",
                    unitSymbol: "km/h",
                    readOnly: isReadOnly,
                  },
                ],
              },
              isCompleted:
                missionDetails && stepCompletion
                  ? (stepCompletion.missionData as boolean)
                  : false,
            },
          ],
        }}
      />
    </>
  );
};

export default MissionDataMenu;
