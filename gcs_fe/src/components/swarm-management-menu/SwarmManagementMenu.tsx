import React, { useMemo, useState, useEffect } from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../store";
import { useDispatch } from "react-redux";
import {
  addAgentRemoval,
  addAgentAddition,
  removeAgentRemoval,
  removeAgentAddition,
  updateAgentRemovalStatus,
  updateAgentAdditionStatus,
} from "../../store/agentManagementSlice";
import { manageDataCommands } from "../../services/commands/manageDataCommands";
import { SwarmAgentCell, IconHoldButton } from "./components";

export interface SwarmManagementMenuProps {
  title: string;
}

export const SwarmManagementMenu: React.FC<SwarmManagementMenuProps> =
  React.memo(
    ({ title }) => {
      const dispatch = useDispatch();
      const swarmAgents = useSelector(
        (state: RootState) => state.swarmData.swarmAgents,
      );
      const discoverableAgents = useSelector(
        (state: RootState) => state.swarmData.discoverableAgents,
      );
      const activeAgents = useSelector(
        (state: RootState) => state.swarmData.activeNodes,
      );
      const agentType = useSelector(
        (state: RootState) => state.appData.appState.agentType as string,
      );
      const agentsRemoval = useSelector(
        (state: RootState) => state.agentManagement.agentsRemoval,
      );
      const agentsAddition = useSelector(
        (state: RootState) => state.agentManagement.agentsAddition,
      );

      const [removalTimeouts, setRemovalTimeouts] = useState<
        Record<string, NodeJS.Timeout>
      >({});

      const currentSwarmAgentsData = useMemo(() => {
        return swarmAgents
          .map((agent) => {
            return {
              agentName: agent,
              agentId: agent,
            };
          })
          .sort((a, b) => a.agentName.localeCompare(b.agentName));
      }, [swarmAgents]);

      const swarmModificationsData = useMemo(() => {
        const agentsInSwarm = discoverableAgents
          .filter((agent) => swarmAgents.includes(agent))
          .map((agent) => ({
            agentName: agent,
            agentId: agent,
            isPendingAddition: false,
            isInSwarm: true,
          }))
          .sort((a, b) => a.agentName.localeCompare(b.agentName));

        const agentsNotInSwarm = discoverableAgents
          .filter((agent) => !swarmAgents.includes(agent))
          .map((agent) => ({
            agentName: agent,
            agentId: agent,
            isPendingAddition: false,
            isInSwarm: false,
          }))
          .sort((a, b) => a.agentName.localeCompare(b.agentName));

        const pendingAdditions = Object.keys(agentsAddition)
          .filter((agentId) => agentsAddition[agentId]?.status === "pending")
          .filter((agentId) => !discoverableAgents.includes(agentId))
          .map((agentId) => ({
            agentName: agentId,
            agentId: agentId,
            isPendingAddition: true,
            isInSwarm: false,
          }));

        return {
          inSwarm: agentsInSwarm,
          notInSwarm: [...agentsNotInSwarm, ...pendingAdditions].sort((a, b) =>
            a.agentName.localeCompare(b.agentName),
          ),
        };
      }, [discoverableAgents, swarmAgents, agentsAddition]);

      const hasPendingOperations = useMemo(() => {
        const hasPendingRemovals = Object.values(agentsRemoval).some(
          (operation) => operation.status === "pending",
        );
        const hasPendingAdditions = Object.values(agentsAddition).some(
          (operation) => operation.status === "pending",
        );
        return hasPendingRemovals || hasPendingAdditions;
      }, [agentsRemoval, agentsAddition]);

      const handleRemoveAgent = (agentId: string) => {
        dispatch(addAgentRemoval(agentId));

        const currentAgents = swarmAgents.filter((agent) => agent !== agentId);

        manageDataCommands.updateData(["agent_names"], currentAgents);

        const timeout = setTimeout(() => {
          dispatch(removeAgentRemoval(agentId));
          setRemovalTimeouts((prev) => {
            const newTimeouts = { ...prev };
            delete newTimeouts[agentId];
            return newTimeouts;
          });
        }, 15000);

        setRemovalTimeouts((prev) => ({
          ...prev,
          [agentId]: timeout,
        }));
      };

      const handleAddAgent = (agentId: string) => {
        dispatch(addAgentAddition(agentId));

        const currentAgents = [...swarmAgents, agentId];

        manageDataCommands.updateData(["agent_names"], currentAgents);

        setTimeout(() => {
          dispatch(removeAgentAddition(agentId));
        }, 15000);
      };

      useEffect(() => {
        return () => {
          Object.values(removalTimeouts).forEach((timeout) => {
            clearTimeout(timeout);
          });
        };
      }, [removalTimeouts]);

      useEffect(() => {
        Object.keys(agentsRemoval).forEach((agentId) => {
          const operation = agentsRemoval[agentId];
          if (operation && operation.status === "pending") {
            if (!swarmAgents.includes(agentId)) {
              dispatch(
                updateAgentRemovalStatus({ agentId, status: "completed" }),
              );
              if (removalTimeouts[agentId]) {
                clearTimeout(removalTimeouts[agentId]);
                setRemovalTimeouts((prev) => {
                  const newTimeouts = { ...prev };
                  delete newTimeouts[agentId];
                  return newTimeouts;
                });
              }
            }
          }
        });
      }, [swarmAgents, agentsRemoval, removalTimeouts, dispatch]);

      useEffect(() => {
        Object.keys(agentsAddition).forEach((agentId) => {
          const operation = agentsAddition[agentId];
          if (operation && operation.status === "pending") {
            if (swarmAgents.includes(agentId)) {
              dispatch(
                updateAgentAdditionStatus({ agentId, status: "completed" }),
              );
            }
          }
        });
      }, [swarmAgents, agentsAddition, dispatch]);

      return (
        <div className="default-box-layout start min-h-[300px]">
          {title && (
            <div className="relative left-[6px] text-[24px] font-roboto font-bold text-textPrimary mb-[22px]">
              {title}
            </div>
          )}

          <div className="flex flex-col gap-1">
            <div className="font-roboto text-[16px] text-textPrimary font-bold tracking-widest mb-1">
              CURRENT SWARM AGENTS
            </div>
            <div className="flex flex-row gap-1 justify-start items-start">
              {currentSwarmAgentsData.length > 0 ? (
                currentSwarmAgentsData.map((data) => {
                  if (!data) return null;

                  return (
                    <SwarmAgentCell
                      key={data.agentId}
                      agentId={data.agentId}
                      agentName={data.agentName}
                      agentType={agentType}
                      activeAgents={activeAgents}
                      isRemovalPending={false}
                      isAdditionPending={false}
                    />
                  );
                })
              ) : (
                <div className="font-roboto text-[14px] text-primaryText text-center">
                  NO SWARM AGENTS AVAILABLE
                </div>
              )}
            </div>
            <div className="font-roboto text-[16px] text-textPrimary font-bold tracking-widest mb-1">
              SWARM MODIFICATIONS
            </div>
            <div className="flex flex-row gap-1 justify-start items-start">
              {swarmModificationsData.inSwarm.map((data) => {
                if (!data) return null;

                const isRemovalPending =
                  agentsRemoval[data.agentId]?.status === "pending";
                const isAdditionPending =
                  agentsAddition[data.agentId]?.status === "pending";
                const canRemove = currentSwarmAgentsData.length > 1;

                return (
                  <div
                    key={data.agentId}
                    className="flex flex-col gap-0 items-center"
                  >
                    <SwarmAgentCell
                      agentId={data.agentId}
                      agentName={data.agentName}
                      agentType={agentType}
                      activeAgents={activeAgents}
                      isRemovalPending={isRemovalPending}
                      isAdditionPending={isAdditionPending}
                      isPendingAddition={data.isPendingAddition}
                    />
                    <IconHoldButton
                      type="remove"
                      agentId={data.agentId}
                      onAction={handleRemoveAgent}
                      disabled={!canRemove || hasPendingOperations}
                    />
                  </div>
                );
              })}

              {swarmModificationsData.notInSwarm.map((data) => {
                if (!data) return null;

                const isRemovalPending =
                  agentsRemoval[data.agentId]?.status === "pending";
                const isAdditionPending =
                  agentsAddition[data.agentId]?.status === "pending";

                return (
                  <div
                    key={data.agentId}
                    className="flex flex-col gap-0 items-center"
                  >
                    <SwarmAgentCell
                      agentId={data.agentId}
                      agentName={data.agentName}
                      agentType={agentType}
                      activeAgents={activeAgents}
                      isRemovalPending={isRemovalPending}
                      isAdditionPending={isAdditionPending}
                      isPendingAddition={data.isPendingAddition}
                    />
                    <IconHoldButton
                      type="add"
                      agentId={data.agentId}
                      onAction={handleAddAgent}
                      disabled={hasPendingOperations}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    },
    (prevProps, nextProps) => {
      return prevProps.title === nextProps.title;
    },
  );

SwarmManagementMenu.displayName = "SwarmManagementMenu";

SwarmManagementMenu.propTypes = {
  title: PropTypes.string.isRequired,
};

export default SwarmManagementMenu;
