import React from "react";
import { useSelector } from "react-redux";
import { RootState } from "../../store";

export interface InputFieldProps {
  type: "text" | "doubleTextInput" | "select" | "radio";
  title: string;
  placeholder?: string;
  value: string | number | undefined;
  onChange?: (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
    key: string,
    layerName?: string,
    layerAttributeKey?: string,
  ) => void;
  className?: string;
  options?: string[];
  name?: string;
  readOnly?: boolean;
  layerName?: string;
  storeKey?: string;
  inputTextClassName?: string;
  inputTitleClassName?: string;
  inputSelectClassName?: string;
  unitSymbol?: string;
  wrapperClassName?: string;
  restrictDigits?: boolean;
  inputBackgroundClassName?: string;
  originalValue?: string;
  inputNewValueClassName?: string;
  layerAttributeKey?: string;
}

const InputField: React.FC<InputFieldProps> = ({
  title,
  type,
  placeholder,
  value,
  onChange,
  className,
  options,
  name,
  readOnly,
  storeKey,
  layerName,
  inputTextClassName,
  inputTitleClassName,
  inputSelectClassName,
  unitSymbol,
  wrapperClassName,
  restrictDigits,
  inputBackgroundClassName,
  originalValue,
  inputNewValueClassName,
  layerAttributeKey,
}) => {
  const sanitizeNumericInput = (value: string): string => {
    const numericValue = value.replace(/\D/g, "");
    const number = Math.min(Math.max(parseInt(numericValue) || 0, 0), 360);
    return number.toString();
  };
  const isDemoMode = useSelector(
    (state: RootState) => state.appData.appState.isDemoMode,
  ) as boolean;
  const isMissionMode = useSelector(
    (state: RootState) => state.appData.appState.isMissionMode,
  ) as boolean;
  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    if (onChange) {
      const newValue = restrictDigits
        ? sanitizeNumericInput(event.target.value)
        : event.target.value;
      const modifiedEvent = {
        ...event,
        target: {
          ...event.target,
          value: newValue,
        },
      };
      onChange(
        modifiedEvent,
        storeKey || "",
        layerName || undefined,
        layerAttributeKey || undefined,
      );
    }
  };
  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (restrictDigits && !/[0-9]/.test(e.key)) {
      e.preventDefault();
    }
  };
  return (
    <>
      {type === "text" && (
        <div id="wrapper" className={`input-wrapper ${wrapperClassName}`}>
          <div className={inputTitleClassName || "input-title"}>{title}</div>
          <input
            id="input-text"
            type="text"
            placeholder={placeholder}
            value={value ?? ""}
            onChange={handleChange}
            className={inputTextClassName || "input-text"}
            onKeyDown={handleKeyPress}
            readOnly={readOnly}
            style={{ paddingRight: unitSymbol ? "2rem" : undefined }}
            pattern={restrictDigits ? "\\d*" : undefined}
          />
          {unitSymbol && (
            <span className="absolute right-[2px] top-3/4 transform -translate-y-3/4 text-[12px] text-textPrimary">
              {unitSymbol}
            </span>
          )}{" "}
        </div>
      )}
      {type === "doubleTextInput" && (
        <div id="wrapper" className={`input-wrapper ${wrapperClassName}`}>
          <div className={inputTitleClassName || "input-title"}>{title}</div>
          <div
            className={`flex flex-row ${inputBackgroundClassName || "input-base"}`}
            style={{ paddingRight: unitSymbol ? "0.2rem" : undefined }}
          >
            <input
              type="text"
              placeholder={placeholder}
              value={value ?? ""}
              onChange={handleChange}
              className={inputNewValueClassName || "input-edit-value"}
              onKeyDown={handleKeyPress}
              pattern={restrictDigits ? "\\d*" : undefined}
            />
            <input
              type="text"
              placeholder={placeholder}
              value={originalValue ?? ""}
              onChange={handleChange}
              className={inputTextClassName || "input-text"}
              onKeyDown={handleKeyPress}
              readOnly={true}
              pattern={restrictDigits ? "\\d*" : undefined}
            />
            {unitSymbol && (
              <span className="absolute right-[2px] top-3/4 transform -translate-y-3/4 text-[12px] text-textPrimary">
                {unitSymbol}
              </span>
            )}{" "}
          </div>
        </div>
      )}
      {type === "select" && (
        <>
          <div className={inputTitleClassName || "input-title"}>{title}</div>
          <select
            value={value}
            onChange={handleChange}
            className={`${inputSelectClassName || "input-select"} ${readOnly ? "pointer-events-none" : ""}`}
            disabled={readOnly || isDemoMode || !isMissionMode}
            style={
              readOnly ? { backgroundColor: "inherit", opacity: 1 } : undefined
            }
          >
            {placeholder && (
              <option
                className="bg-inputBackground text-textPrimary font-space text-[12px] tracking-wide"
                value=""
                style={{ color: "gray" }}
              >
                {placeholder}
              </option>
            )}
            {options?.map((option, index) => (
              <option
                className="bg-inputBackground text-textPrimary font-space text-[12px] tracking-wide"
                key={index}
                value={option}
              >
                {option}
              </option>
            ))}
          </select>
        </>
      )}
      {type === "radio" && options && (
        <div className={`flex flex-col ${className}`}>
          {options.map((option, index) => (
            <label key={index} className="inline-flex items-center">
              <input
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                onChange={handleChange}
                className="form-radio"
              />
              <span className="ml-2">{option}</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
};

export default InputField;
