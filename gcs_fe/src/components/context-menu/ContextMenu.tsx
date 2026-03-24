import React, { useEffect, useRef, useState } from "react";
import Box from "../../components-factory/layout/Box";
import Button from "../../components-factory/buttons/Button";
import HoldToConfirmButton from "../../components-factory/buttons/HoldToConfirmButton";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: string;
  onClick?: () => void;
  disabled?: boolean;
  divider?: boolean;
  className?: string;
  buttonType?: "default" | "holdToConfirm";
  holdDuration?: number;
  progressColor?: string;
  progressMode?: "fill" | "border";
  submenu?: ContextMenuItem[];
}

export interface ContextMenuProps {
  isVisible: boolean;
  position: { x: number; y: number } | null;
  items: ContextMenuItem[];
  onClose: () => void;
  wrapperClassName?: string;
}

const ContextMenu: React.FC<ContextMenuProps> = ({
  isVisible,
  position,
  items,
  onClose,
  wrapperClassName = "context-menu-wrapper",
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const submenuRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenSubmenuId(null);
        onClose();
      }
    };

    if (isVisible) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => {
        document.removeEventListener("mousedown", handleClickOutside);
      };
    }
  }, [isVisible, onClose]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenSubmenuId(null);
        onClose();
      }
    };

    if (isVisible) {
      document.addEventListener("keydown", handleEscape);
      return () => {
        document.removeEventListener("keydown", handleEscape);
      };
    }
  }, [isVisible, onClose]);

  useEffect(() => {
    if (!isVisible) {
      setOpenSubmenuId(null);
      itemRefs.current.clear();
      submenuRefs.current.clear();
    }
  }, [isVisible]);

  useEffect(() => {
    if (openSubmenuId && menuRef.current) {
      const itemElement = itemRefs.current.get(openSubmenuId);
      const submenuElement = submenuRefs.current.get(openSubmenuId);

      if (itemElement && submenuElement) {
        const positionSubmenu = () => {
          const containerRect = menuRef.current?.getBoundingClientRect();

          if (!containerRect) return;

          submenuElement.style.visibility = "hidden";
          submenuElement.style.display = "block";
          submenuElement.classList.remove("visible");
          const submenuRect = submenuElement.getBoundingClientRect();

          const mainMenuBox =
            menuRef.current?.querySelector('[class*="Box"]') ||
            menuRef.current?.firstElementChild;
          const mainMenuBoxRect = mainMenuBox
            ? mainMenuBox.getBoundingClientRect()
            : containerRect;

          if (!mainMenuBoxRect) return;

          const spaceOnRight = window.innerWidth - mainMenuBoxRect.right;
          const spaceOnLeft = mainMenuBoxRect.left;

          let initialTransform = "translateX(-10px)";
          if (spaceOnRight >= submenuRect.width || spaceOnRight > spaceOnLeft) {
            submenuElement.style.left = `${mainMenuBoxRect.right}px`;
            submenuElement.style.top = `$0px`;
            initialTransform = "translateX(-10px)";
          } else {
            submenuElement.style.left = `${mainMenuBoxRect.left - submenuRect.width}px`;
            submenuElement.style.top = `$0px`;
            initialTransform = "translateX(10px)";
          }

          submenuElement.style.transform = initialTransform;
          submenuElement.style.visibility = "visible";

          requestAnimationFrame(() => {
            submenuElement.classList.add("visible");
          });
        };

        requestAnimationFrame(() => {
          requestAnimationFrame(positionSubmenu);
        });
      }
    } else {
      const submenuElements = Array.from(submenuRefs.current.values());
      submenuElements.forEach((el) => {
        if (el) {
          el.classList.remove("visible");
        }
      });
    }
  }, [openSubmenuId]);

  if (!isVisible || !position) {
    return null;
  }

  const handleItemMouseEnter = (itemId: string, hasSubmenu: boolean) => {
    if (hasSubmenu) {
      setOpenSubmenuId(itemId);
    }
  };

  const handleItemMouseLeave = (itemId: string, event: React.MouseEvent) => {
    const submenuElement = submenuRefs.current.get(itemId);
    if (submenuElement) {
      const relatedTarget = event.relatedTarget;
      if (
        relatedTarget &&
        relatedTarget instanceof Node &&
        submenuElement.contains(relatedTarget)
      ) {
        return;
      }
    }
    setTimeout(() => {
      const submenuElement = submenuRefs.current.get(itemId);
      if (submenuElement) {
        const isHovered = submenuElement.matches(":hover");
        if (!isHovered) {
          setOpenSubmenuId(null);
        }
      } else {
        setOpenSubmenuId(null);
      }
    }, 100);
  };

  const handleItemClick = (item: ContextMenuItem) => {
    if (!item.submenu && item.onClick && !item.disabled) {
      item.onClick();
      onClose();
    }
  };

  const filteredItems = items.filter((item) => !item.divider);

  return (
    <div
      ref={menuRef}
      className="context-menu-container"
      style={{
        position: "absolute",
        left: position.x,
        top: position.y,
        zIndex: 50,
      }}
    >
      <Box
        className={`${wrapperClassName} ${openSubmenuId ? "context-menu-main-with-submenu" : ""}`}
      >
        {filteredItems.map((item, index) => {
          const hasSubmenu = !!item.submenu && item.submenu.length > 0;
          const itemKey = item.id || index;
          const buttonProps = {
            label: item.label,
            icon: item.icon,
            onClick: () => handleItemClick(item),
            isDisabled: item.disabled,
            className: `context-menu-button w-full ${item.disabled ? "context-menu-button-disabled" : "context-menu-button-enabled"} ${hasSubmenu ? "context-menu-button-has-submenu" : ""}`,
            iconClassName: "context-menu-icon",
          };

          return (
            <div
              key={itemKey}
              className="context-menu-item-wrapper"
              ref={(el) => {
                if (el) {
                  itemRefs.current.set(item.id, el);
                } else {
                  itemRefs.current.delete(item.id);
                }
              }}
              onMouseEnter={() => handleItemMouseEnter(item.id, hasSubmenu)}
              onMouseLeave={(e) => handleItemMouseLeave(item.id, e)}
            >
              {item.buttonType === "holdToConfirm" ? (
                <HoldToConfirmButton
                  buttonProps={buttonProps}
                  holdDuration={item.holdDuration}
                  progressColor={item.progressColor}
                  progressMode={item.progressMode || "fill"}
                />
              ) : (
                <Button {...buttonProps} />
              )}
            </div>
          );
        })}
      </Box>
      {filteredItems
        .filter((item) => item.submenu && openSubmenuId === item.id)
        .map((item) => {
          return (
            <div
              key={`submenu-${item.id}`}
              ref={(el) => {
                if (el) {
                  submenuRefs.current.set(item.id, el);
                } else {
                  submenuRefs.current.delete(item.id);
                }
              }}
              className="context-menu-submenu"
              onMouseEnter={() => setOpenSubmenuId(item.id)}
              onMouseLeave={() => setOpenSubmenuId(null)}
            >
              <Box className="context-menu-submenu-wrapper context-menu-submenu-box">
                {item.submenu
                  ?.filter((subItem) => !subItem.divider)
                  .map((subItem, index) => {
                    const itemKey = subItem.id || index;
                    const buttonProps = {
                      label: subItem.label,
                      icon: subItem.icon,
                      onClick: () => {
                        if (!subItem.disabled && subItem.onClick) {
                          subItem.onClick();
                          setOpenSubmenuId(null);
                          onClose();
                        }
                      },
                      isDisabled: subItem.disabled,
                      className: `context-menu-button w-full ${subItem.disabled ? "context-menu-button-disabled" : "context-menu-button-enabled"}`,
                      iconClassName: "context-menu-icon",
                    };

                    return subItem.buttonType === "holdToConfirm" ? (
                      <HoldToConfirmButton
                        key={itemKey}
                        buttonProps={buttonProps}
                        holdDuration={subItem.holdDuration}
                        progressColor={subItem.progressColor}
                        progressMode={subItem.progressMode || "fill"}
                      />
                    ) : (
                      <Button key={itemKey} {...buttonProps} />
                    );
                  })}
              </Box>
            </div>
          );
        })}
    </div>
  );
};

export default ContextMenu;
