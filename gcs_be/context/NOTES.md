# GCS Backend Notes

## Migration Plan: Raw Data Pattern (2026-01-20) - COMPLETED ✅

This documents the migration of business logic from `agents_manager` to `gcs_be` as per the "Backend as Adapter Layer" decision.

**Migration completed on 2026-01-20.**

### Logic to Migrate FROM agents_manager TO gcs_be

#### 1. HGL (Height Above Ground Level) Calculation
- **Current location**: `agents_manager/src/handlers/px4_message_handlers.py` (lines 79-84)
- **What it does**: Calculates `hgl = alt - home_position.altitude`
- **Migration**: Move to `gcs_be` when processing `global_position` data
- **Redis format change**: Store raw `alt` only, calculate HGL in gcs_be

#### 2. GPS Health Classification  
- **Current location**: `agents_manager/src/helpers.py` (`determine_gps_health()`)
- **What it does**: Classifies GPS as green/yellow/red based on satellites, EPH, accuracy
- **Migration**: Move function to `gcs_be/gcs_be/utils/`
- **Redis format change**: Store raw GPS values (`fix_type`, `satellites_visible`, `eph_cm`, `h_acc_mm`), compute classification in gcs_be

#### 3. Agent Status Determination
- **Current location**: `agents_manager/src/helpers.py` (`determine_agent_status()`)
- **What it does**: Returns status (idle/takeoff/orbit/landed/loiter) based on state, altitude, mode
- **Migration**: Move to `gcs_be`
- **Redis format change**: Store raw state data, compute status in gcs_be

#### 4. Orbit/Geofence Altitude Processing
- **Current location**: `agents_manager/src/helpers.py` (`process_orbit_if_ready()`, `process_geofence_if_ready()`)
- **What it does**: Converts AMSL altitude to relative altitude using home position
- **Migration**: Move to `gcs_be`
- **Redis format change**: Store raw orbit data (`x`, `y`, `z`, `radius`), process in gcs_be

#### 5. Visnav Staleness Check ✅ MIGRATED
- **Previous location**: `agents_manager/src/utils/agent_status_utils.py` (`check_visnav_staleness()`)
- **Current location**: `gcs_be/gcs_be/utils/agent_data_processor/sensor_health.py`
- **What it does**: Marks visnav as "stale" if older than 2 seconds
- **Migration**: COMPLETED - `agents_manager` stores raw timestamp, `gcs_be` determines staleness

#### 6. Detection Staleness Check ✅ MIGRATED
- **Previous location**: `agents_manager/src/utils/detections_utils.py` (set `potentially_stale` flag)
- **Current location**: `gcs_be/gcs_be/utils/agent_data_processor/sensor_health.py`
- **What it does**: Marks detections as `potentially_stale` if older than 300ms
- **Migration**: COMPLETED - `agents_manager` stores raw `last_update` timestamp, `gcs_be` determines staleness

#### 7. Detection Extrapolation (Position Prediction) ✅ MIGRATED
- **Previous location**: `agents_manager/src/utils/detections_utils.py` (`update_detection_extrapolation()`, `calculate_extrapolated_position()`)
- **Current location**: `gcs_be/gcs_be/utils/agent_data_processor/detection_processor.py`
- **What it does**: Predicts where a detected target will be using spherical geometry, interpolates positions for smooth frontend display
- **Migration**: COMPLETED - `agents_manager` stores raw detection data, `gcs_be` does extrapolation

#### 7. Detection Path Tracking
- **Current location**: `agents_manager/src/utils/detections_utils.py` (`handle_detections()` - path appending logic)
- **What it does**: Maintains a path history for each detection
- **Migration**: Consider moving to `gcs_be` - path history is used for frontend trail visualization
- **Alternative**: Keep in agents_manager but simplify - just store positions, let gcs_be manage the path array

### Logic to KEEP in agents_manager (Serialization Only)

These are pure data extraction/serialization and should remain:

| Function | File | Reason to Keep |
|----------|------|----------------|
| `global_position_to_dict()` | helpers.py | Pure ROS msg → dict serialization |
| `local_position_to_dict()` | helpers.py | Pure ROS msg → dict serialization |
| `state_to_dict()` | helpers.py | Pure ROS msg → dict serialization |
| `waypoints_to_dict()` | helpers.py | Pure ROS msg → dict serialization |
| `process_imu_message_data()` | helpers.py | Quaternion → Euler (math transform) |
| `attitude_quaternion_data()` | helpers.py | Quaternion → Euler (math transform) |
| `process_orbit_status()` | helpers.py | Pure ROS msg → dict serialization |
| `parse_radar_field_of_view_configuration()` | fov_utils.py | Pure ROS msg → dict serialization |
| `clean_old_detections()` | detections_utils.py | Memory cleanup only (10s threshold), staleness determined in gcs_be |
| `check_and_clear_stale_beams()` | fov_utils.py | Data cleanup/maintenance, not transformation |

### Already Correctly Architected ✅

**FOV/Radar Beams Processing:**
- `agents_manager` stores raw data: `{"data": msg.data, "timestamp": time.time()}`
- `gcs_be` does all heavy processing (GeoJSON, transforms, arc envelope)
- This is the correct pattern - no changes needed

**Detection ROS Message Serialization:**
- `handle_detections()` correctly converts ROS messages to dicts
- However, the path tracking and extrapolation within it should move to gcs_be

### Migration Status

| Phase | Items | Status |
|-------|-------|--------|
| Phase 1 | GPS health, Visnav staleness, Detection staleness | ✅ COMPLETED |
| Phase 2 | HGL calculation | ✅ COMPLETED |
| Phase 3 | Detection extrapolation | ✅ COMPLETED |
| Phase 4 | Agent status determination, Orbit/Geofence processing | ✅ COMPLETED |

### Testing Strategy

- Each migration should be done incrementally
- Compare frontend behavior before/after each change
- Ensure Redis data format changes are backwards compatible during transition

---

## Known Issues

- [None documented yet]

## Performance Considerations

- High-rate data (150ms) processing now happens in gcs_be
- Monitor consolidation timer performance after migration
- Consider caching computed values if performance degrades

## Troubleshooting

### Common Issues

- [None documented yet]

## Future Improvements

- Consider adding a transformation cache for expensive computations
- Add metrics/logging to track transformation latency

## Testing Notes

- Test with multiple agents to ensure consolidation still works
- Verify WebSocket message format remains unchanged for frontend
