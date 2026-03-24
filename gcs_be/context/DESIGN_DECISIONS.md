# GCS Backend Design Decisions

This document records the rationale behind key architectural and design decisions for the GCS Backend module.

## Decision Template

For each decision, document:
- **Context**: What situation led to this decision?
- **Decision**: What was decided?
- **Rationale**: Why was this approach chosen?
- **Alternatives Considered**: What other options were evaluated?
- **Consequences**: What are the implications of this decision?

## Decisions

### Backend as Adapter Layer (BFF Pattern) - 2026-01-20

**Context**: 
Data transformations were split between `agents_manager` and `gcs_be`. This created duplicate logic, made changes error-prone, and coupled the ROS2 layer to frontend requirements.

**Decision**: 
`gcs_be` will serve as the single adapter layer (Backend for Frontend pattern) responsible for ALL data transformations between raw Redis data and frontend format:

1. **Derived value calculations** - HGL (height above ground), GPS health status
2. **Status determination** - Agent status (idle/takeoff/orbit/landed) based on state
3. **Data formatting** - FOV to GeoJSON, position history paths
4. **Business logic** - Swarm orbit persistence, mode-specific transformations
5. **Aggregation** - Consolidating high-rate data from multiple sources

**Rationale**: 
- Single responsibility for all frontend-facing transformations
- Decouples `agents_manager` from frontend requirements
- Easier to update when frontend needs change
- Enables raw data reuse for other consumers (analytics, logging)
- Centralized place for transformation testing

**Alternatives Considered**: 
1. Keep split approach - Rejected due to maintenance burden
2. Move all logic to `agents_manager` - Rejected as it couples ROS layer to frontend

**Consequences**: 
- All transformation logic migrates here from `agents_manager`
- Redis data format may change (more raw, less processed)
- Increased processing responsibility in `gcs_be`
- Clear API contract: Redis stores raw data, `gcs_be` transforms for frontend 

### Field Name Transformation Layer - 2026-01-20

**Context**: 
As part of the "Raw Data Storage Pattern" in `agents_manager`, serialization now preserves original ROS2 field names (e.g., `latitude` instead of `lat`, `x_lat` instead of `lat` for waypoints). The frontend expects shorter field names for convenience.

**Decision**: 
`gcs_be` provides transformation functions in `gcs_be/utils/agent_data_processor.py` to convert raw field names to frontend format:

```python
# Key transformation functions:
transform_global_position(raw_position)  # latitude/longitude/altitude → lat/lon/alt
transform_local_position(raw_position)   # x/y/z → x/y/z + alt alias
transform_waypoint(raw_waypoint)         # command/x_lat/y_long/z_alt → command_type/lat/lon/alt
transform_waypoints(raw_waypoints)       # List version
transform_geofence(raw_geofence)         # param1/x_lat/y_long/z_alt → radius/lat/lon/alt
transform_agent_status_fields(agent_status)  # Complete agent_status transformation
```

All transformation functions support both raw and legacy field names for backward compatibility during migration.

**Rationale**: 
- Keeps frontend API stable (uses `lat`, `lon`, `alt`)
- Redis data is now traceable to ROS2 source
- Single place for all field name mappings
- Backward compatibility during migration period

**Consequences**: 
- Code reading from Redis should use transformation functions
- Internal processing functions support both field name formats
- Frontend code continues to use short field names unchanged

### Marker Data Adapter Pattern - 2026-01-20

**Context**: 
Marker data flows from the frontend to `agents_manager` (reverse direction from agent status). The frontend marker format uses `position: [lon, lat]` array and separate `altitude`/`altitudeDisplay` fields. This created tight coupling - if frontend changed the marker structure, `agents_manager` would break.

**Decision**: 
Apply the same adapter pattern for markers. `gcs_be` transforms frontend marker format to a well-defined internal format before storing to Redis:

**Frontend Format (input):**
```json
{
  "id": "marker-1",
  "position": [8.636, 48.135],  // [lon, lat] array
  "altitude": 100,
  "altitudeDisplay": 150,       // Display value (preferred)
  "radius": 500,
  "isFollowing": true,
  "orbiting": false
}
```

**Internal Format (stored in Redis):**
```json
{
  "id": "marker-1",
  "lat": 48.135,                // Direct access
  "lon": 8.636,                 // Direct access
  "altitude": 150,              // Uses altitudeDisplay
  "radius": 500,
  "is_following": true,
  "orbiting": false
}
```

**Key transformations:**
- `altitudeDisplay` is used as `altitude` (drops original `altitude`)
- `position[0]` → `lon`, `position[1]` → `lat`
- `isFollowing` → `is_following` (Python naming convention)

**Implementation:**
- `gcs_be/utils/marker_processor.py` - Transformation functions
- `agents_manager/src/utils/map_marker_utils.py` - `extract_marker_coordinates()` helper

**Rationale**: 
- Decouples frontend from `agents_manager`
- Clear contract for marker data in Redis
- Frontend can change format without breaking `agents_manager`
- Validation happens in `gcs_be` before data reaches Redis
- `altitudeDisplay` is the user-facing value, so use it as the actual altitude

**Consequences**: 
- `agents_manager` reads `lat`, `lon`, `altitude`, `radius` directly from markers
- Frontend format changes only require updating `marker_processor.py`
- Backward compatibility via `extract_marker_coordinates()` helper
