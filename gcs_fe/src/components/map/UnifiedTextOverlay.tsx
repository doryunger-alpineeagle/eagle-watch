import React, { useMemo } from "react";
import { useMap } from "../../contexts/MapContext";

export type OverlayType = "hover" | "resize" | "altitude" | "radius";

interface UnifiedTextOverlayProps {
  type: OverlayType;
  isVisible: boolean;
  position: { x: number; y: number } | [number, number] | null;
  text: string;
  color?: string;
  isDisabled?: boolean;
  isAtEditSession?: boolean;
  customTransform?: string;
}

const UnifiedTextOverlay: React.FC<UnifiedTextOverlayProps> = ({
  type,
  isVisible,
  position,
  text,
  color = "#FFFFFF",
  isDisabled = false,
  isAtEditSession = false,
  customTransform,
}) => {
  const { map } = useMap();

  const screenPosition = useMemo(() => {
    if (!isVisible || isDisabled || !position) {
      return null;
    }

    if (Array.isArray(position)) {
      if (!map) return null;
      const screenPoint = map.project(position);
      return screenPoint ? { x: screenPoint.x, y: screenPoint.y } : null;
    } else {
      return position;
    }
  }, [position, map, isVisible, isDisabled]);

  const overlayConfig = useMemo(() => {
    if (!screenPosition) {
      return null;
    }
    const baseConfig = {
      backgroundColor: "rgba(0, 0, 0, 0.8)",
      padding: "6px 10px",
      borderRadius: "4px",
      fontSize: "14px",
      fontWeight: "bold" as const,
      whiteSpace: "pre-line" as const,
      zIndex: 1000,
      pointerEvents: "none" as const,
      border: "1px solid rgba(255, 255, 255, 0.3)",
      textAlign: "center" as const,
      lineHeight: "1.2",
    };

    switch (type) {
      case "hover":
        return {
          ...baseConfig,
          left: screenPosition.x,
          top: screenPosition.y,
          minWidth: "100px",
          transform: customTransform || "translate(-50%, 50%)",
        };

      case "resize":
      case "radius":
        return {
          ...baseConfig,
          left: screenPosition.x,
          top: screenPosition.y,
          minWidth: "80px",
          transform: customTransform || "translate(-50%, -5%)",
        };

      case "altitude":
        return {
          ...baseConfig,
          left: screenPosition.x,
          top: screenPosition.y,
          minWidth: "80px",
          transform: customTransform || "translate(-50%, -150%)",
        };

      default:
        return {
          ...baseConfig,
          left: screenPosition.x,
          top: screenPosition.y,
          minWidth: "80px",
          transform: customTransform || "none",
        };
    }
  }, [type, screenPosition, customTransform]);

  if (!isVisible || isDisabled || !position) {
    return null;
  }

  if (type === "hover" && isAtEditSession) {
    return null;
  }

  if (!screenPosition || !overlayConfig) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        color,
        ...overlayConfig,
      }}
    >
      {text}
    </div>
  );
};

export default UnifiedTextOverlay;
