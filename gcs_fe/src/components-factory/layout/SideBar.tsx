import React from "react";
import Box from "./Box";
import IconsSet, { IconsSetProps } from "./IconsSet";

export interface SideBarProps<T> {
  className?: string;
  iconsSet: IconsSetProps<T>;
}

const SideBar = <T,>({ className, iconsSet }: SideBarProps<T>) => {
  return (
    <Box className={className}>
      <IconsSet
        box={iconsSet.box}
        buttons={iconsSet.buttons}
        showDividers={false}
      />
    </Box>
  );
};

export default SideBar;
