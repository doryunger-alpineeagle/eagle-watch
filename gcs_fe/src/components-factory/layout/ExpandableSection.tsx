import React, { useState, useRef, useEffect } from "react";
import InputField, { InputFieldProps } from "../input/InputField";

interface ExpandableSectionProps {
  className?: string;
  label: string;
  fields: InputFieldProps[];
  handleMissionInputChange: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    key: string,
    layerAttributeKey?: string,
    layerName?: string,
  ) => void;
}

const ExpandableSection: React.FC<ExpandableSectionProps> = ({
  className,
  label,
  fields,
  handleMissionInputChange,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.maxHeight = isExpanded
        ? `${contentRef.current.scrollHeight + 15}px`
        : "0px";
    }
  }, [isExpanded]);

  return (
    <div className={`expandable-section ${className}`}>
      <div onClick={toggleExpand}>
        <div className="flex flex-row items-baseline pl-[14px] pt-[15px] h-[34px]">
          <span className="text-expandableText">
            {isExpanded ? (
              <img src="icons/arrow-icon-up.png" />
            ) : (
              <img src="icons/arrow-icon-down.png" />
            )}{" "}
          </span>
          <span className="w-[250px] relative left-[10px] tracking-widest text-expandableText font-space text-[18px] leading-4 font-bold">
            {label}
          </span>
        </div>
      </div>
      <div
        ref={contentRef}
        className={`transition-max-height duration-500 ease-in-out overflow-hidden mb-[15px] `}
        style={{
          maxHeight: isExpanded
            ? `${contentRef.current?.scrollHeight}px`
            : "0px",
        }}
      >
        <div className="mt-[32px]">
          {fields.map((field, index) => (
            <InputField
              key={index}
              {...field}
              onChange={handleMissionInputChange}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default ExpandableSection;
