import React, { useEffect } from "react";
import Box from "./Box";
import InputField, { InputFieldProps } from "../input/InputField";
import ExpandableSection from "./ExpandableSection";
import Compass from "../../components/compass/Compass";
import { useDispatch, useSelector } from "react-redux";
import { setAppState } from "../../store/appDataSlice";
import { RootState } from "../../store";
import { NestedStoreObject } from "../../types";
import { store } from "../../store";
export interface MenuItemProps {
  className?: string;
  title: string;
  itemsData: InputFieldProps[];
  isActive?: boolean;
  onClick?: () => void;
  handleMissionInputChange: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    key: string,
    layerAttributeKey?: string,
    layerName?: string,
    type?: string,
  ) => void;
  expandableSection?: {
    className?: string;
    label: string;
    fields: InputFieldProps[];
  };
  isCompleted?: boolean;
  isexpandable?: boolean;
  completionDotClassName?: string;
  errorDotClassName?: string;
  editDotClassName?: string;
  titleClassName?: string;
  componentMaxHeight?: number;
  transitionDivClassName?: string;
  compassIncludeds?: boolean;
  keyMenuItem?: string;
  hasErros?: boolean;
  isDisabled?: boolean;
  isEditDone?: boolean;
  undoChanges?: {
    className: string;
    label: string;
    icon: string;
    iconClassName: string;
    onClick: () => void;
  };
  type?: string;
}

const MenuItem: React.FC<MenuItemProps> = ({
  title,
  itemsData,
  isActive,
  onClick,
  handleMissionInputChange,
  className,
  expandableSection,
  isCompleted,
  completionDotClassName,
  errorDotClassName,
  titleClassName,
  transitionDivClassName,
  compassIncludeds,
  keyMenuItem,
  hasErros,
  isDisabled,
  isEditDone,
  editDotClassName,
  undoChanges,
}) => {
  const storeDispatch = useDispatch();
  const isDemoMode = store.getState().appData.appState.isDemoMode;
  const missionDetails = useSelector(
    (state: RootState) =>
      state.appData.appState.missionDetails as NestedStoreObject,
  );
  const isMissionMode = useSelector(
    (state: RootState) => state.appData.appState.isMissionMode,
  ) as boolean;

  useEffect(() => {
    if (isActive) {
      storeDispatch(setAppState({ currentMenuItem: keyMenuItem }));
    }
  }, [isActive, keyMenuItem, storeDispatch]);

  const handleClick = () => {
    if (isDisabled) {
      return;
    }
    if (onClick) {
      onClick();
    }
  };

  return (
    <Box
      className={` ${isActive ? "bg-menuItemBackground h-auto" : "bg-inactiveMenuItemBackground h-[61px]"} ${className}`}
      onClick={handleClick}
    >
      <span
        className={` ${completionDotClassName} ${isDemoMode || !isMissionMode ? "hidden-dot" : isCompleted || missionDetails.missionStatus === "edit" ? "hidden-dot" : "visibility: visible"}`}
      ></span>
      {isCompleted && (
        <span
          className={`${errorDotClassName} ${hasErros ? "visibility: visible" : "hidden-dot"}`}
        ></span>
      )}
      {isEditDone && (
        <span
          className={`${editDotClassName} ${!hasErros ? "visibility: visible" : "hidden-dot"}`}
        ></span>
      )}
      <div className="flex flex-row">
        <span className={titleClassName}>{title}</span>
        {missionDetails.missionStatus === "edit" && isActive && (
          <span
            className={`${undoChanges?.className} fade-in`}
            onClick={undoChanges?.onClick}
          >
            {" "}
            <img
              src={undoChanges?.icon}
              alt="undo"
              className={undoChanges?.iconClassName}
            />{" "}
            {undoChanges?.label}{" "}
          </span>
        )}
      </div>

      <div className="menu-title flex flex-col"></div>
      <div
        className={`${isActive ? "menu-content-show-active" : "menu-content-show"} ${transitionDivClassName}`}
      >
        {compassIncludeds && <Compass />}
        {itemsData &&
          itemsData.map((item, index) => (
            <InputField
              key={index}
              {...item}
              onChange={handleMissionInputChange}
            />
          ))}
        {expandableSection && (
          <ExpandableSection
            {...expandableSection}
            handleMissionInputChange={handleMissionInputChange}
          />
        )}
      </div>
    </Box>
  );
};

export default MenuItem;
