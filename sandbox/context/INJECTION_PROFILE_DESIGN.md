# Sandbox Injection Profile Design (Draft)

## Goal

Let the sandbox manager control **what type of non-position data is injected and its values** via **keywords** (e.g. `gps_health_low`, `battery_critical`). Keywords can be changed **while the sandbox is running**. Each keyword has a **clear, fixed set of values** so we can reliably simulate “GPS health low”, “battery critical”, etc.

Values and semantics should stay aligned with the frontend’s health logic, using `gcs_fe/config/health_matrix.json` as the reference for data types and ranges.

---

## Data flow (infrastructure in place, GUI later)

The intended flow is **GUI → client module → Redis → Injector → handlers**. The **main application (gcs_be, gcs_fe) is not modified**.

1. **GUI (future)**: Python GUI in the same container. User changes a health/keyword in a menu (e.g. "GPS health: low"). The GUI **imports the client module** and calls e.g. `set_profile({"gps": "gps_health_low"})`; no subprocess or CLI.
2. **Client module**: `sandbox/sandbox_manager/injection_profile_client.py` exposes `get_profile()`, `set_profile(update)`, `load_options()`, `get_redis_client()`. The GUI imports and calls these directly. All use Redis only.
3. **Redis**: Holds the single source of truth: key `sandbox:injection_profile`, value a JSON object `{ "gps": "gps_health_low", "battery": "battery_ok", ... }`.
4. **Injector**: In static mode, creates `InjectionProfileManager` and passes it with `redis_client` into `DataHandlerRegistry`. The registry passes them into each profile-aware handler.
5. **Handlers**: On each update, they read the profile from Redis and, when a keyword is set for their category, use the matching preset values.

No GUI exists yet. The infrastructure is: client module updates Redis; injector reads Redis. A thin CLI script (`sandbox/scripts/set_injection_profile.py`) remains for manual/shell use only; the GUI uses the module, not the CLI.

---

## 1. Concepts

### 1.1 Keyword (preset name)

A **keyword** is a stable identifier for a **value preset**: e.g. `gps_health_ok`, `gps_health_low`, `gps_health_critical`, `battery_ok`, `battery_low`, `battery_critical`, `signal_ok`, `signal_weak`, `connection_online`, `connection_offline`.

- One keyword maps to one coherent set of field values for a given **category** (gps, battery, silvus, connection).
- Keywords are defined in `injection_presets.json` and should match the severity/conditions used in `health_matrix.json` where applicable.

### 1.2 Category ↔ data type

Categories map to the data the sandbox injects and to health_matrix categories:

| Category   | Injected data / path         | health_matrix category | Handler / source          |
|-----------|------------------------------|------------------------|---------------------------|
| `gps`     | `gps_health` (per agent)     | `gps`                  | GPSHealthHandler          |
| `battery` | `soc` (per agent)            | `battery`              | BatteryHandler            |
| `silvus`  | `silvus_nodes_data` (global) | `silvus`               | SilvusHandler             |
| `connection` | `agent_status.isOnline` (per agent) | `connection` | AgentStatusHandler        |

Position (e.g. `global_position`, `local_position`) is **not** driven by injection presets; it stays under plan/command control.

### 1.3 Active profile (runtime)

The **active profile** is “which keyword is currently used per category.” It is stored in Redis so it can be changed while the sandbox is running without restart.

- Preferred shape: a single JSON key, e.g. `sandbox:injection_profile`:
  ```json
  {
    "gps": "gps_health_low",
    "battery": "battery_ok",
    "silvus": "signal_ok",
    "connection": "connection_online"
  }
  ```
- Alternative: one key per category, e.g. `sandbox:injection_profile:gps` = `"gps_health_low"`.
- If a category is missing or keyword is unknown, the injector falls back to **current behaviour** (initial_state / handler defaults / variation).

---

## 2. Value presets (injection_presets.json)

### 2.1 Location and ownership

- **Path**: `sandbox/config/injection_presets.json`.
- Optionally the sandbox can load `health_matrix.json` (from `gcs_fe/config/` or a copy under `sandbox/config/`) for validation or doc generation; presets remain the source of **injected values**.

### 2.2 Schema (draft)

```json
{
  "version": "1.0.0",
  "schema_ref": "health_matrix",
  "presets": {
    "<keyword>": {
      "category": "gps" | "battery" | "silvus" | "connection",
      "description": "Human-readable explanation",
      "values": {
        "<data_path>": { "<field>": <value>, ... }
      }
    }
  }
}
```

- `category`: must match the table in 1.2.
- `values`: maps **data path** (e.g. `gps_health`, `soc`) to the exact structure that the corresponding handler writes. So when a handler asks “what values for keyword X?”, the manager returns `values[<path>]` for that keyword.

### 2.3 Aligning with health_matrix.json

health_matrix defines `valueRanges` with `min`/`max` and `severity`. Presets should pick **concrete values inside those ranges** (or explicit “bad” values for critical) so that:

