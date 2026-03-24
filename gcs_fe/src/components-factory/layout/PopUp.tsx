import React from "react";
import { Spinner } from "../../components/common/Spinner";

export interface PopUpProps {
  children?: React.ReactNode;
  className?: string;
  symbol?: string;
  title?: string;
  data?: Record<string, string>;
  popupButton?: {
    text: string;
    popupId: string;
    popupAction: (popupId: string) => void;
    className?: string;
    disabled?: boolean;
    useSpinner?: boolean;
    dataTutorial?: string;
  };
  popupButtons?: Array<{
    text: string;
    popupId: string;
    popupAction: (popupId: string) => void;
    className?: string;
    disabled?: boolean;
    useSpinner?: boolean;
    dataTutorial?: string;
  }>;
  additionalData?: string;
  additionalDataClassName?: string;
}

const PopUp: React.FC<PopUpProps> = ({
  children,
  className,
  symbol,
  title,
  data,
  popupButton,
  popupButtons,
  additionalData,
  additionalDataClassName,
}) => {
  return (
    <div className={`rounded-xl shadow-md ${className}`}>
      <div className="flex flex-row items-center gap-2 mb-4 justify-center">
        <img src={symbol} alt="symbol" className="w-[30px] h-[30px]" />
        <span className="text-[18px] ml-[10px] font-bold font-space tracking-wider text-textPrimary font-extrabold whitespace-nowrap ">
          {title}
        </span>
        {additionalData && (
          <span
            className={`text-[12px] font-bold font-space tracking-wider font-bold ${additionalDataClassName} `}
          >
            {additionalData}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {data &&
          Object.entries(data).map(([key, value]) => (
            <div key={key} className="flex flex-col">
              <span className="text-[13px] text-textPrimary font-space tracking-wider font-extrabold mb-[4px]">
                {key}
              </span>
              <span className="text-[12px] text-textPrimary font-space tracking-wider font-semibold">
                {value}
              </span>
            </div>
          ))}
      </div>
      {(popupButton || popupButtons) && (
        <div
          className={`${
            popupButtons && popupButtons.length > 1
              ? "flex flex-col"
              : "flex flex-row"
          } justify-center gap-2 mt-4`}
        >
          {popupButtons
            ? popupButtons.map((button, index) => (
                <button
                  key={index}
                  className={`flex items-center justify-center font-space tracking-wider font-extrabold text-[14px] rounded-md px-1 py-1 hover:bg-opacity-80 active:bg-opacity-90 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-md ${
                    button.className
                  }`}
                  onClick={() => {
                    if (!button.disabled) {
                      button.popupAction(button.popupId);
                    }
                  }}
                  disabled={button.disabled}
                  type="button"
                  data-tutorial={button.dataTutorial}
                >
                  {button.useSpinner ? <Spinner size={16} /> : button.text}
                </button>
              ))
            : popupButton && (
                <button
                  className={`flex items-center justify-center font-space tracking-wider font-extrabold text-[14px] rounded-md px-1 py-1 hover:bg-opacity-80 active:bg-opacity-90 cursor-pointer transition-all duration-200 shadow-sm hover:shadow-md ${
                    popupButton.className
                  }`}
                  onClick={() => {
                    if (!popupButton.disabled) {
                      popupButton.popupAction(popupButton.popupId);
                    }
                  }}
                  disabled={popupButton.disabled}
                  type="button"
                  data-tutorial={popupButton.dataTutorial}
                >
                  {popupButton.useSpinner ? (
                    <Spinner size={16} />
                  ) : (
                    popupButton.text
                  )}
                </button>
              )}
        </div>
      )}
      {children}
    </div>
  );
};

export default PopUp;
