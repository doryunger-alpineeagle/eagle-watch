import { useSelector } from "react-redux";
import { RootState } from "../../../store";
import { NestedStoreObject } from "../../../store/appDataSlice";

export const useControlPanelState = () => {
  const selectedAgent = useSelector((state: RootState) => {
    const controlPanel = state.appData.appState.controlPanel as
      | NestedStoreObject
      | undefined;
    if (
      controlPanel &&
      typeof controlPanel === "object" &&
      "selectedAgent" in controlPanel
    ) {
      const agent = controlPanel.selectedAgent as string;
      return agent || null;
    }
    return null;
  });

  const selectedSubTab = useSelector((state: RootState) => {
    const controlPanel = state.appData.appState.controlPanel as
      | NestedStoreObject
      | undefined;
    if (
      controlPanel &&
      typeof controlPanel === "object" &&
      "selectedSubTab" in controlPanel
    ) {
      return (controlPanel.selectedSubTab as string) ?? "overview";
    }
    return "overview";
  });

  return { selectedAgent, selectedSubTab };
};
