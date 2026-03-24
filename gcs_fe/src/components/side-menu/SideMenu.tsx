import React from "react";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";

interface SideMenuProps {
  isVisible: boolean;
}

const SideMenu: React.FC<SideMenuProps> = ({ isVisible }) => {
  if (!isVisible) return null;

  return (
    <div className="side-menu bg-sideMenuBackground">
      <div className="h-full p-5">
        <ComponentFactory
          type="gridList"
          props={{
            type: "grid",
            grids: [
              {
                rows: 1,
                columns: 1,
                cells: [
                  {
                    cellsItems: [
                      {
                        title: "No alerts at this time.",
                        titleClassName:
                          "text-textSecondary font-roboto text-[16px]",
                      },
                    ],
                  },
                ],
              },
            ],
          }}
        />
      </div>
    </div>
  );
};

export default SideMenu;
