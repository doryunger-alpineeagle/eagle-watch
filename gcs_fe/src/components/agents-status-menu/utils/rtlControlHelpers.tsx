import { agentCommands } from "../../../services/commands/agentCommands";
import { AgentWithStatus } from "./types";

export const getRTLButtonState = (
  agent: AgentWithStatus,
  sentRTLCommands: Set<string>,
) => {
  const rtlCommandState = agent?.rtl_command_state as string;
  const hgl = (agent?.global_position as { hgl?: number })?.hgl || 0;
  const isActive = agent._isActive;
  const agentId = agent?.name as string;
  const commandSent = sentRTLCommands.has(agentId);

  const isDisabled =
    !isActive ||
    commandSent ||
    rtlCommandState === "pending" ||
    rtlCommandState === "returning" ||
    rtlCommandState === "landed" ||
    hgl < 20;

  let label = "RETURN TO LAUNCH";
  if (commandSent && rtlCommandState !== "returning") {
    label = "PENDING";
  } else if (rtlCommandState === "returning") {
    label = "RETURNING";
  } else if (rtlCommandState === "landed") {
    label = "LANDED";
  }

  const baseClasses =
    "w-full h-[1.875rem] rounded-lg mt-[15px] px-[7px] transition-all duration-200 font-roboto font-bold text-sm text-white flex items-center justify-center";

  let className = `${baseClasses} bg-red-600 hover:bg-red-700 cursor-pointer`;

  if (isDisabled) {
    if (commandSent && rtlCommandState !== "returning") {
      className = `${baseClasses} bg-gray-500 cursor-not-allowed`;
    } else if (rtlCommandState === "returning") {
      className = `${baseClasses} bg-orange-600 cursor-not-allowed`;
    } else if (rtlCommandState === "landed") {
      className = `${baseClasses} bg-green-600  cursor-not-allowed`;
    } else if (hgl < 20) {
      className = `${baseClasses} bg-red-800  cursor-not-allowed`;
    } else {
      className = `${baseClasses} bg-gray-500  cursor-not-allowed`;
    }
  }

  return { label, className, isDisabled };
};

export const createRTLButtonConfig = (
  agent: AgentWithStatus,
  sentRTLCommands: Set<string>,
  handleRTLCommand: (agentId: string) => void,
) => {
  const defaultBorderStyle = {
    borderRadius: "0.5rem",
    top: "-3px",
    left: "-3px",
    width: "calc(100% + 6px)",
    height: "calc(100% + 6px)",
  };

  const buttonState = getRTLButtonState(agent, sentRTLCommands);
  const agentId = agent.name as string;

  return {
    label: buttonState.label,
    onClick: () => {
      const currentButtonState = getRTLButtonState(agent, sentRTLCommands);
      if (currentButtonState.isDisabled) {
        return;
      }
      handleRTLCommand(agentId);
    },
    className: buttonState.className,
    isDisabled: buttonState.isDisabled,
    buttonType: "holdToConfirm" as const,
    holdDuration: 2000,
    progressColor: "#fbbf24",
    progressMode: "border" as const,
    width: "100%",
    height: "1.875rem",
    opacity: 1,
    disabledOpacity: 1,
    borderStyle: defaultBorderStyle,
  };
};

export const handleRTLCommand = (
  agentId: string,
  setSentRTLCommands: React.Dispatch<React.SetStateAction<Set<string>>>,
) => {
  setSentRTLCommands((prev) => new Set(prev).add(agentId));
  agentCommands.returnToLaunch("swarm1", agentId);
};
