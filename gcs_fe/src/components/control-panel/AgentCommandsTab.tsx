import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useSelector } from "react-redux";
import store, { RootState } from "../../store";
import ComponentFactory from "../../components-factory/utils/ComponentsFactory";
import { checkAgentsStatus } from "../agents-status-menu/utils/agentStatusHelpers";
import { AgentWithStatus } from "../agents-status-menu/utils/types";
import {
  createRTLButtonConfig,
  handleRTLCommand as handleRTL,
} from "../agents-status-menu/utils/rtlControlHelpers";
import "./AgentCommandsTab.css";

interface AgentCommandsTabProps {
  agentId: string;
}

interface CommandGroup {
  id: string;
  label: string;
  commands: Command[];
}

interface Command {
  id: string;
  label: string;
  commandType: string;
  color: string;
  isDisabled?: (agent: AgentWithStatus) => boolean;
  getLabel?: (agent: AgentWithStatus) => string;
}

const AgentCommandsTab: React.FC<AgentCommandsTabProps> = ({ agentId }) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    new Set(["emergency"]),
  );
  const [sentRTLCommands, setSentRTLCommands] = useState<Set<string>>(
    new Set(),
  );

  const agentType = store.getState().appData.appState.agentType as string;
  const activeAgents = useSelector(
    (state: RootState) => state.swarmData.activeNodes,
  ) as string[];
  const agentsData = useSelector(
    (state: RootState) => state.swarmData.agentsData,
  );

  useEffect(() => {
    if (sentRTLCommands.size > 0) {
      const newSentCommands = new Set(sentRTLCommands);
      let hasChanges = false;

      sentRTLCommands.forEach((id) => {
        const agent = agentsData[id];
        if (agent && typeof agent === "object" && !Array.isArray(agent)) {
          const rtlCommandState = (agent as Record<string, unknown>)
            .rtl_command_state as string;
          const altitude =
            (
              (agent as Record<string, unknown>).global_position as {
                alt?: number;
              }
            )?.alt || 0;

          if (
            (rtlCommandState === "landed" && altitude > 5.0) ||
            rtlCommandState === "failed"
          ) {
            newSentCommands.delete(id);
            hasChanges = true;
          }
        }
      });

      if (hasChanges) {
        setSentRTLCommands(newSentCommands);
      }
    }
  }, [sentRTLCommands, agentsData]);

  const handleRTLCommand = useCallback((id: string) => {
    handleRTL(id, setSentRTLCommands);
  }, []);

  const agent = useMemo(() => {
    const agentData = agentsData[agentId];
    const rtlCommandState =
      agentData && typeof agentData === "object" && !Array.isArray(agentData)
        ? (agentData as Record<string, unknown>).rtl_command_state
        : undefined;
    const globalPosition =
      agentData && typeof agentData === "object" && !Array.isArray(agentData)
        ? (agentData as Record<string, unknown>).global_position
        : undefined;
    const isActive =
      checkAgentsStatus(agentId, activeAgents, agentType, false) === "ACTIVE";

    return {
      rtl_command_state: rtlCommandState,
      global_position: globalPosition,
      name: agentId,
      _isActive: isActive,
    } as AgentWithStatus;
  }, [agentId, agentsData, activeAgents, agentType]);

  const rtlButtonConfig = useMemo(() => {
    return createRTLButtonConfig(agent, sentRTLCommands, handleRTLCommand);
  }, [agent, sentRTLCommands, handleRTLCommand]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(groupId)) {
        newSet.delete(groupId);
      } else {
        newSet.add(groupId);
      }
      return newSet;
    });
  };

  const commandGroups: CommandGroup[] = useMemo(
    () => [
      {
        id: "emergency",
        label: "EMERGENCY",
        commands: [
          {
            id: "returnToLaunch",
            label: "RETURN TO LAUNCH",
            commandType: "returnToLaunch",
            color: "bg-red-600",
          },
        ],
      },
    ],
    [],
  );

  return (
    <div className="agent-commands-tab-container">
      {commandGroups.map((group) => {
        const isExpanded = expandedGroups.has(group.id);
        return (
          <div key={group.id} className="agent-commands-group">
            <button
              onClick={() => toggleGroup(group.id)}
              className="agent-commands-group-header"
            >
              <span className="agent-commands-group-label">{group.label}</span>
              <span className="agent-commands-group-arrow">
                {isExpanded ? "▼" : "▶"}
              </span>
            </button>
            {isExpanded && (
              <div className="agent-commands-group-content">
                {group.commands.map((command) => {
                  if (command.commandType === "returnToLaunch") {
                    return (
                      <div key={command.id} className="agent-command-item">
                        <ComponentFactory
                          type="button"
                          props={rtlButtonConfig}
                        />
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default React.memo(AgentCommandsTab);
