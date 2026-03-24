import React from "react";

interface SpinnerProps {
  size?: number;
  color?: string;
  borderWidth?: number;
}

export const Spinner: React.FC<SpinnerProps> = ({
  size = 35,
  color = "#788194FF",
  borderWidth = 2,
}) => {
  return (
    <div
      className="animate-spin rounded-full"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        border: `${borderWidth}px solid rgba(229, 231, 235, 0.3)`,
        borderTop: `${borderWidth}px solid ${color}`,
      }}
    />
  );
};

export default Spinner;
