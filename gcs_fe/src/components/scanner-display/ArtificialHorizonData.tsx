import React, { useEffect, useRef } from "react";
import {
  isTargetBubbleModeSimple,
  isTargetBubbleModeHeuristic,
} from "./targetBubbleUtils";

const USE_HEURISTIC_TARGET_BUBBLE_DETECTION = false;

interface Beam {
  azimuth_deg: number;
  elevation_deg: number;
  start_alt?: number;
  end_alt?: number;
}

interface ArtificialHorizonDataProps {
  beams: Beam[];
  pitch: number;
  roll: number;
  minAzimuth?: number;
  maxAzimuth?: number;
  minElevation?: number;
  maxElevation?: number;
  isTargetBubbleMode?: boolean;
}

const ArtificialHorizonData: React.FC<ArtificialHorizonDataProps> = ({
  beams,
  pitch,
  roll,
  minAzimuth = -60,
  maxAzimuth = 60,
  minElevation = -40,
  maxElevation = 40,
  isTargetBubbleMode = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const cellSize = 2.5;
  const canvasWidth = 60;
  const canvasHeight = 60;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const determineFullRange = () => {
      if (minAzimuth !== undefined && maxAzimuth !== undefined) {
        return {
          fullMinAzimuth: minAzimuth,
          fullMaxAzimuth: maxAzimuth,
          fullMinElevation: minElevation,
          fullMaxElevation: maxElevation,
        };
      }

      if (!beams || beams.length === 0) {
        return {
          fullMinAzimuth: -60,
          fullMaxAzimuth: 60,
          fullMinElevation: -40,
          fullMaxElevation: 40,
        };
      }

      const azimuths = beams.map((b) => b.azimuth_deg);
      const elevations = beams.map((b) => b.elevation_deg);

      const maxAzimuthAbs = Math.max(...azimuths.map(Math.abs));
      const maxElevationAbs = Math.max(...elevations.map(Math.abs));

      return {
        fullMinAzimuth: -maxAzimuthAbs,
        fullMaxAzimuth: maxAzimuthAbs,
        fullMinElevation: -maxElevationAbs,
        fullMaxElevation: maxElevationAbs,
      };
    };

    const fullRange = determineFullRange();

    const rollFactor = 0.05;
    const pitchFactor = 0.5;
    const numCellsX = Math.floor(canvasWidth / cellSize);
    const numCellsY = Math.floor(canvasHeight / cellSize);

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = canvasWidth;
    tempCanvas.height = canvasHeight;
    const tempCtx = tempCanvas.getContext("2d");
    if (!tempCtx) return;

    tempCtx.clearRect(0, 0, canvasWidth, canvasHeight);

    const beamsByColor: { orange: typeof beams; red: typeof beams } = {
      orange: [],
      red: [],
    };

    beams.forEach((beam) => {
      const azimuthRad = (beam.azimuth_deg * Math.PI) / 180;
      const horizonElevation =
        -pitch * pitchFactor * Math.cos(azimuthRad) -
        roll * rollFactor * Math.sin(azimuthRad);

      let hasGroundContact = false;
      if (beam.start_alt !== undefined && beam.end_alt !== undefined) {
        const altitudeDrop = beam.start_alt - beam.end_alt;
        hasGroundContact = altitudeDrop > 20 || beam.end_alt < 50;
      }

      const isBelowHorizon =
        hasGroundContact || beam.elevation_deg < horizonElevation;

      if (isBelowHorizon) {
        beamsByColor.orange.push(beam);
      } else {
        beamsByColor.red.push(beam);
      }
    });

    const beamsToRender = [...beamsByColor.orange, ...beamsByColor.red];

    beamsToRender.forEach((beam) => {
      const azimuthRange = fullRange.fullMaxAzimuth - fullRange.fullMinAzimuth;
      const normalizedAzimuth =
        (beam.azimuth_deg - fullRange.fullMinAzimuth) / azimuthRange;
      let cellX = Math.round((1 - normalizedAzimuth) * (numCellsX - 1));

      const elevationRange =
        fullRange.fullMaxElevation - fullRange.fullMinElevation;
      const normalizedElevation =
        (beam.elevation_deg - fullRange.fullMinElevation) / elevationRange;
      let cellY = Math.round((1 - normalizedElevation) * (numCellsY - 1));

      if (cellX >= 0 && cellX < numCellsX && cellY >= 0 && cellY < numCellsY) {
        if (cellX % 2 === 0) cellX = cellX - 1 < 0 ? cellX + 1 : cellX - 1;
        if (cellY % 2 === 0) cellY = cellY - 1 < 0 ? cellY + 1 : cellY - 1;

        tempCtx.fillStyle = "#FF0000";
        tempCtx.fillRect(
          cellX * cellSize,
          cellY * cellSize,
          cellSize,
          cellSize,
        );
      }
    });

    const imageData = tempCtx.getImageData(0, 0, canvasWidth, canvasHeight);
    const drawnCells = new Set<string>();

    for (let cellX = 0; cellX < numCellsX; cellX++) {
      for (let cellY = 0; cellY < numCellsY; cellY++) {
        const x = cellX * cellSize;
        const y = cellY * cellSize;
        let hasBeamPixel = false;

        for (
          let px = Math.floor(x);
          px < Math.floor(x + cellSize) && px < canvasWidth;
          px++
        ) {
          for (
            let py = Math.floor(y);
            py < Math.floor(y + cellSize) && py < canvasHeight;
            py++
          ) {
            const index = (py * canvasWidth + px) * 4;
            if (
              imageData.data[index] > 0 ||
              imageData.data[index + 1] > 0 ||
              imageData.data[index + 2] > 0
            ) {
              hasBeamPixel = true;
              break;
            }
          }
          if (hasBeamPixel) break;
        }

        if (hasBeamPixel) {
          drawnCells.add(`${cellX},${cellY}`);
        }
      }
    }

    let isTargetMode: boolean;

    if (USE_HEURISTIC_TARGET_BUBBLE_DETECTION) {
      isTargetMode = isTargetBubbleModeHeuristic(
        drawnCells,
        numCellsX,
        numCellsY,
      );
    } else {
      isTargetMode = isTargetBubbleModeSimple(isTargetBubbleMode);
    }

    if (!isTargetMode && drawnCells.size > 0) {
      const beamCellPositions = Array.from(drawnCells).map((cell) => {
        const [x, y] = cell.split(",").map(Number);
        return { x, y };
      });

      const beamMinX = Math.min(...beamCellPositions.map((p) => p.x));
      const beamMaxX = Math.max(...beamCellPositions.map((p) => p.x));
      const beamMinY = Math.min(...beamCellPositions.map((p) => p.y));

      for (let cellX = beamMinX; cellX <= beamMaxX; cellX += 2) {
        for (let cellY = beamMinY; cellY < numCellsY; cellY += 2) {
          const normalizedX = cellX / (numCellsX - 1);
          const normalizedY = 1 - cellY / (numCellsY - 1);

          const azimuth =
            fullRange.fullMaxAzimuth -
            normalizedX * (fullRange.fullMaxAzimuth - fullRange.fullMinAzimuth);
          const elevation =
            fullRange.fullMinElevation +
            normalizedY *
              (fullRange.fullMaxElevation - fullRange.fullMinElevation);

          const azimuthRad = (azimuth * Math.PI) / 180;
          const horizonElevation =
            -pitch * pitchFactor * Math.cos(azimuthRad) -
            roll * rollFactor * Math.sin(azimuthRad);

          if (elevation < horizonElevation) {
            ctx.fillStyle = "#53AC53FF";
            ctx.fillRect(
              cellX * cellSize,
              cellY * cellSize,
              cellSize,
              cellSize,
            );
          }
        }
      }
    }

    beamsToRender.forEach((beam) => {
      let color: string;

      if (isTargetMode) {
        color = "#FF0000";
      } else {
        const azimuthRad = (beam.azimuth_deg * Math.PI) / 180;
        const horizonElevation =
          -pitch * pitchFactor * Math.cos(azimuthRad) -
          roll * rollFactor * Math.sin(azimuthRad);

        let hasGroundContact = false;
        if (beam.start_alt !== undefined && beam.end_alt !== undefined) {
          const altitudeDrop = beam.start_alt - beam.end_alt;
          hasGroundContact = altitudeDrop > 20 || beam.end_alt < 50;
        }

        const isBelowHorizon =
          hasGroundContact || beam.elevation_deg < horizonElevation;
        color = isBelowHorizon ? "#FFA500" : "#FF0000";
      }

      const azimuthRange = fullRange.fullMaxAzimuth - fullRange.fullMinAzimuth;
      const normalizedAzimuth =
        (beam.azimuth_deg - fullRange.fullMinAzimuth) / azimuthRange;
      let cellX = Math.round((1 - normalizedAzimuth) * (numCellsX - 1));

      const elevationRange =
        fullRange.fullMaxElevation - fullRange.fullMinElevation;
      const normalizedElevation =
        (beam.elevation_deg - fullRange.fullMinElevation) / elevationRange;
      let cellY = Math.round((1 - normalizedElevation) * (numCellsY - 1));

      if (cellX >= 0 && cellX < numCellsX && cellY >= 0 && cellY < numCellsY) {
        if (cellX % 2 === 0) cellX = cellX - 1 < 0 ? cellX + 1 : cellX - 1;
        if (cellY % 2 === 0) cellY = cellY - 1 < 0 ? cellY + 1 : cellY - 1;

        ctx.fillStyle = color;
        ctx.fillRect(cellX * cellSize, cellY * cellSize, cellSize, cellSize);
      }
    });
  }, [
    beams,
    pitch,
    roll,
    minAzimuth,
    maxAzimuth,
    minElevation,
    maxElevation,
    canvasWidth,
    canvasHeight,
    cellSize,
    isTargetBubbleMode,
  ]);

  return (
    <div className="absolute bottom-0 left-0 w-40 bg-transparent p-2 rounded z-10 flex flex-col">
      <div className="font-roboto font-bold text-lg text-white text-center break-words whitespace-normal pr-3.5 pt-2.5">
        ARTIFICIAL HORIZON
      </div>
      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        className="w-[90%] h-[120px] bg-transparent"
        style={{
          imageRendering: "pixelated",
          border: "2px solid #00aaff",
          boxShadow: "0 0 8px rgba(229, 231, 235, 0.8)",
        }}
      />
    </div>
  );
};

export default ArtificialHorizonData;
