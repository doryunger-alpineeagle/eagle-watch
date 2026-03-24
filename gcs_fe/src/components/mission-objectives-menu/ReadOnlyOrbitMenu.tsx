import React from "react";
import { NestedStoreObject } from "../../store/appDataSlice";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";

interface ReadOnlyOrbitMenuProps {
  missionDetails: NestedStoreObject;
}

const ReadOnlyOrbitMenu: React.FC<ReadOnlyOrbitMenuProps> = ({
  missionDetails,
}) => {
  const appErrors = useSelector(
    (state: RootState) => state.appData.appState.errors,
  );
  const isReadOnly = true;

  return (
    <>
      <ComponentFactory
        type="menu"
        props={{
          className: "standard-menu top-[110px] left-[120px]",
          title: "MISSION DETAILS",
          items: [
            {
              handleMissionInputChange: () => {},
              title: "ORBIT",
              keyMenuItem: "missionOrbit",
              className: "menu-item-container mb-[10px]",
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
                  placeholder: "NO DATA",
                  title: "Center Coordinates",
                  value:
                    (missionDetails?.orbitCenterCoordinatesText as string) ??
                    undefined,
                  wrapperClassName: "w-[339px]",
                  readOnly: true,
                  inputTextClassName: "input-text text-center",
                },
                {
                  type: "text",
                  storeKey: "orbitRadius",
                  placeholder: "NO DATA",
                  layerName: "orbit",
                  layerAttributeKey: "radius",
                  title: "Radius",
                  value: (missionDetails?.orbitRadius as string) ?? undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px] mr-[15px]",
                  readOnly: isReadOnly,
                  inputTextClassName: "input-text text-center",
                },
                {
                  type: "text",
                  storeKey: "minOrbitAltitude",
                  placeholder: "NO DATA",
                  layerName: "orbit",
                  layerAttributeKey: "alt",
                  title: "Min Altitude",
                  value:
                    (missionDetails?.minOrbitAltitude as string) ?? undefined,
                  unitSymbol: "m",
                  wrapperClassName: "w-[162px]",
                  readOnly: isReadOnly,
                  inputTextClassName: "input-text text-center",
                },
              ],
            },
          ],
        }}
      />
    </>
  );
};

export default ReadOnlyOrbitMenu;
