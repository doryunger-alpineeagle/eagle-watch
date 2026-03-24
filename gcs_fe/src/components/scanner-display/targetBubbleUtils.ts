export const isTargetBubbleModeSimple = (
  isScanningMarker: boolean | undefined,
): boolean => {
  return isScanningMarker === true;
};

export const isTargetBubbleModeHeuristic = (
  drawnCells: Set<string>,
  numCellsX: number,
  numCellsY: number,
): boolean => {
  const beamPixelCount = drawnCells.size;

  const TARGET_BUBBLE_MIN_PIXELS = 32;
  const TARGET_BUBBLE_MAX_PIXELS = 49;

  let isTargetMode =
    beamPixelCount < TARGET_BUBBLE_MIN_PIXELS ||
    beamPixelCount > TARGET_BUBBLE_MAX_PIXELS;

  if (
    !isTargetMode &&
    beamPixelCount >= TARGET_BUBBLE_MIN_PIXELS &&
    beamPixelCount <= TARGET_BUBBLE_MAX_PIXELS
  ) {
    const cellPositions = Array.from(drawnCells).map((cell) => {
      const [x, y] = cell.split(",").map(Number);
      return { x, y };
    });

    if (cellPositions.length > 0) {
      const minX = Math.min(...cellPositions.map((p) => p.x));
      const maxX = Math.max(...cellPositions.map((p) => p.x));
      const minY = Math.min(...cellPositions.map((p) => p.y));
      const maxY = Math.max(...cellPositions.map((p) => p.y));

      const width = maxX - minX + 1;
      const height = maxY - minY + 1;
      const boundingBoxArea = width * height;
      const aspectRatio = width > 0 ? height / width : 1;
      const compactness = beamPixelCount / boundingBoxArea;

      const totalCells = numCellsX * numCellsY;
      const coveragePercentage = (beamPixelCount / totalCells) * 100;

      const isRoughlySquare = aspectRatio >= 0.7 && aspectRatio <= 1.4;

      const cellSet = new Set(cellPositions.map((p) => `${p.x},${p.y}`));

      const isContinuous = (() => {
        if (cellPositions.length === 0) return false;

        const visited = new Set<string>();
        const queue: Array<{ x: number; y: number }> = [cellPositions[0]];
        visited.add(`${cellPositions[0].x},${cellPositions[0].y}`);

        while (queue.length > 0) {
          const current = queue.shift()!;
          const neighbors = [
            { x: current.x - 1, y: current.y },
            { x: current.x + 1, y: current.y },
            { x: current.x, y: current.y - 1 },
            { x: current.x, y: current.y + 1 },
          ];

          neighbors.forEach((neighbor) => {
            const key = `${neighbor.x},${neighbor.y}`;
            if (cellSet.has(key) && !visited.has(key)) {
              visited.add(key);
              queue.push(neighbor);
            }
          });
        }

        return visited.size === cellPositions.length;
      })();

      const hasNoHoles = (() => {
        if (boundingBoxArea === 0) return true;

        const filledRatio = beamPixelCount / boundingBoxArea;
        const expectedMinRatio = 0.5;

        if (filledRatio < expectedMinRatio) return false;

        let internalEmptyCells = 0;
        for (let x = minX + 1; x < maxX; x++) {
          for (let y = minY + 1; y < maxY; y++) {
            const key = `${x},${y}`;
            if (!cellSet.has(key)) {
              const hasNeighborAbove = cellSet.has(`${x},${y - 1}`);
              const hasNeighborBelow = cellSet.has(`${x},${y + 1}`);
              const hasNeighborLeft = cellSet.has(`${x - 1},${y}`);
              const hasNeighborRight = cellSet.has(`${x + 1},${y}`);

              if (
                hasNeighborAbove &&
                hasNeighborBelow &&
                hasNeighborLeft &&
                hasNeighborRight
              ) {
                internalEmptyCells++;
              }
            }
          }
        }

        const holeRatio = internalEmptyCells / boundingBoxArea;
        return holeRatio < 0.1;
      })();

      const pixelsPerRow = new Map<number, number>();
      const pixelsPerCol = new Map<number, number>();

      cellPositions.forEach((pos) => {
        pixelsPerRow.set(pos.y, (pixelsPerRow.get(pos.y) || 0) + 1);
        pixelsPerCol.set(pos.x, (pixelsPerCol.get(pos.x) || 0) + 1);
      });

      const analyzeStepPattern = (
        sortedKeys: number[],
        counts: Map<number, number>,
        isColumn: boolean,
      ) => {
        if (sortedKeys.length < 3)
          return { edgeSteps: 0, middleSteps: 0, totalTransitions: 0 };

        let edgeSteps = 0;
        let middleSteps = 0;
        const totalTransitions = sortedKeys.length - 1;

        for (let i = 1; i < sortedKeys.length; i++) {
          const prevKey = sortedKeys[i - 1];
          const currKey = sortedKeys[i];
          const prevCount = counts.get(prevKey) || 0;
          const currCount = counts.get(currKey) || 0;
          const heightDiff = Math.abs(currCount - prevCount);
          const maxHeight = Math.max(prevCount, currCount);

          const isLargeStep =
            heightDiff >= 3 ||
            (heightDiff > 2 && heightDiff >= maxHeight * 0.4);

          if (isLargeStep) {
            const isAtEdge = isColumn
              ? prevKey === minX ||
                prevKey === maxX ||
                currKey === minX ||
                currKey === maxX
              : prevKey === minY ||
                prevKey === maxY ||
                currKey === minY ||
                currKey === maxY;

            if (isAtEdge) {
              edgeSteps++;
            } else {
              middleSteps++;
            }
          }
        }

        return { edgeSteps, middleSteps, totalTransitions };
      };

      const sortedColKeys = Array.from(pixelsPerCol.keys()).sort(
        (a, b) => a - b,
      );
      const sortedRowKeys = Array.from(pixelsPerRow.keys()).sort(
        (a, b) => a - b,
      );

      const colStepAnalysis = analyzeStepPattern(
        sortedColKeys,
        pixelsPerCol,
        true,
      );
      const rowStepAnalysis = analyzeStepPattern(
        sortedRowKeys,
        pixelsPerRow,
        false,
      );

      const totalEdgeSteps =
        colStepAnalysis.edgeSteps + rowStepAnalysis.edgeSteps;
      const totalMiddleSteps =
        colStepAnalysis.middleSteps + rowStepAnalysis.middleSteps;
      const totalStepTransitions =
        colStepAnalysis.totalTransitions + rowStepAnalysis.totalTransitions;

      const stepDistributionRatio =
        totalMiddleSteps > 0
          ? totalEdgeSteps / totalMiddleSteps
          : totalEdgeSteps > 0
            ? 10
            : 0;

      const hasStepPatternAtEdges =
        totalEdgeSteps > 0 && stepDistributionRatio > 1.5;
      const hasStepPatternInMiddle =
        totalMiddleSteps > 0 && stepDistributionRatio < 1.0;

      const hasTaperingPattern = (() => {
        if (sortedRowKeys.length < 3) return false;

        const rowWidths = sortedRowKeys.map((y) => pixelsPerRow.get(y) || 0);
        const firstThird = Math.floor(rowWidths.length / 3);
        const lastThird = rowWidths.length - Math.floor(rowWidths.length / 3);

        const bottomWidth =
          rowWidths.slice(0, firstThird).reduce((a, b) => a + b, 0) /
          firstThird;
        const middleWidth =
          rowWidths.slice(firstThird, lastThird).reduce((a, b) => a + b, 0) /
          (lastThird - firstThird);
        const topWidth =
          rowWidths.slice(lastThird).reduce((a, b) => a + b, 0) /
          (rowWidths.length - lastThird);

        const isTaperingDown =
          bottomWidth > middleWidth &&
          middleWidth > topWidth &&
          bottomWidth > topWidth * 1.2;
        const isTaperingUp =
          topWidth > middleWidth &&
          middleWidth > bottomWidth &&
          topWidth > bottomWidth * 1.2;

        if (isTaperingDown || isTaperingUp) return true;

        if (sortedColKeys.length < 3) return false;

        const colHeights = sortedColKeys.map((x) => pixelsPerCol.get(x) || 0);
        const firstThirdCol = Math.floor(colHeights.length / 3);
        const lastThirdCol =
          colHeights.length - Math.floor(colHeights.length / 3);

        const leftHeight =
          colHeights.slice(0, firstThirdCol).reduce((a, b) => a + b, 0) /
          firstThirdCol;
        const middleHeight =
          colHeights
            .slice(firstThirdCol, lastThirdCol)
            .reduce((a, b) => a + b, 0) /
          (lastThirdCol - firstThirdCol);
        const rightHeight =
          colHeights.slice(lastThirdCol).reduce((a, b) => a + b, 0) /
          (colHeights.length - lastThirdCol);

        const isTaperingLeft =
          leftHeight > middleHeight &&
          middleHeight > rightHeight &&
          leftHeight > rightHeight * 1.2;
        const isTaperingRight =
          rightHeight > middleHeight &&
          middleHeight > leftHeight &&
          rightHeight > leftHeight * 1.2;

        if (isTaperingLeft || isTaperingRight) return true;

        const maxHeight = Math.max(...colHeights);
        const avgHeight =
          colHeights.reduce((a, b) => a + b, 0) / colHeights.length;
        const hasPeakPattern =
          maxHeight > avgHeight * 1.3 &&
          colHeights.some((h, i) => {
            if (i === 0 || i === colHeights.length - 1) return false;
            return (
              h > colHeights[i - 1] &&
              h > colHeights[i + 1] &&
              h >= maxHeight * 0.8
            );
          });

        return hasPeakPattern;
      })();

      const hasSymmetricalShape = (() => {
        if (sortedColKeys.length < 3) return false;

        const colHeights = sortedColKeys.map((x) => pixelsPerCol.get(x) || 0);
        const centerIndex = Math.floor(colHeights.length / 2);
        const isOdd = colHeights.length % 2 === 1;

        let symmetryScore = 0;
        const pairsToCheck = isOdd ? centerIndex : centerIndex;

        for (let i = 0; i < pairsToCheck; i++) {
          const leftIndex = centerIndex - 1 - i;
          const rightIndex = isOdd ? centerIndex + 1 + i : centerIndex + i;

          if (leftIndex >= 0 && rightIndex < colHeights.length) {
            const leftHeight = colHeights[leftIndex];
            const rightHeight = colHeights[rightIndex];
            const diff = Math.abs(leftHeight - rightHeight);
            const avg = (leftHeight + rightHeight) / 2;

            if (avg > 0) {
              const similarity = 1 - diff / avg;
              symmetryScore += similarity;
            }
          }
        }

        const avgSymmetry = pairsToCheck > 0 ? symmetryScore / pairsToCheck : 0;
        return avgSymmetry >= 0.7;
      })();

      const hasConcentratedDistribution = (() => {
        const rowWidths = Array.from(pixelsPerRow.values());
        const colHeights = Array.from(pixelsPerCol.values());

        if (rowWidths.length === 0 || colHeights.length === 0) return false;

        const maxRowWidth = Math.max(...rowWidths);
        const maxColHeight = Math.max(...colHeights);
        const avgRowWidth =
          rowWidths.reduce((a, b) => a + b, 0) / rowWidths.length;
        const avgColHeight =
          colHeights.reduce((a, b) => a + b, 0) / colHeights.length;

        const rowConcentration =
          avgRowWidth > 0 ? maxRowWidth / avgRowWidth : 0;
        const colConcentration =
          avgColHeight > 0 ? maxColHeight / avgColHeight : 0;

        if (rowConcentration >= 1.5 || colConcentration >= 1.5) return true;

        const sortedColHeights = Array.from(colHeights).sort((a, b) => b - a);
        const topThird = Math.ceil(sortedColHeights.length / 3);
        const topThirdAvg =
          sortedColHeights.slice(0, topThird).reduce((a, b) => a + b, 0) /
          topThird;
        const bottomThirdAvg =
          sortedColHeights.slice(-topThird).reduce((a, b) => a + b, 0) /
          topThird;

        return topThirdAvg > bottomThirdAvg * 1.4;
      })();

      const shapeComplexity = (() => {
        let complexity = 0;

        const rowWidths = Array.from(pixelsPerRow.values());
        const colHeights = Array.from(pixelsPerCol.values());

        const checkIrregularity = (values: number[]) => {
          if (values.length < 3) return 0;
          let irregularity = 0;
          for (let i = 1; i < values.length - 1; i++) {
            const prev = values[i - 1];
            const curr = values[i];
            const next = values[i + 1];

            if ((curr > prev && curr > next) || (curr < prev && curr < next)) {
              irregularity++;
            }
          }
          return irregularity / (values.length - 2);
        };

        complexity += checkIrregularity(rowWidths);
        complexity += checkIrregularity(colHeights);

        let indentations = 0;
        for (let x = minX + 1; x < maxX; x++) {
          const leftCount = pixelsPerCol.get(x - 1) || 0;
          const currCount = pixelsPerCol.get(x) || 0;
          const rightCount = pixelsPerCol.get(x + 1) || 0;

          if (
            currCount < leftCount &&
            currCount < rightCount &&
            currCount < Math.max(leftCount, rightCount) * 0.7
          ) {
            indentations++;
          }
        }

        complexity += indentations / width;

        return complexity;
      })();

      const isNarrowWidth = width <= numCellsX * 0.5;
      const isNarrowHeight = height <= numCellsY * 0.5;
      const hasLowCoverage = coveragePercentage < 30;
      const hasHighCompactness = compactness >= 0.3;

      const isSimpleGeometricShape = shapeComplexity < 0.3;
      const isModeratelySimpleShape =
        shapeComplexity < 0.5 &&
        hasLowCoverage &&
        (isNarrowWidth || (isNarrowHeight && hasTaperingPattern));

      const isContinuousShape = isContinuous && hasNoHoles;

      const isTooElongated =
        aspectRatio < 0.5 || (aspectRatio > 2.5 && !hasTaperingPattern);
      const isTooLarge =
        (width > numCellsX * 0.8 || height > numCellsY * 0.8) &&
        !(isNarrowWidth && hasTaperingPattern);
      const isTooUniform = compactness > 0.95 && (width > 8 || height > 8);
      const isLinearPattern =
        (width === 1 && height > 3) || (height === 1 && width > 3);
      const isComplexShape = shapeComplexity >= 0.5;
      const isVeryComplexShape = shapeComplexity >= 0.7;
      const isWideHorizontalSpread = width > numCellsX * 0.6;
      const hasStepsThroughout =
        hasStepPatternInMiddle &&
        totalMiddleSteps / totalStepTransitions > 0.25;

      const isAngularPattern =
        hasStepsThroughout ||
        (isVeryComplexShape && !hasLowCoverage) ||
        (isWideHorizontalSpread && !isModeratelySimpleShape && !hasLowCoverage);

      const isTooWideForTargetBubble =
        !isNarrowWidth && shapeComplexity >= 0.5 && !hasTaperingPattern;
      const isTooComplexForTargetBubble =
        shapeComplexity >= 0.7 && !hasTaperingPattern && !hasSymmetricalShape;
      const isWideWithoutTapering =
        !isNarrowWidth && !hasTaperingPattern && !isRoughlySquare;

      const isFalsePositive =
        isTooElongated ||
        isTooLarge ||
        isTooUniform ||
        isLinearPattern ||
        isAngularPattern ||
        isTooWideForTargetBubble ||
        isTooComplexForTargetBubble ||
        isWideWithoutTapering;

      const hasTargetBubbleCharacteristics =
        (hasLowCoverage &&
          isNarrowWidth &&
          (isSimpleGeometricShape || isModeratelySimpleShape) &&
          (hasHighCompactness || compactness >= 0.2)) ||
        (hasLowCoverage &&
          isNarrowWidth &&
          isRoughlySquare &&
          (isSimpleGeometricShape || isModeratelySimpleShape) &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          isNarrowWidth &&
          isRoughlySquare &&
          !isComplexShape &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          hasTaperingPattern &&
          (hasSymmetricalShape || hasConcentratedDistribution) &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          hasTaperingPattern &&
          hasStepPatternAtEdges &&
          !hasStepPatternInMiddle) ||
        (hasLowCoverage &&
          hasTaperingPattern &&
          isModeratelySimpleShape &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          isNarrowWidth &&
          hasStepPatternAtEdges &&
          !hasStepPatternInMiddle &&
          hasSymmetricalShape &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          isNarrowWidth &&
          hasConcentratedDistribution &&
          hasSymmetricalShape &&
          compactness >= 0.2) ||
        (hasLowCoverage &&
          isNarrowWidth &&
          isComplexShape &&
          !isVeryComplexShape &&
          compactness >= 0.25 &&
          (hasStepPatternAtEdges ||
            (isRoughlySquare && isModeratelySimpleShape) ||
            hasTaperingPattern ||
            hasConcentratedDistribution)) ||
        (hasStepPatternAtEdges &&
          !hasStepPatternInMiddle &&
          isNarrowWidth &&
          (isSimpleGeometricShape ||
            isModeratelySimpleShape ||
            (isComplexShape && hasLowCoverage && compactness >= 0.25)));

      isTargetMode =
        (hasTargetBubbleCharacteristics || isContinuousShape) &&
        !isFalsePositive;
    }
  }

  return isTargetMode;
};
