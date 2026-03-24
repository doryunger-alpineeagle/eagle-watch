import React from "react";
import CircularSlider from "../../components-factory/input/CircularSlider";
import { useSelector } from "react-redux";
import { NestedStoreObject } from "../../store/appDataSlice";
import { RootState } from "../../store";

const Compass: React.FC = () => {
  const directions = { 0: "N", 90: "E", 180: "S", 270: "W" };
  const degrees = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  const missionDetails = useSelector(
    (state: RootState) =>
      state.appData.appState.missionDetails as NestedStoreObject,
  );
  return (
    <div
      style={{
        position: "relative",
        width: "305px",
        height: "310px",
        borderRadius: "50%",
        left: "7%",
        marginBottom: "15px",
        marginTop: "15px",
        marginRight: "15px",
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 100 100">
        {Object.entries(directions).map(([deg, dir]) => {
          const x = 51 + 47 * Math.cos((Number(deg) - 90) * (Math.PI / 180));
          const y = 51 + 47 * Math.sin((Number(deg) - 90) * (Math.PI / 180));
          return (
            <text
              key={deg}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="white"
              fontSize="6"
            >
              {dir}
            </text>
          );
        })}
        <circle cx="50" cy="50" r="42" fill="#282828" />
        <circle cx="50" cy="50" r="35" fill="#282828" />
        {ticks.map((deg) => {
          const x1 = 50 + 40 * Math.cos((deg - 90) * (Math.PI / 180));
          const y1 = 50 + 40 * Math.sin((deg - 90) * (Math.PI / 180));
          const x2 =
            50 +
            (deg % 30 === 0 ? 36 : 38) * Math.cos((deg - 90) * (Math.PI / 180));
          const y2 =
            50 +
            (deg % 30 === 0 ? 36 : 38) * Math.sin((deg - 90) * (Math.PI / 180));
          return (
            <line
              key={deg}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={deg % 90 === 0 ? "white" : "#B1B1B1"}
              strokeWidth={deg % 30 === 0 ? 0.5 : 0.2}
            />
          );
        })}

        {degrees.map((deg) => {
          const x = 50 + 30 * Math.cos((deg - 90) * (Math.PI / 180));
          const y = 50 + 30 * Math.sin((deg - 90) * (Math.PI / 180));
          const isMajor = deg % 90 === 0;
          return (
            <text
              key={deg}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={isMajor ? "white" : "#B1B1B1"}
              fontSize="3.8"
              transform={`rotate(${deg}, ${x}, ${y})`}
            >
              {deg}
            </text>
          );
        })}
      </svg>
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
        }}
      >
        <CircularSlider
          radius={90}
          strokeWidth={26}
          startAngle={
            missionDetails.startAngle !== null &&
            missionDetails.startAngle !== undefined
              ? parseInt(missionDetails.startAngle as string)
              : undefined
          }
          endAngle={
            missionDetails.endAngle !== null &&
            missionDetails.endAngle !== undefined
              ? parseInt(missionDetails.endAngle as string)
              : undefined
          }
        />
        <img
          src="img/ellipse.png"
          alt="compass"
          style={{
            width: "115px",
            height: "115px",
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
          }}
        />
      </div>
    </div>
  );
};

export default Compass;
