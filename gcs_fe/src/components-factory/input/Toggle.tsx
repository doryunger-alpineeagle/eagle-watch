import React from "react";

export interface ToggleProps {
  checked: boolean;
  onChange: () => void;
  className?: string;
  disabled?: boolean;
}

const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  className = "",
  disabled = false,
}) => {
  return (
    <button
      type="button"
      className={`relative inline-flex top-[7px] h-6 w-16 items-center rounded-full transition-colors focus:outline-none ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      } ${className}`}
      onClick={disabled ? undefined : onChange}
      disabled={disabled}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-10" : "translate-x-2"
        }`}
      />
      <span
        className={`block h-4 w-[35px] rounded-full transition-colors ${
          checked ? "bg-[#01A29D]" : "bg-[#515558CC]"
        }`}
      />
    </button>
  );
};

export default Toggle;
