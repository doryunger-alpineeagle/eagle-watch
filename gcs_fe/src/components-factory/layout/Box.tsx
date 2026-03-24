import React from "react";

export interface BoxProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  straightEdges?: boolean;
}

const Box: React.FC<BoxProps> = ({
  children,
  className,
  onClick,
  straightEdges = false,
  ...rest
}) => {
  return (
    <div
      className={`${straightEdges ? "rounded-none" : "rounded-xl"} shadow-md transition-standard ${className}`}
      onClick={onClick}
      {...rest}
    >
      {children}
    </div>
  );
};

export default Box;
