import React, { useState, useRef, useEffect } from "react";
import Box from "./Box";

export interface DraggableWindowProps {
  children: React.ReactNode;
  onClose: () => void;
  initialPosition?: {
    leftPercent?: number;
    bottomPercent?: number;
    left?: number;
    bottom?: number;
    x?: number;
    y?: number;
  };
  className?: string;
  headerClassName?: string;
  closeButtonClassName?: string;
  title?: string;
  onPositionChange?: (position: {
    leftPercent: number;
    bottomPercent: number;
  }) => void;
}

const DraggableWindow: React.FC<DraggableWindowProps> = ({
  children,
  onClose,
  initialPosition = { leftPercent: 5, bottomPercent: 20 },
  className = "",
  headerClassName = "",
  closeButtonClassName = "",
  title = "",
  onPositionChange,
}) => {
  const windowRef = useRef<HTMLDivElement>(null);

  const normalizePosition = (pos: typeof initialPosition) => {
    if (pos.leftPercent !== undefined && pos.bottomPercent !== undefined) {
      return { leftPercent: pos.leftPercent, bottomPercent: pos.bottomPercent };
    }
    if (pos.left !== undefined && pos.bottom !== undefined) {
      const parent = windowRef.current?.parentElement;
      if (!parent) return { leftPercent: 5, bottomPercent: 20 };
      const leftPercent = (pos.left / parent.clientWidth) * 100;
      const bottomPercent = (pos.bottom / parent.clientHeight) * 100;
      return { leftPercent, bottomPercent };
    }
    if (pos.x !== undefined && pos.y !== undefined) {
      const parent = windowRef.current?.parentElement;
      if (!parent) return { leftPercent: 5, bottomPercent: 20 };
      const parentHeight = parent.clientHeight;
      const leftPercent = (pos.x / parent.clientWidth) * 100;
      const bottomPercent = ((parentHeight - pos.y) / parentHeight) * 100;
      return { leftPercent, bottomPercent };
    }
    return { leftPercent: 5, bottomPercent: 20 };
  };

  const [position, setPosition] = useState(() =>
    normalizePosition(initialPosition),
  );
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const previousContainerSize = useRef<{
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setPosition(normalizePosition(initialPosition));
  }, [initialPosition]);

  useEffect(() => {
    const parent = windowRef.current?.parentElement;
    if (!parent) return;

    const observer = new ResizeObserver(() => {
      if (isDragging) return;

      const currentWidth = parent.clientWidth;
      const currentHeight = parent.clientHeight;

      if (previousContainerSize.current) {
        const heightChanged =
          Math.abs(currentHeight - previousContainerSize.current.height) > 1;

        const windowWidth = windowRef.current?.offsetWidth || 0;
        const windowHeight = windowRef.current?.offsetHeight || 0;

        setPosition((prevPos) => {
          const maxLeftPercent = 100 - (windowWidth / currentWidth) * 100;
          const newLeftPercent = Math.max(
            0,
            Math.min(prevPos.leftPercent, maxLeftPercent),
          );

          let newBottomPercent = prevPos.bottomPercent;
          if (heightChanged) {
            const maxBottomPercent = 100 - (windowHeight / currentHeight) * 100;
            if (prevPos.bottomPercent > maxBottomPercent) {
              newBottomPercent = Math.max(0, maxBottomPercent);
            }
          }

          return {
            leftPercent: newLeftPercent,
            bottomPercent: newBottomPercent,
          };
        });
      }

      previousContainerSize.current = {
        width: currentWidth,
        height: currentHeight,
      };
    });

    observer.observe(parent);

    return () => {
      observer.disconnect();
    };
  }, [isDragging]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;

    const target = e.target as HTMLElement;
    if (target.closest("button")) {
      return;
    }

    if (
      e.target === windowRef.current ||
      target.classList.contains("draggable-window-header") ||
      target.closest(".draggable-window-header")
    ) {
      setIsDragging(true);
      const rect = windowRef.current?.getBoundingClientRect();
      if (rect) {
        setDragOffset({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      }
    }
  };

  const positionRef = useRef(position);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  const handleMouseMove = (e: MouseEvent) => {
    if (isDragging && windowRef.current) {
      const parent = windowRef.current.parentElement;
      if (!parent) return;

      const parentRect = parent.getBoundingClientRect();
      const currentWidth = parent.clientWidth;
      const currentHeight = parent.clientHeight;
      const windowWidth = windowRef.current.offsetWidth;
      const windowHeight = windowRef.current.offsetHeight;

      const mouseX = e.clientX - parentRect.left;
      const mouseY = e.clientY - parentRect.top;

      const newLeft = Math.max(
        0,
        Math.min(mouseX - dragOffset.x, currentWidth - windowWidth),
      );
      const newBottom = Math.max(
        0,
        Math.min(
          currentHeight - (mouseY - dragOffset.y + windowHeight),
          currentHeight - windowHeight,
        ),
      );

      const leftPercent = (newLeft / currentWidth) * 100;
      const bottomPercent = (newBottom / currentHeight) * 100;

      setPosition({ leftPercent, bottomPercent });
    }
  };

  const handleMouseUp = () => {
    if (isDragging && onPositionChange) {
      onPositionChange(positionRef.current);
    }
    setIsDragging(false);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  const headerRef = useRef<HTMLDivElement>(null);
  const [headerTop, setHeaderTop] = useState<string>("7%");

  useEffect(() => {
    if (headerRef.current && windowRef.current) {
      const initialHeight = windowRef.current.offsetHeight;
      const initialTop = initialHeight * 0.07;
      setHeaderTop(`${initialTop}px`);
    }
  }, []);

  return (
    <div
      ref={windowRef}
      className={`absolute z-20 ${className}`}
      style={{
        left: `${position.leftPercent}%`,
        bottom: `${position.bottomPercent}%`,
        cursor: isDragging ? "grabbing" : "grab",
      }}
      onMouseDown={handleMouseDown}
      onContextMenu={handleContextMenu}
    >
      <Box className="overflow-visible relative">
        <div
          ref={headerRef}
          className={`draggable-window-header absolute left-0 right-0 h-8 bg-gradient-to-r from-gray-700 to-gray-600 rounded-t-md flex items-center justify-between px-3 cursor-grab z-10 ${headerClassName}`}
          style={{ top: headerTop }}
        >
          <div className="text-gray-100 text-sm font-mono font-bold tracking-wider">
            {title}
          </div>
          <button
            className={`w-5 h-5 bg-red-600 hover:bg-red-700 flex items-center justify-center rounded-sm cursor-pointer text-white font-bold text-[10px] transition-colors ${closeButtonClassName}`}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            ✕
          </button>
        </div>
        <div className="pt-8">{children}</div>
      </Box>
    </div>
  );
};

export default DraggableWindow;
