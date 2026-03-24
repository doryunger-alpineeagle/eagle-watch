import React from "react";
import Cell, { CellProps } from "./Cell";

export interface GridProps {
  type: string;
  cells: CellProps[];
  rows: number;
  columns: number;
  className?: string;
}

const Grid: React.FC<GridProps> = ({
  type,
  cells,
  rows,
  columns,
  className,
}) => {
  const grid: CellProps[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: CellProps[] = [];
    for (let c = 0; c < columns; c++) {
      const idx = r * columns + c;
      row.push(cells[idx] || null);
    }
    grid.push(row);
  }

  const hasCustomWidths = cells.some((cell) => cell.style?.width);
  const gridTemplateColumns = hasCustomWidths
    ? cells
        .map((cell) => {
          const cellWidth = cell.style?.width;
          if (cellWidth === "auto" || cellWidth === "fit-content") {
            return "auto";
          }
          if (cellWidth === "1fr") {
            return "1fr";
          }
          return cellWidth || "1fr";
        })
        .join(" ")
    : `repeat(${columns}, 1fr)`;

  return (
    <div
      className={`grid grid-cols-${columns} grid-rows-${rows} ${className || ""}`}
      style={{
        display: "grid",
        gridTemplateColumns,
        gridTemplateRows: "auto",
        width: "100%",
        minWidth: "0",
        gap: "0.75rem",
      }}
    >
      {type &&
        grid.flat().map((cell, idx) => (
          <div key={idx} className="grid-cell" style={cell?.style}>
            <Cell {...cell} />
          </div>
        ))}
    </div>
  );
};

export default Grid;
