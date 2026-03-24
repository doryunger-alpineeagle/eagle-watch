import React from "react";
import HoldToConfirmButton from "../../../components-factory/buttons/HoldToConfirmButton";
import { plusSign, minusSign } from "../../map/map-utils/svgCreator";

interface IconHoldButtonProps {
  type: "add" | "remove";
  agentId: string;
  onAction: (agentId: string) => void;
  disabled?: boolean;
}

const IconHoldButton: React.FC<IconHoldButtonProps> = ({
  type,
  agentId,
  onAction,
  disabled = false,
}) => {
  if (disabled) {
    return <div className="w-[30px] h-[30px]" />;
  }

  const svgIcon = type === "add" ? plusSign("#10b981") : minusSign("#ef4444");
  const progressColor = type === "add" ? "#B2EED8FF" : "#F5BDBDFF";

  return (
    <div className="flex flex-col items-center justify-center p-1 w-[30px]">
      <HoldToConfirmButton
        buttonProps={{
          onClick: () => onAction(agentId),
          className: "w-[20px] h-[20px] p-0 border-0 bg-transparent",
          children: (
            <div
              className="w-[20px] h-[20px]"
              dangerouslySetInnerHTML={{ __html: svgIcon }}
            />
          ),
        }}
        holdDuration={1500}
        progressColor={progressColor}
        progressMode="border"
        width="20px"
        height="20px"
        borderStyle={{
          borderRadius: "50%",
          padding: "4px",
          transform: "scale(1.2)",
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

export default IconHoldButton;
