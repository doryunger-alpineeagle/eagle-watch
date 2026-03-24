export const formatTimeAgo = (lastSeenTime: number): string => {
  const secondsAgo = Math.floor((Date.now() - lastSeenTime) / 1000) + 10;
  if (secondsAgo < 60) return `${secondsAgo}s ago`;
  if (secondsAgo < 3600) return `${Math.floor(secondsAgo / 60)}m ago`;
  return `${Math.floor(secondsAgo / 3600)}h ago`;
};

export const findStrongestSignalNode = (
  silvusNodesData: Record<string, unknown>,
): { nodeData: unknown; signalPercentage: number } | null => {
  if (!silvusNodesData || Object.keys(silvusNodesData).length === 0) {
    return null;
  }

  let strongestSignal = 0;
  let bestNodeData: unknown = null;

  Object.values(silvusNodesData).forEach((nodeData) => {
    if (
      nodeData &&
      typeof nodeData === "object" &&
      "signal_strength" in nodeData
    ) {
      const signalStrength = (nodeData as { signal_strength?: unknown })
        .signal_strength;
      if (signalStrength && typeof signalStrength === "object") {
        const signalValues = Object.values(signalStrength).filter(
          (val): val is number => typeof val === "number",
        );
        if (signalValues.length > 0) {
          const maxSignal = Math.max(...signalValues);
          const percentage = Math.min(
            100,
            Math.max(0, ((maxSignal + 100) / 60) * 100),
          );
          if (percentage > strongestSignal) {
            strongestSignal = percentage;
            bestNodeData = nodeData;
          }
        }
      }
    }
  });

  return bestNodeData
    ? { nodeData: bestNodeData, signalPercentage: strongestSignal }
    : null;
};
