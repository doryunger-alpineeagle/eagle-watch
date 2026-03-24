import React from "react";
import Box from "./Box";
import Button, { ButtonProps } from "../buttons/Button";

const ToolbarDivider: React.FC<{ isExpanded?: boolean }> = ({ isExpanded }) => (
  <div className={`toolbar-icon-divider ${isExpanded ? "h-[65px]" : ""}`} />
);

export interface IconsSetProps<T> {
  box: { className: string; boxHeight?: string };
  buttons: ButtonProps<T>[];
  index?: number;
  showDividers?: boolean;
  isExpanded?: boolean;
}
const IconsSet = <T,>({
  box,
  buttons,
  index,
  showDividers = true,
  isExpanded,
}: IconsSetProps<T>) => {
  const renderButtonsWithDividers = () => {
    const elements: React.ReactNode[] = [];
    box.className += isExpanded ? " h-[65px] mr-[0] rounded-none" : "";
    buttons.forEach((item, buttonIndex) => {
      elements.push(
        <Button
          key={`button-${buttonIndex}`}
          {...item}
          onClick={item.onClick}
          className={item.className}
          icon={item.icon}
          iconClassName={item.iconClassName}
          statusDotColor={item.statusDotColor}
          buttonType={item.buttonType}
          popOverContent={item.popOverContent}
          popOverProps={item.popOverProps}
          isDemoAction={item.isDemoAction}
          dataTutorial={item.dataTutorial}
        />,
      );

      if (showDividers && buttonIndex < buttons.length - 1) {
        elements.push(
          <ToolbarDivider
            key={`divider-${buttonIndex}`}
            isExpanded={isExpanded}
          />,
        );
      }
    });

    return elements;
  };

  return (
    <Box {...box} key={index} straightEdges={isExpanded}>
      {renderButtonsWithDividers()}
    </Box>
  );
};

export default IconsSet;
