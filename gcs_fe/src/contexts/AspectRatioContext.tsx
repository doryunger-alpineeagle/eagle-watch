import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

interface AspectRatioContextProps {
  scale: number;
  referenceAspectRatio: number;
  currentAspectRatio: number;
}

const AspectRatioContext = createContext<AspectRatioContextProps | undefined>(
  undefined,
);

interface AspectRatioProviderProps {
  children: ReactNode;
  referenceAspectRatio?: number;
}

export const AspectRatioProvider: React.FC<AspectRatioProviderProps> = ({
  children,
  referenceAspectRatio = 16 / 9,
}) => {
  const [scale, setScale] = useState(1);
  const [currentAspectRatio, setCurrentAspectRatio] = useState(16 / 9);

  useEffect(() => {
    const calculateScale = () => {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const currentRatio = viewportWidth / viewportHeight;
      const scaleValue = referenceAspectRatio / currentRatio;

      setCurrentAspectRatio(currentRatio);
      setScale(scaleValue);

      document.documentElement.style.setProperty(
        "--aspect-ratio-scale",
        scaleValue.toString(),
      );
    };

    calculateScale();

    const handleResize = () => {
      calculateScale();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [referenceAspectRatio]);

  return (
    <AspectRatioContext.Provider
      value={{ scale, referenceAspectRatio, currentAspectRatio }}
    >
      {children}
    </AspectRatioContext.Provider>
  );
};

export const useAspectRatio = (): AspectRatioContextProps => {
  const context = useContext(AspectRatioContext);
  if (!context) {
    throw new Error(
      "useAspectRatio must be used within an AspectRatioProvider",
    );
  }
  return context;
};