- `gps_health_ok` → values in the “good” range (e.g. fix_type 3, satellites 10–20, h_acc & eph in good bands).
- `gps_health_low` → values in the **warning** bands (e.g. satellites 4–10, fix_type 2, h_acc 1000–2000, eph 150–300).
- `gps_health_critical` → values in the **critical** bands (e.g. satellites ≤4, fix_type ≤2, h_acc ≥2000, eph ≥300).

Same idea for battery (e.g. low 30–60%, critical &lt;30%), Silvus signal strength, and connection (online/offline).

### 2.4 Example presets (see sandbox/config/injection_presets.json)

- **gps**: `gps_health_ok`, `gps_health_low`, `gps_health_critical` (and optionally `gps_data_unavailable` if we support “no data”).
- **battery**: `battery_ok`, `battery_low`, `battery_critical`.
- **silvus**: `signal_ok`, `signal_weak`.
- **connection**: `connection_online`, `connection_offline`.

Each preset has a clear, documented set of numbers/booleans under `values.<data_path>`.

---

## 3. Runtime behaviour

### 3.1 Who writes the active profile?

- **Sandbox UI / test harness**: can set `sandbox:injection_profile` in Redis (JSON object category → keyword).
- **gcs_be or a future “sandbox control” API**: same Redis key.
- Default at start: all categories use a “default” behaviour (e.g. no key, or `null`/empty), meaning “use initial_state and existing handler logic”.

### 3.2 Who reads it?

- **InjectionProfileManager** (sandbox, inside the injector process):
  - Loads `injection_presets.json` at init.
  - Optionally loads health_matrix for validation/documentation.
  - Each time the injector loop (or each handler) needs values, it calls the manager with `(category, keyword)`. If the active profile assigns a keyword for that category, the manager returns the preset’s `values` for the relevant data path; otherwise it returns `None` and the handler uses its normal logic.

### 3.3 When does it take effect?

- **Immediately**: the injector (or registry) reads `sandbox:injection_profile` on every update cycle (or at a small interval, e.g. once per second) and passes the current “active keyword per category” into the handlers. So changing the Redis key updates behaviour on the next cycle without restart.

### 3.4 Redis key details

- **Key**: `sandbox:injection_profile`
- **Type**: string (JSON object).
- **Value**: `{"gps":"gps_health_low","battery":"battery_ok","silvus":"signal_ok","connection":"connection_online"}`
- **TTL**: not required; typically no TTL so the profile persists until overwritten or flush.

---

## 4. Component: InjectionProfileManager

### 4.1 Responsibilities

- Load and parse `injection_presets.json`.
- Optionally load `health_matrix.json` and validate that preset values fall in the expected severity bands (could be a separate step or script).
- Expose:
  - `get_active_keywords(redis_client) -> Dict[str, str]`: read `sandbox:injection_profile` from Redis; return `{category: keyword}`.
  - `get_preset_values(category: str, keyword: str) -> Optional[Dict[str, Any]]`: return the `values` for that keyword (for the data path that category uses), or `None` if keyword unknown.
  - `list_keywords(category: Optional[str] = None) -> List[str]` or `Dict[str, List[str]]`: for UI/docs, list allowed keywords (optionally per category).

### 4.2 Where it lives

- New module: `sandbox/sandbox_manager/injection_profile.py` (class `InjectionProfileManager`).
- The **Injector** constructs it (with path to presets and optional path to health_matrix), and passes it (or a thin wrapper) into **DataHandlerRegistry**. The registry passes it to each handler that supports profiles (GPS, battery, Silvus, agent_status for connection).

### 4.3 Handler contract (draft)

Handlers that support injection profiles receive an optional `profile_manager: Optional[InjectionProfileManager]` and `redis_client` (or a closure that returns “current active keywords”). In `generate_update(...)`:

1. Ask the profile manager for the active keyword for this handler’s category.
2. If there is a keyword, ask for `get_preset_values(category, keyword)` and use that as the base output (optionally adding small variation if desired).
3. If there is no keyword or no preset, use existing logic (initial_state, drain, variation, etc.).

Position-related fields are never overridden by presets; they remain from plan/state.

---

## 5. File layout (summary)

```
sandbox/
  config/
    injection_presets.json   # keyword -> { category, description, values }
    health_matrix.json       # optional copy/symlink for validation
  sandbox_manager/
    injection_profile.py     # InjectionProfileManager
    injector.py              # creates manager, passes to registry
    data_handlers/
      __init__.py            # registry accepts profile_manager, passes to handlers
      gps_health_handler.py  # uses preset when category "gps" has keyword
      battery_handler.py     # uses preset when category "battery" has keyword
      silvus_handler.py      # uses preset when category "silvus" has keyword
      agent_status_handler.py # uses preset when category "connection" has keyword
```

---

## 6. health_matrix.json as reference

