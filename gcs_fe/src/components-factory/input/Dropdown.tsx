import React, { useMemo, useState, useRef, useEffect } from "react";

export interface DropdownProps {
  items: string[];
  selectedItem?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  dropdownClassName?: string;
  disabled?: boolean;
  headers?: string[];
  id?: string;
  name?: string;
}

const Dropdown: React.FC<DropdownProps> = ({
  items,
  selectedItem,
  onChange,
  placeholder = "Select an option",
  className = "",
  dropdownClassName = "",
  disabled = false,
  headers,
  id,
  name,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleSelect = (item: string) => {
    onChange(item);
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const groupedItems = useMemo(() => {
    if (!headers || headers.length === 0) {
      return { useGroups: false, ungrouped: items, groups: [] };
    }

    const groups: { header: string; items: string[] }[] = [];
    const ungrouped: string[] = [];
    const assignedItems = new Set<string>();

    headers.forEach((header) => {
      const matchedItems = items.filter((item) => {
        if (assignedItems.has(item)) return false;
        return item.toLowerCase().includes(header.toLowerCase());
      });

      if (matchedItems.length > 0) {
        matchedItems.forEach((item) => assignedItems.add(item));
        groups.push({
          header: header,
          items: matchedItems,
        });
      }
    });

    items.forEach((item) => {
      if (!assignedItems.has(item)) {
        ungrouped.push(item);
      }
    });

    const hasGroupedItems =
      groups.length > 0 && groups.some((g) => g.items.length > 0);

    return {
      useGroups: hasGroupedItems,
      ungrouped,
      groups,
    };
  }, [items, headers]);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <button
        type="button"
        id={id}
        name={name}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`dropdown-select ${dropdownClassName}`}
      >
        <span className="block truncate">{selectedItem || placeholder}</span>
        <span className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none">
          <svg
            className="h-5 w-5 text-textPrimary"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        </span>
      </button>

      {isOpen && (
        <div className="absolute z-50 mt-1 w-full bg-background border border-buttonOutline rounded-md shadow-lg max-h-60 overflow-auto">
          {groupedItems.useGroups ? (
            <>
              {groupedItems.groups.map((group, groupIndex) => (
                <div key={groupIndex}>
                  <div className="px-4 py-2 text-xs font-bold text-textPrimary uppercase tracking-wider">
                    {group.header}
                  </div>
                  {group.items.map((item, itemIndex) => (
                    <div
                      key={itemIndex}
                      onClick={() => handleSelect(item)}
                      className={`px-4 py-2 cursor-pointer font-space text-[14px] tracking-wide ${
                        item === selectedItem
                          ? "bg-menuItemBackground text-textPrimary"
                          : "text-textPrimary hover:bg-iconButtonBackground"
                      }`}
                    >
                      {item}
                    </div>
                  ))}
                </div>
              ))}
              {groupedItems.ungrouped.length > 0 && (
                <div>
                  <div className="px-4 py-2 text-xs font-bold text-textPrimary uppercase tracking-wider">
                    Other
                  </div>
                  {groupedItems.ungrouped.map((item, index) => (
                    <div
                      key={index}
                      onClick={() => handleSelect(item)}
                      className={`px-4 py-2 cursor-pointer font-space text-[14px] tracking-wide ${
                        item === selectedItem
                          ? "bg-menuItemBackground text-textPrimary"
                          : "text-textPrimary hover:bg-iconButtonBackground"
                      }`}
                    >
                      {item}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {items.map((item, index) => (
                <div
                  key={index}
                  onClick={() => handleSelect(item)}
                  className={`px-4 py-2 cursor-pointer font-space text-[14px] tracking-wide ${
                    item === selectedItem
                      ? "bg-menuItemBackground text-textPrimary"
                      : "text-textPrimary hover:bg-iconButtonBackground"
                  }`}
                >
                  {item}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default Dropdown;
