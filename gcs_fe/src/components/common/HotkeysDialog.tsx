import React from "react";
import { store } from "../../store";
import { setAppState } from "../../store/appDataSlice";

interface HotkeyComboProps {
  keys: string[];
  description: string;
}

const ArrowKeysLayout: React.FC<{
  type: "all" | "horizontal" | "vertical";
}> = ({ type }) => {
  if (type === "all") {
    return (
      <div className="arrow-keys-layout">
        <div className="arrow-key-row">
          <span className="hotkey-key">↑</span>
        </div>
        <div className="arrow-key-row">
          <span className="hotkey-key">←</span>
          <span className="hotkey-key">↓</span>
          <span className="hotkey-key">→</span>
        </div>
      </div>
    );
  }

  if (type === "horizontal") {
    return (
      <div className="arrow-keys-horizontal">
        <span className="hotkey-key">←</span>
        <span className="text-textPrimary mx-[4px]">/</span>
        <span className="hotkey-key">→</span>
      </div>
    );
  }

  if (type === "vertical") {
    return (
      <div className="arrow-keys-vertical">
        <span className="hotkey-key">↑</span>
        <span className="text-textPrimary mx-[4px]">/</span>
        <span className="hotkey-key">↓</span>
      </div>
    );
  }

  return null;
};

const HotkeyCombo: React.FC<HotkeyComboProps> = ({ keys, description }) => {
  const getArrowKeyType = (description: string) => {
    if (description.includes("position")) return "all";
    if (description.includes("radius")) return "horizontal";
    if (description.includes("altitude")) return "vertical";
    return "all";
  };

  const processKeys = () => {
    const processedKeys: Array<{
      key: string;
      count: number;
      isArrow: boolean;
    }> = [];

    for (let i = 0; i < keys.length; i++) {
      const currentKey = keys[i];
      const isArrow =
        currentKey.includes("Arrow") ||
        currentKey.includes("←") ||
        currentKey.includes("→") ||
        currentKey.includes("↑") ||
        currentKey.includes("↓");

      if (i > 0 && currentKey === keys[i - 1]) {
        processedKeys[processedKeys.length - 1].count++;
      } else {
        processedKeys.push({ key: currentKey, count: 1, isArrow });
      }
    }

    return processedKeys;
  };

  const processedKeys = processKeys();

  return (
    <div className="hotkey-combo">
      <div className="hotkey-keys-group">
        {processedKeys.map((item, index) => {
          if (item.isArrow) {
            return (
              <React.Fragment key={index}>
                {index > 0 && (
                  <span className="text-textPrimary mx-[2px]">+</span>
                )}
                <ArrowKeysLayout type={getArrowKeyType(description)} />
                {item.count > 1 && (
                  <span className="text-textPrimary ml-[4px] font-bold tracking-wider">
                    X{item.count}
                  </span>
                )}
              </React.Fragment>
            );
          }

          return (
            <React.Fragment key={index}>
              {index > 0 && (
                <span className="text-textPrimary mx-[2px]">+</span>
              )}
              <span className="hotkey-key">{item.key}</span>
              {item.count > 1 && (
                <span className="text-textPrimary ml-[4px] font-bold tracking-wider">
                  X{item.count}
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
      <span className="hotkey-description">{description}</span>
    </div>
  );
};

interface HotkeysDialogProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: "persistent" | "temporary";
}

const HotkeysDialog: React.FC<HotkeysDialogProps> = ({
  isOpen,
  onClose,
  mode = "persistent",
}) => {
  if (!isOpen) return null;

  const handleClose = () => {
    if (mode === "persistent") {
      store.dispatch(setAppState({ hotkeysDialogShown: true }));
    }
    onClose();
  };

  const hotkeyGroups = [
    {
      title: "Map Markers",
      comment: "Apply on the current active map marker (last added/modified)",
      hotkeys: [
        {
          keys: ["CTRL", "←/→"],
          description: "Change map marker radius",
        },
        {
          keys: ["CTRL", "↑/↓"],
          description: "Change map marker altitude",
        },
        {
          keys: ["SHIFT", "Arrow Keys"],
          description: "Change map marker position",
        },
        {
          keys: ["Enter", "Enter"],
          description: "Start/stop map marker scanning mode",
        },
      ],
    },
    {
      title: "Detections",
      comment:
        "Apply on a detection within a map marker radius or most recent detection (if no detections is within a map marker radius)",
      hotkeys: [
        {
          keys: ["D", "D"],
          description: "Open/close detection window",
        },
        {
          keys: ["SHIFT", "D"],
          description: "Start/stop detection scanning mode",
        },
        {
          keys: ["SHIFT", "R"],
          description: "Remove all detections for all swarm agents",
        },
      ],
    },
    {
      title: "Misc",
      hotkeys: [
        {
          keys: ["B", "B"],
          description: "Toggle debug mode",
        },
        {
          keys: ["F1"],
          description: "Show hotkeys info",
        },
      ],
    },
  ];

  return (
    <div
      className={`hotkeys-dialog-overlay ${mode === "temporary" ? "hotkeys-dialog-temporary" : ""}`}
      onClick={mode === "persistent" ? handleClose : undefined}
    >
      <div className="hotkeys-dialog" onClick={(e) => e.stopPropagation()}>
        <h2 className="hotkeys-dialog-title">HOT KEYS</h2>
        <div className="hotkeys-dialog-content">
          {hotkeyGroups.map((group, groupIndex) => (
            <React.Fragment key={groupIndex}>
              <div className="hotkey-group-title col-span-2">{group.title}</div>
              {group.hotkeys.map((combo, index) => (
                <React.Fragment key={`${groupIndex}-${index}`}>
                  {combo.keys.length === 2 &&
                    combo.keys[0] === "SHIFT" &&
                    combo.keys[1] === "Arrow Keys" && (
                      <div className="col-span-2 h-[12px]"></div>
                    )}
                  <HotkeyCombo
                    keys={combo.keys}
                    description={combo.description}
                  />
                  {combo.keys.length === 2 &&
                    combo.keys[0] === "SHIFT" &&
                    combo.keys[1] === "Arrow Keys" && (
                      <div className="col-span-2 h-[12px]"></div>
                    )}
                </React.Fragment>
              ))}
              {group.comment && (
                <div className="hotkey-group-comment col-span-2">
                  {group.comment}
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
        {mode === "persistent" && (
          <button className="hotkeys-dialog-button" onClick={handleClose}>
            OK
          </button>
        )}
      </div>
    </div>
  );
};

export default HotkeysDialog;
