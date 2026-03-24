import React, { CSSProperties } from "react";
import Button, { ButtonProps } from "../buttons/Button";
import InputField, { InputFieldProps } from "../input/InputField";
import Dropdown, { DropdownProps } from "../input/Dropdown";
import Box, { BoxProps } from "../layout/Box";
import SideBar, { SideBarProps } from "../layout/SideBar";
import Menu, { MenuProps } from "../layout/Menu";
import ToolBar, { ToolBarProps } from "../layout/ToolBar";
import PopUp, { PopUpProps } from "../layout/PopUp";
import GridList, { GridListProps } from "../layout/GridList";
import ContextMenu, { ContextMenuProps } from "../layout/ContextMenu";
import Stopwatch, { StopwatchProps } from "../layout/Stopwatch";
import NodeWrapper, { NodeWrapperProps } from "../layout/NodeWrapper";
import MultiNodeWrapper, {
  MultiNodeWrapperProps,
} from "../layout/MultiNodeWrapper";
import DraggableWindow, {
  DraggableWindowProps,
} from "../layout/DraggableWindow";

export type ComponentStringTypes =
  | "button"
  | "inputField"
  | "dropdown"
  | "box"
  | "sidebar"
  | "menu"
  | "toolbar"
  | "popUp"
  | "gridList"
  | "contextMenu"
  | "stopwatch"
  | "nodeWrapper"
  | "multiNodeWrapper"
  | "draggableWindow";

/* eslint-disable */
export type ComponentProps<T> =
  | ButtonProps<T>
  | InputFieldProps
  | DropdownProps
  | BoxProps
  | SideBarProps<T>
  | MenuProps
  | ToolBarProps<T>
  | PopUpProps
  | GridListProps
  | ContextMenuProps<T>
  | StopwatchProps
  | NodeWrapperProps
  | MultiNodeWrapperProps
  | DraggableWindowProps;

const components: Record<
  ComponentStringTypes,
  React.FC<ComponentProps<unknown>>
> = {
  button: Button as React.FC<ComponentProps<unknown>>,
  inputField: InputField as React.FC<ComponentProps<unknown>>,
  dropdown: Dropdown as React.FC<ComponentProps<unknown>>,
  box: Box as React.FC<ComponentProps<unknown>>,
  sidebar: SideBar as React.FC<ComponentProps<unknown>>,
  menu: Menu as React.FC<ComponentProps<unknown>>,
  toolbar: ToolBar as React.FC<ComponentProps<unknown>>,
  popUp: PopUp as React.FC<ComponentProps<unknown>>,
  gridList: GridList as React.FC<ComponentProps<unknown>>,
  contextMenu: ContextMenu as React.FC<ComponentProps<unknown>>,
  stopwatch: Stopwatch as React.FC<ComponentProps<unknown>>,
  nodeWrapper: NodeWrapper as React.FC<ComponentProps<unknown>>,
  multiNodeWrapper: MultiNodeWrapper as React.FC<ComponentProps<unknown>>,
  draggableWindow: DraggableWindow as React.FC<ComponentProps<unknown>>,
};
/* eslint-enable */
type ComponentFactoryProps<T> = {
  type: ComponentStringTypes;
  props: ComponentProps<T>;
  layout?: CSSProperties;
};

const ComponentFactory = <T,>({
  type,
  props,
  layout,
}: ComponentFactoryProps<T>) => {
  const Component = components[type] as React.FC<ComponentProps<T>>;
  if (!Component) {
    throw new Error(`Component type "${type}" not found.`);
  }
  return (
    <div style={layout}>
      <Component {...props} />
    </div>
  );
};

export default ComponentFactory;
