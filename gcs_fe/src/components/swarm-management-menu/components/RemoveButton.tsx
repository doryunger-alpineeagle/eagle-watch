import React from "react";
import HoldToConfirmButton from "../../../components-factory/buttons/HoldToConfirmButton";

interface RemoveButtonProps {
  agentId: string;
  onRemove: (agentId: string) => void;
  canRemove: boolean;
}

const RemoveButton: React.FC<RemoveButtonProps> = ({
  agentId,
  onRemove,
  canRemove,
}) => {
  if (!canRemove) {
    return null;
  }

  return (
    <div className="flex flex-col items-center justify-center p-1 w-[60px]">
      <HoldToConfirmButton
        buttonProps={{
          onClick: () => onRemove(agentId),
          className:
            "px-2 py-1 text-[11px] font-bold bg-red-600 text-white rounded w-[50px] h-[20px] flex items-center justify-center",
          children: "REMOVE",
        }}
        holdDuration={1500}
        progressColor="#F57954FF"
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
    </div>
  );
};

export default RemoveButton;
