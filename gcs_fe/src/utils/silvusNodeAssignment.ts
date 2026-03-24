import { SilvusNodeData } from "../types";

export type SilvusNodeMapping = Record<string, string>;

let cachedNodeMapping: SilvusNodeMapping | null | undefined = undefined;

function getSilvusNodeMapping(): SilvusNodeMapping | null {
  if (cachedNodeMapping !== undefined) {
    return cachedNodeMapping;
  }

  const silvusNodesEnv = process.env.REACT_APP_SILVUS_NODES;
  if (!silvusNodesEnv || String(silvusNodesEnv).trim() === "") {
    cachedNodeMapping = null;
    return null;
  }

  try {
    const parsed =
      typeof silvusNodesEnv === "string"
        ? JSON.parse(silvusNodesEnv)
        : silvusNodesEnv;

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      Object.keys(parsed).length > 0
    ) {
      cachedNodeMapping = parsed as SilvusNodeMapping;
      return cachedNodeMapping;
    }
  } catch {
    cachedNodeMapping = null;
    return null;
  }

  cachedNodeMapping = null;
  return null;
}

const AGENT_INDEX_REGEX = /^uav(\d+)$/i;

function getDefaultNodeLabelForAgent(agentId: string): string | null {
  const match = agentId.match(AGENT_INDEX_REGEX);
  if (!match) return null;
  return "SE" + match[1];
}

function findNodeByLabel(
  nodeLabel: string,
  silvusNodesData: Record<string, SilvusNodeData>,
): SilvusNodeData | null {
  for (const nodeData of Object.values(silvusNodesData)) {
    if (nodeData.node_label === nodeLabel) {
      return nodeData;
    }
  }
  return null;
}

export function getAssignedNodeForAgent(
  agentId: string,
  silvusNodesData: Record<string, SilvusNodeData>,
): SilvusNodeData | null {
  const manualMapping = getSilvusNodeMapping();
  const assignedNodeName =
    manualMapping && manualMapping[agentId]
      ? manualMapping[agentId]
      : getDefaultNodeLabelForAgent(agentId);

  if (!assignedNodeName) {
    return null;
  }

  return findNodeByLabel(assignedNodeName, silvusNodesData);
}

export function findNodeByDistance(
  agentHomeDistance: number | null,
  silvusNodesData: Record<string, SilvusNodeData>,
): SilvusNodeData | null {
  const silvusNodes = Object.values(silvusNodesData);

  if (silvusNodes.length === 0) {
    return null;
  }

  let closestNode = null;
  let smallestDifference = Infinity;

  for (const node of silvusNodes) {
    if (node.stale) continue;

    if (agentHomeDistance !== null) {
      const difference = Math.abs(node.distance - agentHomeDistance);
      if (difference < smallestDifference) {
        smallestDifference = difference;
        closestNode = node;
      }
    } else {
      if (!closestNode) {
        closestNode = node;
      }
    }
  }

  return closestNode;
}

export function getNodeForAgent(
  agentId: string,
  agentHomeDistance: number | null,
  silvusNodesData: Record<string, SilvusNodeData>,
): SilvusNodeData | null {
  const assignedNode = getAssignedNodeForAgent(agentId, silvusNodesData);
  if (assignedNode && !assignedNode.stale) {
    return assignedNode;
  }

  return findNodeByDistance(agentHomeDistance, silvusNodesData);
}
