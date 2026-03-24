import React from "react";
import Box from "./Box";
import Button, { ButtonProps } from "../buttons/Button";

export interface ContextMenuProps<T> {
  position: { x: number; y: number } | null;
  box: { className: string; boxHeight?: string };
  buttons: ButtonProps<T>[];
  index?: number;
}
const ContextMenu = <T,>({
  position,
  box,
  buttons,
  index,
}: ContextMenuProps<T>) => {
  return (
    <div
      style={{
        position: "absolute",
        left: position?.x || 0,
        top: position?.y || 0,
        zIndex: 50,
      }}
    >
      <Box {...box} key={index}>
        {buttons.map((item, index) => (
          <Button
            key={index}
            {...item}
            onClick={item.onClick}
            className={item.className}
            buttonType={item.buttonType}
          />
        ))}
      </Box>
    </div>
  );
};

export default ContextMenu;