- **Types and ranges**: health_matrix defines, per component, `field`, `type`, and `valueRanges` (min/max, severity, alertType). Presets use the same field names and choose values inside the appropriate range for the desired severity.
- **Validation (optional)**: a small script or method can check that every preset’s `values` lie in the valueRanges of the matching health_matrix component for that severity. That keeps “GPS low” in the sandbox consistent with “GPS_WEAK” in the UI.
- **Single place for “meaning”**: health_matrix remains the authority for “what is critical vs warning”; injection_presets only define “what we inject to trigger that.”

---

## 7. Changing keywords while running

- Frontend or test writes to Redis:  
  `SET sandbox:injection_profile '{"gps":"gps_health_critical","battery":"battery_low",...}'`
- Injector loop (or a dedicated “profile refresh” step) calls `get_active_keywords(redis_client)` each cycle and passes the result into the handlers.
- No process restart required; the next handler run uses the new keyword and thus the new value set.

---

## 8. Possible extensions

- **Per-agent overrides**: e.g. `sandbox:injection_profile:uav1` overriding only gps for `uav1`. Same preset schema, keyed by agent_id when reading.
- **Time-based schedules**: e.g. “use gps_health_low from T+60 to T+120”; could be implemented by a small scheduler that updates `sandbox:injection_profile` at the right times.
- **Extra categories**: e.g. `visnav`, `monitoring`, if we start injecting those and have presets for them.

---

## 9. Implementation order (suggested)

1. Add `injection_presets.json` with at least gps and battery presets aligned to health_matrix.
2. Implement `InjectionProfileManager` (load presets, `get_preset_values`, `list_keywords`).
3. Add Redis read in the manager (`get_active_keywords`) and wire the injector to call it each loop.
4. In **one** handler (e.g. GPSHealthHandler), add “if profile_manager and active keyword for gps, use preset values”; leave others unchanged until proven.
5. Extend to battery, silvus, connection; optional validation script against health_matrix.

This draft leaves position handling entirely to the plan player and command executors; only non-position data types are driven by injection profile keywords and presets.

---

## 10. Usage summary

### 10.1 Setting the profile at runtime (Redis)

Key: `sandbox:injection_profile` (string, JSON object). Example from Redis CLI or any client:

```bash
redis-cli SET sandbox:injection_profile '{"gps":"gps_health_low","battery":"battery_ok","silvus":"signal_ok","connection":"connection_online"}'
```

To simulate “GPS critical” and “battery low”:

```bash
redis-cli SET sandbox:injection_profile '{"gps":"gps_health_critical","battery":"battery_low"}'
```

Omitted categories keep default (no preset) behaviour.

### 10.2 GUI: use the client module (no changes to the main application)

The GUI is Python and runs in the same container. It does **not** call gcs_be or spawn a CLI. It imports the client module and calls functions. One profile per component; each menu change calls `set_profile({...})` with the updated category.

- **Client API** (`sandbox/sandbox_manager/injection_profile_client.py`):
  - `get_profile(redis_client=None, host=None, port=None, with_options=False)`  
    Returns `{"profile": {...}}` or `{"profile": {...}, "options": {...}}` if `with_options=True`. Use `with_options=True` when building the menu.
  - `set_profile(update, redis_client=None, host=None, port=None)`  
    Merges `update` into the current profile and writes Redis. Returns `{"profile": {...}}`.  
    Example: `set_profile({"gps": "gps_health_low"})` on each menu change.
  - `load_options(presets_path=None)`  
    Returns `{"gps": [...], "battery": [...], "silvus": [...], "connection": [...]}` from `injection_presets.json`.
  - `get_redis_client(host=None, port=None)`  
    Uses `REDIS_HOST` / `REDIS_PORT` when host/port are None.

  Example from the GUI:
  ```python
  from sandbox_manager.injection_profile_client import get_profile, set_profile

  data = get_profile(with_options=True)   # menu open: profile + options
  set_profile({"gps": "gps_health_low"})  # user changed GPS dropdown
  ```

- **CLI** (`sandbox/scripts/set_injection_profile.py`): optional, for manual/shell use. Imports from the client module; not used by the GUI.

### 10.3 Implementation reference

- **Presets**: `sandbox/config/injection_presets.json`
- **Client module** (for GUI): `sandbox/sandbox_manager/injection_profile_client.py` — `get_profile()`, `set_profile()`, `load_options()`, `get_redis_client()`.
- **CLI** (optional): `sandbox/scripts/set_injection_profile.py` — thin wrapper for manual use.
- **Manager**: `sandbox/sandbox_manager/injection_profile.py` — `InjectionProfileManager`, constant `SANDBOX_INJECTION_PROFILE_KEY`
- **Design**: this document (`sandbox/context/INJECTION_PROFILE_DESIGN.md`)
- **Health matrix** (type/ranges reference): `gcs_fe/config/health_matrix.json`
