import React from "react";
import Toggle from "../input/Toggle";
import ComponentFactory, {
  ComponentStringTypes,
  ComponentProps,
} from "../utils/ComponentsFactory";

export interface CellItems {
  title?: string;
  titleClassName?: string;
  text?: string;
  textClassName?: string;
  icon?: string;
  iconClassName?: string;
  isSvg?: boolean;
  className?: string;
  style?: React.CSSProperties;
  toggle?: {
    checked: boolean;
    onChange: () => void;
    className?: string;
    disabled?: boolean;
  };
  componentFactory?: {
    type: ComponentStringTypes;
    props: ComponentProps<ComponentStringTypes>;
  };
}

export interface CellProps {
  className?: string;
  onClick?: () => void;
  cellsItems: CellItems[];
  style?: React.CSSProperties;
}

const Cell: React.FC<CellProps> = ({
  cellsItems = [],
  className,
  onClick,
  style,
}) => {
  return (
    <div className={`${className}`} onClick={onClick} style={style}>
      {cellsItems.map((item, index) => (
        <div
          key={index}
          className={`cell-item-base ${item.className || ""}`}
          style={item.style}
        >
          {item.title && item.icon ? (
            <div className={"flex items-center"}>
              {item.icon &&
                (item.isSvg ? (
                  <div
                    dangerouslySetInnerHTML={{ __html: item.icon }}
                    className={`mr-2 ${item.iconClassName || ""}`}
                  />
                ) : (
                  <img
                    src={item.icon}
                    alt={item.title}
                    className={`mr-2 ${item.iconClassName || ""}`}
                  />
                ))}
              <span className={item.titleClassName}>{item.title}</span>
            </div>
          ) : item.title && item.toggle ? (
            <div className="flex items-center justify-between">
              <div className={item.titleClassName}>{item.title}</div>
              <Toggle
                checked={item.toggle.checked}
                onChange={item.toggle.onChange}
                className={item.toggle.className}
                disabled={item.toggle.disabled}
              />
            </div>
          ) : item.title ? (
            <div className={item.titleClassName}>{item.title}</div>
          ) : null}
          {item.componentFactory && (
            <ComponentFactory
              type={item.componentFactory.type}
              props={item.componentFactory.props}
            />
          )}
          <div className={item.textClassName}>{item.text}</div>
          {item.toggle && !item.title && (
            <div className="flex items-center pr-[105px]">
              <Toggle
                checked={item.toggle.checked}
                onChange={item.toggle.onChange}
                className={item.toggle.className}
                disabled={item.toggle.disabled}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default Cell;
