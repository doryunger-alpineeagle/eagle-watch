import React from "react";
import Grid, { GridProps } from "./Grid";

export interface GridListProps {
  type: string;
  grids: Omit<GridProps, "type">[];
  divider?: string;
}

const GridList: React.FC<GridListProps> = ({ type, grids, divider }) => {
  return (
    <div>
      {type &&
        grids.map((gridProps, index) => (
          <React.Fragment key={index}>
            <Grid type={type} {...gridProps} />
            {divider && index < grids.length - 1 && <div className={divider} />}
          </React.Fragment>
        ))}
    </div>
  );
};

export default GridList;
