import { useEffect, useRef, useState } from "react";

interface BeamsEndpoints {
  properties?: { timestamp?: number };
}

interface AgentData {
  beams_endpoints?: BeamsEndpoints;
}

const BEAMS_TIMEOUT_MS = 5000;

export const useBeamsDataTracking = (
  swarmAgents: string[],
  agentsData: Record<string, unknown>,
): Set<string> => {
  const [agentsWithBeams, setAgentsWithBeams] = useState<Set<string>>(
    new Set(),
  );
  const beamsTimeoutsRef = useRef<Record<string, NodeJS.Timeout>>({});

  useEffect(() => {
    const currentTime = Date.now();

    swarmAgents.forEach((agentId) => {
      const agentData = agentsData[agentId] as AgentData | undefined;

      const beamsEndpoints = agentData?.beams_endpoints;
      const hasBeamsData =
        beamsEndpoints && beamsEndpoints.properties?.timestamp !== undefined;

      if (hasBeamsData && beamsEndpoints.properties?.timestamp) {
        const timestamp = beamsEndpoints.properties.timestamp * 1000;
        const age = currentTime - timestamp;

        if (age < BEAMS_TIMEOUT_MS) {
          setAgentsWithBeams((prev) => {
            const newSet = new Set(prev);
            newSet.add(agentId);
            return newSet;
          });

          if (beamsTimeoutsRef.current[agentId]) {
            clearTimeout(beamsTimeoutsRef.current[agentId]);
          }

          beamsTimeoutsRef.current[agentId] = setTimeout(() => {
            setAgentsWithBeams((prev) => {
              const newSet = new Set(prev);
              newSet.delete(agentId);
              return newSet;
            });
            delete beamsTimeoutsRef.current[agentId];
          }, BEAMS_TIMEOUT_MS - age);
        } else {
          setAgentsWithBeams((prev) => {
            const newSet = new Set(prev);
            newSet.delete(agentId);
            return newSet;
          });
          if (beamsTimeoutsRef.current[agentId]) {
            clearTimeout(beamsTimeoutsRef.current[agentId]);
            delete beamsTimeoutsRef.current[agentId];
          }
        }
      } else {
        setAgentsWithBeams((prev) => {
          const newSet = new Set(prev);
          newSet.delete(agentId);
          return newSet;
        });
        if (beamsTimeoutsRef.current[agentId]) {
          clearTimeout(beamsTimeoutsRef.current[agentId]);
          delete beamsTimeoutsRef.current[agentId];
        }
      }
    });

    return () => {
      Object.values(beamsTimeoutsRef.current).forEach((timeout) => {
        clearTimeout(timeout);
      });
      beamsTimeoutsRef.current = {};
    };
  }, [agentsData, swarmAgents]);

  return agentsWithBeams;
};
