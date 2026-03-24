import React, { useState, useRef, useEffect } from "react";

interface CircularSliderProps {
  radius: number;
  strokeWidth: number;
  startAngle: number | undefined;
  endAngle: number | undefined;
}

const CircularSlider: React.FC<CircularSliderProps> = ({
  radius,
  strokeWidth,
  startAngle,
  endAngle,
}) => {
  const [currentStartAngle, setCurrentStartAngle] = useState(startAngle ?? 0);
  const [currentEndAngle, setCurrentEndAngle] = useState(endAngle ?? 0);
  const circleRef = useRef<SVGCircleElement>(null);
  const degrees = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

  const polarToCartesian = (angle: number, r: number) => {
    const radians = (angle - 90) * (Math.PI / 180.0);
    return {
      x: radius + r * Math.cos(radians),
      y: radius + r * Math.sin(radians),
    };
  };

  useEffect(() => {
    if (startAngle === undefined) startAngle = 0;
    if (endAngle === undefined) endAngle = 0;
    if (
      (startAngle !== undefined && startAngle !== currentStartAngle) ||
      (endAngle !== undefined && endAngle !== currentEndAngle)
    ) {
      if (startAngle > 360) startAngle = 360;
      if (endAngle > 360) endAngle = 360;
      if (startAngle < 0) startAngle = 0;
      if (endAngle < 0) endAngle = 0;
      setCurrentStartAngle(startAngle);
      setCurrentEndAngle(endAngle);
    }
  }, [startAngle, endAngle]);

  const innerRadius = radius - 20;
  const buttonsRadius = radius - 21;
  let start = polarToCartesian(currentStartAngle, innerRadius);
  let end = polarToCartesian(currentEndAngle, innerRadius);
  if (
    currentStartAngle - currentEndAngle <= 180 &&
    currentStartAngle - currentEndAngle >= 0
  ) {
    start = polarToCartesian(currentEndAngle, innerRadius);
    end = polarToCartesian(currentStartAngle, innerRadius);
  }
  const buttonStat = polarToCartesian(currentStartAngle, buttonsRadius);
  const buttonEnd = polarToCartesian(currentEndAngle, buttonsRadius);

  return (
    <svg width={radius * 2} height={radius * 2}>
      <circle
        ref={circleRef}
        cx={radius}
        cy={radius}
        r={innerRadius}
        stroke="black"
        strokeWidth="26"
        fill="black"
      />
      <path
        d={`M ${start.x} ${start.y} A ${innerRadius} ${innerRadius} 0 ${currentEndAngle - currentStartAngle <= 180 ? "0" : "1"} 1 ${end.x} ${end.y}`}
        stroke="#7087FF"
        strokeWidth={strokeWidth}
        fill="none"
      />
      {degrees.map((deg) => {
        const x = radius + innerRadius * Math.cos((deg - 90) * (Math.PI / 180));
        const y = radius + innerRadius * Math.sin((deg - 90) * (Math.PI / 180));
        const isMajor = deg % 90 === 0;
        return (
          <text
            key={deg}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={isMajor ? "white" : "#B1B1B1"}
            fontSize="15"
          >
            °
          </text>
        );
      })}
      <circle
        cx={buttonStat.x}
        cy={buttonStat.y}
        r="12"
        fill="#282828"
        stroke="white"
        strokeWidth="1"
      />
      <circle
        cx={buttonEnd.x}
        cy={buttonEnd.y}
        r="12"
        fill="#282828"
        stroke="white"
        strokeWidth="1"
      />
    </svg>
  );
};

export default CircularSlider;
