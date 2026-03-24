import React from "react";
import { plusSign } from "../../map/map-utils/svgCreator";

interface AddButtonProps {
  onStartAdding: () => void;
  canAdd: boolean;
}

const AddButton: React.FC<AddButtonProps> = ({ onStartAdding, canAdd }) => {
  if (!canAdd) {
    return null;
  }

  return (
    <div className="flex flex-col items-center justify-center p-1 w-[30px]">
      <div
        className="flex flex-col items-center justify-center cursor-pointer hover:opacity-70"
        onClick={onStartAdding}
        title="Add new agent to swarm"
      >
        <div className="font-roboto text-[18px] text-textSecondary font-bold tracking-widest text-center mb-2"></div>
        <div
          className="w-[28px] h-[28px]"
          dangerouslySetInnerHTML={{
            __html: plusSign("#01A29D"),
          }}
        />
      </div>
    </div>
  );
};

export default AddButton;
