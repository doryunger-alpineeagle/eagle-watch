import { store } from "../../../store";
import { updateOfflineAgents } from "../../../store/swarmStoreSlice";

export const checkOfflineAgents = () => {
  const { swarmAgents, activeNodes, offlineAgents } =
    store.getState().swarmData;
  const checkedOfflineAgents = swarmAgents.filter(
    (agent: string) => !activeNodes.includes(agent),
  );

  const currentOfflineAgents = offlineAgents || [];
  const hasArrayChanged =
    currentOfflineAgents.length !== checkedOfflineAgents.length ||
    checkedOfflineAgents.some((agent) => !currentOfflineAgents.includes(agent));

  if (hasArrayChanged) {
    store.dispatch(updateOfflineAgents(checkedOfflineAgents));
  }
};
