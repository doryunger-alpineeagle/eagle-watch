import React, { useState } from "react";
import Box from "../layout/Box";
import MenuItem, { MenuItemProps } from "./MenuItem";
import Grid, { GridProps } from "./Grid";

export interface MenuProps {
  className?: string;
  title: string;
  items: MenuItemProps[] | GridProps[];
}

const Menu: React.FC<MenuProps> = ({ items, className, title }) => {
  const [activeTab, setActiveTab] = useState<number | null>(0);

  return (
    <Box className={className}>
      <div className="relative left-[6px] text-[24px] font-roboto font-bold text-textPrimary mb-[22px]">
        {title}
      </div>
      {items.map((item, index) => {
        if (item.type === "grid") {
          return <Grid key={index} {...(item as GridProps)} />;
        }
        return (
          <MenuItem
            key={index}
            {...(item as MenuItemProps)}
            isActive={activeTab === index}
            onClick={() => setActiveTab(index)}
          />
        );
      })}
    </Box>
  );
};

export default Menu;
