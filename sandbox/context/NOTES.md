# Sandbox Notes

## Detection FOV Gating (Shadow Key Architecture)

Two Redis keys per agent track detections:

- **Shadow key** `{agent_id}_shadow_detections` -- always written by the animator
  at 10 Hz. Stores the current position of every simulated detection regardless of
  radar coverage. Not read by gcs_be or gcs_fe.
- **Real key** `{agent_id}_detections` -- only written when the detection is within
  the active radar FOV. Read by gcs_be and forwarded to the frontend.

The `DetectionAnimator._run_loop()` flow each tick:

1. Compute the new position along the randomised shape.
2. Always update the shadow key (`update_shadow_detection_position()`).
3. Check `is_detection_in_radar_coverage()` (radar active, azimuth within FOV,
   altitude within +/-50 m).
4. If in coverage and not yet in the real key --> `write_detection()` creates the
   entry with a fresh path.
5. If in coverage and already in the real key --> `update_detection_position()`
   appends to the path.
6. If not in coverage and was previously in the real key --> `remove_detection()`
   actively removes the entry so it disappears from the map immediately.
7. If not in coverage and was not in the real key --> no action needed.

The path in the real key only contains positions observed while the radar was
covering the detection. Shadow data is never copied into the path.

**Key files:**
- `gui_web/redis_helpers.py` - `write_shadow_detection()`,
  `update_shadow_detection_position()`, `is_detection_in_radar_coverage()`.
- `gui_web/app.py` - `DetectionAnimator` manages the `in_real_key` flag per
  detection and calls the appropriate write function.

## Target Bubble FOV-Relative Positioning

The target bubble beam pattern is centered at the marker's actual
`(relative_azimuth, relative_elevation)` within the FOV coordinate space and
clipped to the FOV rectangle `[min_az, max_az] x [min_el, max_el]`.

Behaviour:
- The bubble circle center follows the marker position in both azimuth and
  elevation (previously elevation was always 0).
- Beams that fall outside the FOV rectangle on any side are discarded, producing
  a progressive partial-circle effect as the marker approaches any FOV edge.
- Before entering target bubble mode, `fov_handler.py` checks whether the
  bubble circle can intersect the FOV rectangle (nearest-point distance vs
  radius). If the marker is fully outside, it falls back to artificial horizon
  mode so the regular beam display is preserved.
- Within the FOV, per-beam clipping in `_generate_target_bubble_beams()` handles
  the partial-circle effect at edges.
- Distance still controls the circle radius (closer = larger).

**Key files:**
- `sandbox_manager/data_handlers/beam_generator.py` -
  `_generate_target_bubble_beams()` accepts `center_elevation_deg` and
  `fov_min/max_az/el` clipping bounds.
- `sandbox_manager/data_handlers/fov_handler.py` - passes the marker's `rel_az`
  and `rel_el` as bubble center and the full FOV bounds for clipping.

## Why state (battery/GPS/network) works in run_local but not in package/launch

**Cause:** The package was only copying `version_configuration.json` into `config/`. It did **not** copy `injection_presets.json`. The control panel GUI loads preset options (battery_ok, battery_critical, gps_health_*, etc.) from `config/injection_presets.json` via `injection_profile_client.load_options()`. Without that file, `load_options()` returns `{}`, so the GUI has no presets to show or to write to Redis when the user selects a state. The injector reads the profile from Redis, so if the GUI never writes (no presets), state changes never apply.

- **run_local:** Volume `./config` is the repo’s `sandbox/config/`, which contains both `version_configuration.json` and `injection_presets.json` → GUI has presets → user can set battery/GPS/network → injector applies them.
- **Package/launch:** Volume `./config` is the package’s `config/`, which previously had only `version_configuration.json` → no `injection_presets.json` in the container → GUI has no presets → user cannot trigger those state changes.

**Fix:** `package.sh` now also copies `injection_presets.json` into the package’s `config/`. Re-run the release/packaging so new packages include this file; then launch (same image) will behave like run_local for battery/GPS/network.

## run_local vs package/launch: container trigger differences

The **only** meaningful difference between the two environments is the **content of the mounted config dir** (and, at package build time, scenarios). Compose file, env vars, and image are otherwise the same. So “different container” here really means “same image, different volume content.” Ensuring the package’s `config/` includes every file the GUI and injector need (e.g. `injection_presets.json`) makes behavior match run_local.
