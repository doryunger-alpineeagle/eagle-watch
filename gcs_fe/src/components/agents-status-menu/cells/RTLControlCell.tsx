import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { useSelector } from "react-redux";
import { RootState } from "../../../store";
import ComponentFactory from "../../../components-factory/utils/ComponentsFactory";
import { createRTLButtonConfig } from "../utils/rtlControlHelpers";
import { AgentWithStatus } from "../utils/types";
import { checkAgentsStatus } from "../utils/agentStatusHelpers";

interface RTLControlCellProps {
  agentId: string;
  agentType: string;
  sentRTLCommands: Set<string>;
  handleRTLCommand: (agentId: string) => void;
}

const RTLControlCell: React.FC<RTLControlCellProps> = React.memo(
  ({ agentId, agentType, sentRTLCommands, handleRTLCommand }) => {
    const rtlCommandState = useSelector((state: RootState) => {
      const agent = state.swarmData.agentsData[agentId];
      if (agent && typeof agent === "object" && !Array.isArray(agent)) {
        const agentObj = agent as Record<string, unknown>;
        return agentObj.rtl_command_state;
      }
      return undefined;
    });
    const globalPosition = useSelector((state: RootState) => {
      const agent = state.swarmData.agentsData[agentId];
      if (agent && typeof agent === "object" && !Array.isArray(agent)) {
        const agentObj = agent as Record<string, unknown>;
        return agentObj.global_position;
      }
      return undefined;
    });
    const activeAgents = useSelector(
      (state: RootState) => state.swarmData.activeNodes,
    );

    const buttonConfig = useMemo(() => {
      const isActive =
        checkAgentsStatus(agentId, activeAgents, agentType, false) === "ACTIVE";
      const agent = {
        rtl_command_state: rtlCommandState,
        global_position: globalPosition,
        name: agentId,
        _isActive: isActive,
      } as AgentWithStatus;

      return createRTLButtonConfig(agent, sentRTLCommands, handleRTLCommand);
    }, [
      rtlCommandState,
      globalPosition,
      agentId,
      activeAgents,
      agentType,
      sentRTLCommands,
      handleRTLCommand,
    ]);

    if (!buttonConfig) return null;

    return <ComponentFactory type="button" props={buttonConfig} />;
  },
  (prevProps, nextProps) => {
    return (
      prevProps.agentId === nextProps.agentId &&
      prevProps.agentType === nextProps.agentType &&
      prevProps.sentRTLCommands === nextProps.sentRTLCommands &&
      prevProps.handleRTLCommand === nextProps.handleRTLCommand
    );
  },
);

RTLControlCell.displayName = "RTLControlCell";
RTLControlCell.propTypes = {
  agentId: PropTypes.string.isRequired,
  agentType: PropTypes.string.isRequired,
  sentRTLCommands: PropTypes.instanceOf(Set).isRequired as PropTypes.Validator<
    Set<string>
  >,
  handleRTLCommand: PropTypes.func.isRequired,
};

export default RTLControlCell;
