# GCS Frontend Changelog

All notable changes to the GCS Frontend module will be documented in this file.

## [Unreleased]

### Added
- `getGpsReportedSpeed()` helper in `agentDataProcessor.ts` to extract GPS Doppler-derived ground speed from `gps_health.vel_cms`
- Silvus node assignment: default convention uav{n} → SE{n} when no manual mapping is set; manual mapping via `REACT_APP_SILVUS_NODES` (version configuration) takes precedence. See `context/SILVUS_NODE_ASSIGNMENT.md`.
- `REACT_APP_SILVUS_NODES` in version configuration for optional per-version agent→node mapping (e.g. swapped nodes)

### Changed
- `processSpeedData()` now prefers GPS-reported ground speed (from `gps_health.vel_cms`) over position-differencing, falling back to the old method when GPS velocity is unavailable
- WebSocket rehydration now applies `detection_paths` snapshots from backend; regular high-rate detection updates preserve/extend path from Redux when `path` is omitted.
- Removed frontend periodic agent-path backup writes to backend; backend path storage remains authoritative.

### Fixed
- Dynamic FOV layer toggle now persists in UI; repeated swarm-status updates no longer force re-adding `dynamic_fov` after an operator turns it off.
- Radar envelope outline now renders whenever radar FOV is shown, including static FOV mode.

### Removed
- 

## [Version] - YYYY-MM-DD

### Added
- 

### Changed
- 

### Fixed
- 

### Removed
- 
