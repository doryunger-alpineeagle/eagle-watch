import React, { useMemo } from "react";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { GridListProps } from "../../components-factory/layout/GridList";
import { batteryIcon } from "../map/map-utils/svgCreator";

interface FilteredBatteryMenuProps {
  agentId: string;
  agentsData: Record<string, unknown>;
}

const FilteredBatteryMenu: React.FC<FilteredBatteryMenuProps> = ({
  agentId,
  agentsData,
}) => {
  const agentData = useMemo(() => {
    return agentsData[agentId] as Record<string, unknown> | undefined;
  }, [agentsData, agentId]);

  const batteryData = useMemo(() => {
    if (!agentData) return null;

    const soc = agentData.soc;
    const hasBatteryData =
      soc &&
      typeof soc === "object" &&
      "percentage" in soc &&
      typeof (soc as { percentage: number }).percentage === "number";

    let percentage = 0;
    let batteryIconSvg = "";
    let batteryClassName = "";

    if (hasBatteryData) {
      const socData = soc as { percentage: number };
      percentage = socData.percentage * 100;

      batteryClassName =
        percentage > 10 && percentage < 20
          ? "bg-weakBatteryBackground"
          : percentage < 10
            ? "bg-criticalBatteryBackground"
            : "";
    }

    batteryIconSvg = batteryIcon(
      hasBatteryData ? percentage : 0,
      "#FDFDFD",
      24,
      24,
    );

    return {
      percentage,
      batteryIcon: batteryIconSvg,
      batteryClassName,
      hasBatteryData,
    };
  }, [agentData]);

  if (!batteryData) {
    return (
      <div className="flex items-start justify-center h-full pt-[2%]">
        <span className="text-white font-roboto text-[0.75rem]">
          NO AVAILABLE DATA
        </span>
      </div>
    );
  }

  const batteryGrid = useMemo(
    () => ({
      rows: 1,
      columns: 1,
      className: "gap-y-2 centered-single-column",
      cells: [
        {
          cellsItems: [
            {
              title: batteryData.hasBatteryData
                ? `${batteryData.percentage.toFixed(0)}%`
                : "N/A",
              titleClassName: `font-roboto text-[0.75rem] text-textPrimary font-bold tracking-widest ${batteryData.batteryClassName}`,
              icon: batteryData.batteryIcon,
              isSvg: true,
              iconClassName: "w-[1.5rem] h-[1.5rem]",
              className: `battery-status-cell ${!batteryData.hasBatteryData ? "battery-no-data" : ""}`,
            },
          ],
        },
      ],
    }),
    [batteryData],
  );

  return (
    <div className="w-full h-full pl-[0.125rem] pr-[0.125rem]">
      <ComponentFactory
        type="gridList"
        props={
          {
            type: "grid",
            divider: "bg-white h-[0.0625rem] w-[17.5rem] mx-auto my-2",
            grids: [batteryGrid],
          } as GridListProps
        }
      />
    </div>
  );
};

export default FilteredBatteryMenu;
