import React from "react";
import InputField from "../../../components-factory/input/InputField";
import HoldToConfirmButton from "../../../components-factory/buttons/HoldToConfirmButton";

interface AgentInputSectionProps {
  newAgentName: string;
  onInputChange: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => void;
  onConfirmAdd: () => void;
  onCancelAdding: () => void;
}

const AgentInputSection: React.FC<AgentInputSectionProps> = ({
  newAgentName,
  onInputChange,
  onConfirmAdd,
  onCancelAdding,
}) => {
  return (
    <div className="agent-input-section flex flex-col items-center gap-2 w-full">
      <InputField
        type="text"
        title=""
        placeholder="Agent name"
        value={newAgentName}
        onChange={onInputChange}
        className="w-full"
        inputTextClassName="w-[105px] text-[13px] h-[24px] text-center"
        inputTitleClassName="hidden"
        readOnly={false}
      />
      <div className="flex gap-1 items-center">
        <HoldToConfirmButton
          buttonProps={{
            onClick: onConfirmAdd,
            className:
              "px-2 py-1 text-[12px] font-bold bg-buttonBg text-white rounded w-[50px] h-[20px] flex items-center justify-center",
            children: "ADD",
            isDisabled: newAgentName.length < 2,
          }}
          holdDuration={1500}
          progressColor="#8DF1EEFF"
          progressMode="border"
          width="50px"
          height="20px"
          borderStyle={{
            borderRadius: "4px",
            padding: "3px",
            transform: "scale(1.1)",
            mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            maskComposite: "xor",
            WebkitMask:
              "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
          }}
        />
        <button
          onClick={onCancelAdding}
          className="px-2 py-1 text-[11px] font-bold bg-red-600 text-white rounded hover:opacity-70 w-[50px] h-[20px] flex items-center justify-center"
        >
          CANCEL
        </button>
      </div>
    </div>
  );
};

export default AgentInputSection;
