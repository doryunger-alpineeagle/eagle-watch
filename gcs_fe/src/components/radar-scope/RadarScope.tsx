import React, { useMemo } from "react";

interface Beam {
  azimuth_deg: number;
  elevation_deg: number;
  start_alt?: number;
  end_alt?: number;
}

interface RadarScopeProps {
  beams: Beam[];
  minAzimuth?: number;
  maxAzimuth?: number;
  minElevation?: number;
  maxElevation?: number;
  dronePitch?: number; // Drone pitch angle in degrees
  droneRoll?: number; // Drone roll angle in degrees
  targetAzimuth?: number;
  targetElevation?: number;
  currentBeamIndex?: number;
  width?: number;
  height?: number;
}

export const RadarScope: React.FC<RadarScopeProps> = ({
  beams,
  minAzimuth = -60,
  maxAzimuth = 60,
  minElevation = -40,
  maxElevation = 40,
  dronePitch = 0,
  droneRoll = 0,
  targetAzimuth,
  targetElevation,
  currentBeamIndex,
  width = 600,
  height = 500,
}) => {
  const padding = 60;

  // Scale functions
  const azRange = maxAzimuth - minAzimuth;
  const elRange = maxElevation - minElevation;

  // Invert azimuth: negative (right/starboard) should be on right side
  const xScale = (az: number) =>
    padding + ((maxAzimuth - az) / azRange) * (width - 2 * padding);

  const yScale = (el: number) =>
    padding + ((maxElevation - el) / elRange) * (height - 2 * padding);

  // Get beam color
  const getBeamColor = (beam: Beam, index: number) => {
    // Current beam (bright blue)
    if (index === currentBeamIndex) {
      return "#0066FF";
    }

    // Target beam (red) - if target is defined and close to this beam
    if (targetAzimuth !== undefined && targetElevation !== undefined) {
      const azDiff = Math.abs(beam.azimuth_deg - targetAzimuth);
      const elDiff = Math.abs(beam.elevation_deg - targetElevation);
      if (azDiff < 3 && elDiff < 3) {
        return "#FF0000";
      }
    }

    // Below horizon (green) - use drone attitude to calculate actual horizon
    // The horizon elevation depends on BOTH pitch and roll at this azimuth
    // Horizon equation: horizon_el = -pitch * cos(azimuth) - roll * sin(azimuth)
    const azimuthRad = (beam.azimuth_deg * Math.PI) / 180;
    const horizonElevation =
      -dronePitch * Math.cos(azimuthRad) - droneRoll * Math.sin(azimuthRad);

    // Primary check: beam elevation relative to actual horizon at this azimuth
    const isBelowHorizon = beam.elevation_deg < horizonElevation;

    // Secondary check: altitude data confirms ground contact
    let hasGroundContact = false;
    if (beam.start_alt !== undefined && beam.end_alt !== undefined) {
      const altitudeDrop = beam.start_alt - beam.end_alt;
      // Significant altitude drop or low end altitude indicates ground
      hasGroundContact = altitudeDrop > 20 || beam.end_alt < 50;
    }

    // Mark as green if below horizon OR confirmed ground contact
    if (isBelowHorizon || hasGroundContact) {
      return "#00FF00"; // Green for below horizon / ground contact
    }

    // Default (light blue)
    return "#61B9FF";
  };

  // Memoize grid pattern
  const gridPatternSize = useMemo(() => {
    return {
      width: xScale(10) - xScale(0),
      height: yScale(0) - yScale(10),
    };
  }, []);

  return (
    <div
      style={{
        background: "#1a1a1a",
        padding: "15px",
        borderRadius: "8px",
        display: "flex",
        flexDirection: "column",
        width: "fit-content",
      }}
    >
      <svg
        width={width}
        height={height}
        style={{ background: "#0a0a0a", display: "block" }}
      >
        {/* Grid pattern */}
        <defs>
          <pattern
            id="radar-grid"
            width={gridPatternSize.width}
            height={gridPatternSize.height}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${gridPatternSize.width} 0 L 0 0 0 ${gridPatternSize.height}`}
              fill="none"
              stroke="#333"
              strokeWidth="0.5"
            />
          </pattern>
        </defs>

        {/* Background grid */}
        <rect
          x={padding}
          y={padding}
          width={width - 2 * padding}
          height={height - 2 * padding}
          fill="url(#radar-grid)"
        />

        {/* Dynamic horizon line based on drone pitch AND roll */}
        {(dronePitch !== 0 || droneRoll !== 0) &&
          (() => {
            // Calculate horizon elevation at left and right edges
            const leftAzRad = (minAzimuth * Math.PI) / 180;
            const rightAzRad = (maxAzimuth * Math.PI) / 180;
            const horizonLeft =
              -dronePitch * Math.cos(leftAzRad) -
              droneRoll * Math.sin(leftAzRad);
            const horizonRight =
              -dronePitch * Math.cos(rightAzRad) -
              droneRoll * Math.sin(rightAzRad);

            return (
              <line
                x1={xScale(minAzimuth)}
                y1={yScale(horizonLeft)}
                x2={xScale(maxAzimuth)}
                y2={yScale(horizonRight)}
                stroke="#00FF00"
                strokeWidth="1.5"
                strokeDasharray="4,4"
                opacity="0.6"
              />
            );
          })()}

        {/* Center vertical line (azimuth = 0) */}
        <line
          x1={xScale(0)}
          y1={yScale(minElevation)}
          x2={xScale(0)}
          y2={yScale(maxElevation)}
          stroke="#555"
          strokeWidth="1"
          strokeDasharray="2,2"
        />

        {/* FOV boundary box */}
        <rect
          x={xScale(minAzimuth)}
          y={yScale(maxElevation)}
          width={xScale(maxAzimuth) - xScale(minAzimuth)}
          height={yScale(minElevation) - yScale(maxElevation)}
          fill="none"
          stroke="#666"
          strokeWidth="2"
        />

        {/* Target crosshair (if defined) */}
        {targetAzimuth !== undefined && targetElevation !== undefined && (
          <g>
            <circle
              cx={xScale(targetAzimuth)}
              cy={yScale(targetElevation)}
              r="8"
              fill="none"
              stroke="#FF0000"
              strokeWidth="2"
            />
            <line
              x1={xScale(targetAzimuth) - 12}
              y1={yScale(targetElevation)}
              x2={xScale(targetAzimuth) + 12}
              y2={yScale(targetElevation)}
              stroke="#FF0000"
              strokeWidth="2"
            />
            <line
              x1={xScale(targetAzimuth)}
              y1={yScale(targetElevation) - 12}
              x2={xScale(targetAzimuth)}
              y2={yScale(targetElevation) + 12}
              stroke="#FF0000"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Plot beams */}
        {beams.map((beam, i) => {
          const color = getBeamColor(beam, i);
          const isCurrent = i === currentBeamIndex;

          return (
            <circle
              key={i}
              cx={xScale(beam.azimuth_deg)}
              cy={yScale(beam.elevation_deg)}
              r={isCurrent ? 4 : 2.5}
              fill={color}
              opacity={isCurrent ? 1.0 : 0.7}
              stroke={isCurrent ? "#FFF" : "none"}
              strokeWidth={isCurrent ? 1 : 0}
            >
              <title>{`Az: ${beam.azimuth_deg}°, El: ${beam.elevation_deg}°`}</title>
            </circle>
          );
        })}

        {/* Axis labels */}
        <text
          x={width / 2}
          y={height - 10}
          textAnchor="middle"
          fill="#AAA"
          fontSize="14"
          fontFamily="monospace"
        >
          Azimuth (degrees)
        </text>

        <text
          x={15}
          y={height / 2}
          textAnchor="middle"
          fill="#AAA"
          fontSize="14"
          fontFamily="monospace"
          transform={`rotate(-90, 15, ${height / 2})`}
        >
          Elevation (degrees)
        </text>

        {/* Tick marks and labels - Azimuth */}
        {Array.from(
          { length: Math.floor((maxAzimuth - minAzimuth) / 10) + 1 },
          (_, i) => minAzimuth + i * 10,
        ).map((az) => (
          <g key={`az-${az}`}>
            <line
              x1={xScale(az)}
              y1={yScale(minElevation)}
              x2={xScale(az)}
              y2={yScale(minElevation) + 5}
              stroke="#AAA"
              strokeWidth="1"
            />
            <text
              x={xScale(az)}
              y={yScale(minElevation) + 18}
              textAnchor="middle"
              fill="#AAA"
              fontSize="11"
              fontFamily="monospace"
            >
              {az}°
            </text>
          </g>
        ))}

        {/* Tick marks and labels - Elevation */}
        {Array.from(
          { length: Math.floor((maxElevation - minElevation) / 10) + 1 },
          (_, i) => minElevation + i * 10,
        ).map((el) => (
          <g key={`el-${el}`}>
            <line
              x1={xScale(minAzimuth) - 5}
              y1={yScale(el)}
              x2={xScale(minAzimuth)}
              y2={yScale(el)}
              stroke="#AAA"
              strokeWidth="1"
            />
            <text
              x={xScale(minAzimuth) - 10}
              y={yScale(el) + 4}
              textAnchor="end"
              fill="#AAA"
              fontSize="11"
              fontFamily="monospace"
            >
              {el}°
            </text>
          </g>
        ))}
      </svg>

      {/* Legend - moved outside SVG, below the diagram */}
      <div
        style={{
          marginTop: "10px",
          padding: "10px",
          background: "#0a0a0a",
          borderRadius: "4px",
          border: "1px solid #666",
          display: "flex",
          flexWrap: "wrap",
          gap: "15px",
          fontSize: "11px",
          color: "#AAA",
          fontFamily: "monospace",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: "#61B9FF",
            }}
          />
          <span>Scheduled</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: "#00FF00",
            }}
          />
          <span>Ground contact</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: "#FF0000",
            }}
          />
          <span>On target</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <div
            style={{
              width: "10px",
              height: "10px",
              borderRadius: "50%",
              background: "#0066FF",
              border: "1px solid #FFF",
            }}
          />
          <span>Current</span>
        </div>
      </div>

      {/* Info panel */}
      <div
        style={{
          marginTop: "10px",
          color: "#AAA",
          fontSize: "12px",
          fontFamily: "monospace",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "15px",
          }}
        >
          <span>
            FOV: {minAzimuth}° to {maxAzimuth}° Az, {minElevation}° to{" "}
            {maxElevation}° El
          </span>
          <span>Beams: {beams.length}</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "15px",
            marginTop: "5px",
            fontSize: "11px",
            opacity: 0.8,
          }}
        >
          <span>Pitch: {dronePitch.toFixed(1)}°</span>
          <span>Roll: {droneRoll.toFixed(1)}°</span>
          <span>Horizon: {(-dronePitch).toFixed(1)}° El</span>
        </div>
      </div>
    </div>
  );
};
