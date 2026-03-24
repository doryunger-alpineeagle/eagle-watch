# Silvus Node Assignment to Agents

## Current State (as of implementation)

- **Location**: `gcs_fe/src/utils/silvusNodeAssignment.ts`
- **Purpose**: Assigns Silvus radio nodes (by `node_label`, e.g. SE1, SE2) to GCS agents (e.g. uav1, uav2) so that signal strength and communication status are shown per agent.

### Previous behavior

- Assignment was **only** via the environment variable `REACT_APP_SILVUS_NODES`: a JSON object mapping `agentId` → `node_label` (e.g. `{"uav1":"SE1","uav2":"SE2"}`).
- If `REACT_APP_SILVUS_NODES` was unset or invalid, no assignment was used and the code fell back to **distance-based** selection (`findNodeByDistance`) using agent home distance vs. node distance.
- The convention that "sentinel node SE{n} corresponds to agent uav{n}" was **not** implemented in code; it was only a deployment convention.

### Resolution order (after implementation)

1. **Manual mapping**  
   If `REACT_APP_SILVUS_NODES` is set and valid (non-empty object), it is used. Each agent present in the mapping gets the Silvus node with the given `node_label`. This supports swapped nodes (e.g. uav1→SE2, uav2→SE1) and is the preferred way to manage assignment per version or deployment.

2. **Default SE{n} convention**  
   If there is no manual mapping (unset or empty), the code uses the convention: agent `uav{n}` → Silvus node with `node_label === "SE" + n`. The number `n` is taken from the agent ID via the pattern `uav(\d+)` (e.g. uav1→SE1, uav7→SE7). Agents whose ID does not match this pattern (e.g. `robot1`) get no assigned label; for them the code goes straight to the distance fallback.

3. **Distance fallback**  
   If the assigned node (from manual or SE{n}) is not found in current Silvus data or is **stale**, `getNodeForAgent` falls back to `findNodeByDistance`. The fallback picks the node whose reported `distance` value is numerically closest to the agent’s **home distance** (distance from agent to home position). Stale nodes are skipped. If the agent has no home distance, the first non-stale node is used.

## Version configuration

- **Manual mapping per version**: In `config/version_configuration.json`, under `environment_variables.react.variables`, the entry `REACT_APP_SILVUS_NODES` can be set per version via `override_values`.
- Value must be a **JSON string** (object): `agentId` → `node_label`.
- Example for swapped nodes: `"{\"uav1\":\"SE2\",\"uav2\":\"SE1\"}"`.
- Leave unset or empty to use the default SE{n} logic.

## Manual mapping option

- **Version configuration**: Primary mechanism. Set `REACT_APP_SILVUS_NODES` in version config (or env) to override the default SE{n} mapping for specific agents or all agents.
- **Future**: A UI to edit and persist a manual mapping (e.g. in backend or localStorage) can be added later; the same resolution order (manual first, then SE{n}) would apply.

## Where assignment is used

- **Signal strength per agent**: `agentDataProcessor.ts` → `processSignalData()` calls `getNodeForAgent(agentId, agentHomeDistance, silvusNodesData)` to choose the node whose signal is shown for that agent (status cells, alerts).
- **Agents status menu**: `signalStrengthHelpers.tsx` uses `getNodeForAgent` for the same assignment when building display data.
- **Control panel / communication**: Filtered communication and swarm control panel use Silvus node data; assignment determines which node is associated with the selected agent where applicable.
