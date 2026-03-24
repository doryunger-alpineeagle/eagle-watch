import json
import logging
import math
import os
import time
from typing import Optional, Dict, List, Tuple, Any
import redis

from .fov_constants import *

logger = logging.getLogger("FOVProcessor")


def get_logger(agent_name: str = None) -> logging.Logger:
    """Get logger for specific agent or return global logger"""
    if agent_name:
        return logging.getLogger(f"FOVProcessor.{agent_name}")
    return logger


def create_beam_coordinate(
    azimuth: float, elevation: float, range_km: float
) -> Dict[str, float]:
    """Create a beam coordinate dictionary with validation"""
    if not -180 <= azimuth <= 180:
        raise ValueError(f"Invalid azimuth: {azimuth}")
    if not -90 <= elevation <= 90:
        raise ValueError(f"Invalid elevation: {elevation}")
    if range_km <= 0:
        raise ValueError(f"Invalid range: {range_km}")

    return {"azimuth": azimuth, "elevation": elevation, "range_km": range_km}


def create_vehicle_state(
    position: Tuple[float, float], heading_deg: float, altitude_m: float
) -> Dict[str, Any]:
    """Create a vehicle state dictionary with validation"""
    if not (-180 <= position[0] <= 180):
        raise ValueError(f"Invalid longitude: {position[0]}")
    if not (-90 <= position[1] <= 90):
        raise ValueError(f"Invalid latitude: {position[1]}")
    if not (-360 <= heading_deg <= 360):
        raise ValueError(f"Invalid heading: {heading_deg}")

    return {"position": position, "heading_deg": heading_deg, "altitude_m": altitude_m}


def create_fov_processor_config(
    agent_name: str, redis_client: redis.StrictRedis
) -> Dict[str, Any]:
    """Create FOV processor configuration dictionary"""
    return {
        "agent_name": agent_name,
        "redis_client": redis_client,
        "fov_offset": DEFAULT_FOV_OFFSET,
        "visualization_range": DEFAULT_VISUALIZATION_RANGE_KM,
        "max_beams": MAX_BEAMS_GENERATED,
        "azimuth_min": None,
        "azimuth_max": None,
        "radar_mount_angle": 0,
        "horizontal_range_km": DEFAULT_VISUALIZATION_RANGE_KM,
        "min_range_km": MIN_RANGE_KM,
        "last_fov_update": time.time(),
    }


def get_vehicle_state(config: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    logger = get_logger(config["agent_name"])

    try:
        gps_key = REDIS_GPS_KEY_PATTERN.format(agent_name=config["agent_name"])
        gps_data = config["redis_client"].get(gps_key)
        if not gps_data:

            return None

        gps_dict = json.loads(gps_data)
        lat = gps_dict.get("lat") or gps_dict.get("latitude")
        lon = gps_dict.get("lon") or gps_dict.get("longitude")
        alt = gps_dict.get("alt") or gps_dict.get("altitude", 0)

        if lat is None or lon is None:
            return None

        imu_key = REDIS_IMU_KEY_PATTERN.format(agent_name=config["agent_name"])
        imu_data = config["redis_client"].get(imu_key)
        heading_deg = 0.0
        if imu_data:
            imu_dict = json.loads(imu_data)
            heading_deg = imu_dict.get("yaw", 0.0)
        else:
            pass

        return create_vehicle_state(
            position=(lon, lat), heading_deg=heading_deg, altitude_m=alt
        )

    except Exception as e:
        logger.error(f"Failed to get vehicle state: {e}")
        return None


def parse_structured_fov_message(
    fov_config_msg: Dict[str, Any],
    agent_name: str = None,
    redis_client: redis.StrictRedis = None,
) -> Optional[Dict[str, Any]]:
    """Parse the new structured FOV configuration message"""

    try:
        fov_config = {
            "timestamp": fov_config_msg.get("timestamp", time.time()),
            "min_azimuth_deg": fov_config_msg.get("min_azimuth_deg"),
            "max_azimuth_deg": fov_config_msg.get("max_azimuth_deg"),
            "min_elevation_deg": fov_config_msg.get("min_elevation_deg", -36),
            "max_elevation_deg": fov_config_msg.get("max_elevation_deg", 36),
            "search_mode_active": fov_config_msg.get("search_mode_active", True),
            "track_mode_active": fov_config_msg.get("track_mode_active", False),
            "beams": [],
        }

        max_horizontal_range_km = 0.0
        if redis_client and agent_name:
            try:
                redis_key = f"{agent_name}_max_horizontal_range_km"
                stored_range = redis_client.get(redis_key)
                if stored_range:
                    max_horizontal_range_km = float(stored_range)
            except Exception:
                pass
        beams_data = fov_config_msg.get("beams", [])
        for beam_data in beams_data:
            beam = {
                "start_lat": beam_data.get("start_lat", 0.0),
                "start_lon": beam_data.get("start_lon", 0.0),
                "start_alt": beam_data.get("start_alt", 0.0),
                "end_lat": beam_data.get("end_lat", 0.0),
                "end_lon": beam_data.get("end_lon", 0.0),
                "end_alt": beam_data.get("end_alt", 0.0),
                "azimuth_deg": beam_data.get("azimuth_deg", 0.0),
                "elevation_deg": beam_data.get("elevation_deg", 0.0),
                "timestamp": beam_data.get("timestamp", fov_config["timestamp"]),
            }

            try:
                lat_diff = beam["end_lat"] - beam["start_lat"]
                lon_diff = beam["end_lon"] - beam["start_lon"]
                avg_lat = (beam["start_lat"] + beam["end_lat"]) / 2

                lat_dist_km = lat_diff * 111.0
                lon_dist_km = lon_diff * 111.0 * math.cos(math.radians(avg_lat))
                beam_range_km = math.sqrt(lat_dist_km**2 + lon_dist_km**2)

                beam["range_km"] = beam_range_km

                elevation_rad = math.radians(abs(beam["elevation_deg"]))
                if elevation_rad != 0:
                    horizontal_range_km = beam_range_km / math.cos(elevation_rad)
                else:
                    horizontal_range_km = beam_range_km

                max_horizontal_range_km = max(
                    max_horizontal_range_km, horizontal_range_km
                )
            except Exception:
                pass

            fov_config["beams"].append(beam)

        if max_horizontal_range_km > 0:
            fov_config["horizontal_range_km"] = max_horizontal_range_km

            if redis_client and agent_name:
                try:
                    redis_key = f"{agent_name}_max_horizontal_range_km"
                    redis_client.set(redis_key, str(max_horizontal_range_km))
                except Exception:
                    pass

        return fov_config

    except Exception as e:
        logger.error(f"Failed to parse structured FOV message: {e}")
        return None


def parse_fov_message(fov_msg: str, config: Dict[str, Any]) -> List[Dict[str, float]]:
    logger = get_logger(config["agent_name"])

    try:
        if not fov_msg or not fov_msg.strip():
            raise ValueError("Empty FOV message")

        parts = fov_msg.strip().split()
        if len(parts) < 3:
            raise ValueError(f"Insufficient FOV data: {len(parts)} parts")

        if parts[0].lower() != "fov":
            raise ValueError(f"Invalid FOV message format: {parts[0]}")

        beam_coords = []
        data_parts = parts[1:]
        azimuth_values = []

        if len(data_parts) % 2 != 0:
            data_parts = data_parts[:-1]

        for i in range(0, len(data_parts), 2):
            try:
                az = float(data_parts[i])
                el = float(data_parts[i + 1])

                azimuth_values.append(az)
                range_km = calculate_beam_range(el, config)

                beam_coords.append(create_beam_coordinate(az, el, range_km))

            except (ValueError, IndexError) as e:
                continue

        if not beam_coords:
            raise ValueError("No valid beam coordinates found")

        if azimuth_values:
            actual_az_min = min(azimuth_values)
            actual_az_max = max(azimuth_values)

            if FILTER_THRESHOLD or not config.get("config_timestamp"):
                config["azimuth_min"] = actual_az_min
                config["azimuth_max"] = actual_az_max

        if len(beam_coords) > config["max_beams"]:
            beam_coords = beam_coords[: config["max_beams"]]

        return beam_coords

    except:
        return []


def calculate_beam_range(elevation: float, config: Dict[str, Any]) -> float:
    try:
        base_range_km = config["horizontal_range_km"]

        elevation_rad = math.radians(abs(elevation))

        elevation_factor = math.cos(elevation_rad)

        adjusted_range = base_range_km * elevation_factor

        min_range = config.get("min_range_km", 0.1)
        return max(adjusted_range, min_range)

    except Exception as e:
        return config["horizontal_range_km"]


def calculate_max_range_from_elevation_range(
    min_elevation: float, max_elevation: float, horizontal_range_km: float
) -> float:
    """
    Calculate maximum range based on elevation range.
    The elevation closest to 0° gives the maximum range since range = horizontal_range * cos(elevation).
    """
    if min_elevation <= 0 <= max_elevation:
        return horizontal_range_km

    elevation_closest_to_zero = min(abs(min_elevation), abs(max_elevation))
    elevation_rad = math.radians(elevation_closest_to_zero)
    max_range = horizontal_range_km * math.cos(elevation_rad)

    return max_range


def is_beam_in_azimuth_range(beam: Dict[str, float], config: Dict[str, Any]) -> bool:
    if not FILTER_THRESHOLD:
        return True

    azimuth_min = config.get("azimuth_min")
    azimuth_max = config.get("azimuth_max")

    if azimuth_min is None or azimuth_max is None:
        return True

    is_in_range = azimuth_min <= beam["azimuth"] <= azimuth_max
    return is_in_range


def is_structured_beam_in_azimuth_range(
    beam: Dict[str, Any], config: Dict[str, Any]
) -> bool:
    if not FILTER_THRESHOLD:
        return True

    azimuth_min = config.get("azimuth_min")
    azimuth_max = config.get("azimuth_max")

    if azimuth_min is None or azimuth_max is None:
        return True

    is_in_range = azimuth_min <= beam["azimuth_deg"] <= azimuth_max
    return is_in_range


def transform_beam_to_geographic(
    beam: Dict[str, float], vehicle: Dict[str, Any], config: Dict[str, Any]
) -> Optional[Tuple[float, float]]:
    logger = get_logger(config["agent_name"])

    try:
        radar_forward_direction = (vehicle["heading_deg"] * -1) + config[
            "radar_mount_angle"
        ]
        adjusted_az = radar_forward_direction - beam["azimuth"]
        adjusted_az = (adjusted_az + 360) % 360

        az_rad = math.radians(adjusted_az)
        el_rad = math.radians(beam["elevation"])

        lat_offset = (
            config["horizontal_range_km"] * math.cos(az_rad) * DEGREES_PER_KM_LAT
        )
        lon_offset = (
            config["horizontal_range_km"]
            * math.sin(az_rad)
            / (111.0 * math.cos(math.radians(vehicle["position"][1])))
        )

        target_lat = vehicle["position"][1] + lat_offset
        target_lon = vehicle["position"][0] + lon_offset

        if not (-90 <= target_lat <= 90) or not (-180 <= target_lon <= 180):
            return None

        return target_lat, target_lon

    except Exception as e:
        logger.error(f"Beam transformation failed: {e}")
        return None


def create_geojson_feature_from_structured_beam(
    beam: Dict[str, Any], vehicle: Dict[str, Any], beam_id: int, config: Dict[str, Any]
) -> Dict[str, Any]:
    """Create GeoJSON feature from structured beam data"""
    logger = get_logger(config["agent_name"])

    try:
        start_coords = vehicle["position"]

        if beam.get("end_lat") is not None and beam.get("end_lon") is not None:
            end_coords = (beam["end_lon"], beam["end_lat"])
            beam_range_km = calculate_beam_range(beam["elevation_deg"], config)
        else:
            is_sim = os.getenv("IS_SIM", "false").lower() == "true"
            converted_yaw = (
                vehicle["heading_deg"] if is_sim else (vehicle["heading_deg"] * -1 + 90)
            )

            radar_forward_direction = converted_yaw + config["radar_mount_angle"]
            adjusted_az = radar_forward_direction + beam["azimuth_deg"]
            adjusted_az = (adjusted_az + 360) % 360

            az_rad = math.radians(adjusted_az)
            el_rad = math.radians(beam["elevation_deg"])

            beam_range_km = calculate_beam_range(beam["elevation_deg"], config)

            lat_offset = beam_range_km * math.cos(az_rad) * DEGREES_PER_KM_LAT
            lon_offset = (
                beam_range_km
                * math.sin(az_rad)
                / (111.0 * math.cos(math.radians(vehicle["position"][1])))
            )

            target_lat = vehicle["position"][1] + lat_offset
            target_lon = vehicle["position"][0] + lon_offset

            if not (-90 <= target_lat <= 90) or not (-180 <= target_lon <= 180):
                return None

            end_coords = [target_lon, target_lat]

        return {
            "type": "Feature",
            "geometry": {
                "type": "LineString",
                "coordinates": [start_coords, end_coords],
            },
            "properties": {
                GEOJSON_AZIMUTH: vehicle["heading_deg"]
                + beam["azimuth_deg"]
                + config["fov_offset"],
                GEOJSON_ELEVATION: beam["elevation_deg"],
                GEOJSON_BEAM_ID: beam_id,
                GEOJSON_VEHICLE_HEADING: vehicle["heading_deg"],
                GEOJSON_FOV_OFFSET: config["fov_offset"],
                GEOJSON_BEAM_TYPE: "scheduled_scan",
                GEOJSON_PLANNED_RANGE_KM: beam_range_km,
                GEOJSON_RANGE_SOURCE: "structured_data_enhanced",
                GEOJSON_DESCRIPTION: f"Radar beam {beam_id} (range: {beam_range_km:.2f}km, az: {beam['azimuth_deg']:.1f}°, el: {beam['elevation_deg']:.1f}°)",
                "start_altitude_m": vehicle.get("altitude_m", 0),
                "end_altitude_m": vehicle.get("altitude_m", 0),
                "timestamp": beam["timestamp"],
            },
        }

    except Exception as e:
        logger.error(f"Failed to create structured beam feature: {e}")
        return None


def create_geojson_feature(
    beam: Dict[str, float],
    vehicle: Dict[str, Any],
    beam_id: int,
    target_coords: Tuple[float, float],
    config: Dict[str, Any],
) -> Dict[str, Any]:
    return {
        "type": "Feature",
        "geometry": {
            "type": "LineString",
            "coordinates": [vehicle["position"], [target_coords[1], target_coords[0]]],
        },
        "properties": {
            GEOJSON_AZIMUTH: vehicle["heading_deg"]
            + beam["azimuth"]
            + config["fov_offset"],
            GEOJSON_ELEVATION: beam["elevation"],
            GEOJSON_BEAM_ID: beam_id,
            GEOJSON_VEHICLE_HEADING: vehicle["heading_deg"],
            GEOJSON_FOV_OFFSET: config["fov_offset"],
            GEOJSON_BEAM_TYPE: "scheduled_scan",
            GEOJSON_PLANNED_RANGE_KM: beam["range_km"],
            GEOJSON_RANGE_SOURCE: "calculated",
            GEOJSON_DESCRIPTION: f"Radar beam {beam_id} (range: {beam['range_km']:.2f}km)",
        },
    }


def process_structured_fov_data(
    fov_config: Dict[str, Any], config: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Process structured FOV configuration data"""
    logger = get_logger(config["agent_name"])

    try:
        vehicle = get_vehicle_state(config)
        if not vehicle:
            return None

        features = []

        for i, beam in enumerate(fov_config["beams"]):
            try:
                if not is_structured_beam_in_azimuth_range(beam, config):
                    continue

                feature = create_geojson_feature_from_structured_beam(
                    beam, vehicle, i, config
                )
                features.append(feature)

            except Exception as e:
                continue

        if not features:
            return None

        min_elevation = fov_config.get(
            "min_elevation_deg", config.get("elevation_min", -36.0)
        )
        max_elevation = fov_config.get(
            "max_elevation_deg", config.get("elevation_max", 36.0)
        )
        horizontal_range = config.get(
            "horizontal_range_km", DEFAULT_VISUALIZATION_RANGE_KM
        )

        max_range_km = calculate_max_range_from_elevation_range(
            min_elevation, max_elevation, horizontal_range
        )

        result = {
            "type": "FeatureCollection",
            "features": features,
            "properties": {
                GEOJSON_DATA_TYPE: "scheduled_radar_beams",
                GEOJSON_TIMESTAMP: fov_config["timestamp"],
                GEOJSON_BEAM_COUNT: len(features),
                GEOJSON_VEHICLE_HEADING: vehicle["heading_deg"],
                GEOJSON_FOV_OFFSET: config["fov_offset"],
                GEOJSON_DESCRIPTION: f"Radar scanning pattern ({len(features)} beams) - Structured Data",
                "fov_config": {
                    "min_azimuth_deg": fov_config.get(
                        "min_azimuth_deg", config.get("azimuth_min", -60.0)
                    ),
                    "max_azimuth_deg": fov_config.get(
                        "max_azimuth_deg", config.get("azimuth_max", 60.0)
                    ),
                    "min_elevation_deg": min_elevation,
                    "max_elevation_deg": max_elevation,
                    "max_range_km": max_range_km,
                    "search_mode_active": fov_config.get(
                        "search_mode_active", config.get("search_mode_active", True)
                    ),
                    "track_mode_active": fov_config.get(
                        "track_mode_active", config.get("track_mode_active", False)
                    ),
                },
            },
        }

        return result

    except Exception as e:
        logger.error(f"Structured FOV processing failed: {e}")
        return None


def process_fov_data(fov_msg: str, config: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    logger = get_logger(config["agent_name"])

    try:
        vehicle = get_vehicle_state(config)
        if not vehicle:
            return None

        has_structured_config = (
            config.get("beams_data") and len(config["beams_data"]) > 0
        )
        config_timestamp = config.get("config_timestamp", 0)
        current_time = time.time()
        max_config_age = 30.0

        if (
            has_structured_config
            and (current_time - config_timestamp) <= max_config_age
        ):
            complete_fov_config = {
                "beams": config["beams_data"],
                "timestamp": config_timestamp,
                "min_azimuth_deg": config.get("azimuth_min", -60.0),
                "max_azimuth_deg": config.get("azimuth_max", 60.0),
                "min_elevation_deg": config.get("elevation_min", -36.0),
                "max_elevation_deg": config.get("elevation_max", 36.0),
                "search_mode_active": config.get("search_mode_active", True),
                "track_mode_active": config.get("track_mode_active", False),
            }
            return process_structured_fov_data(complete_fov_config, config)

        beams = parse_fov_message(fov_msg, config)
        if not beams:
            return None

        beams = integrate_configuration_with_fov_data(beams, config)

        features = []

        for i, beam in enumerate(beams):
            try:
                if not is_beam_in_azimuth_range(beam, config):
                    continue

                target_coords = transform_beam_to_geographic(beam, vehicle, config)
                if target_coords:
                    feature = create_geojson_feature(
                        beam, vehicle, i, target_coords, config
                    )
                    features.append(feature)
                else:
                    continue

            except Exception as e:
                continue

        if not features:
            return None

        result = {
            "type": "FeatureCollection",
            "features": features,
            "properties": {
                GEOJSON_DATA_TYPE: "scheduled_radar_beams",
                GEOJSON_TIMESTAMP: time.time(),
                GEOJSON_BEAM_COUNT: len(features),
                GEOJSON_VEHICLE_HEADING: vehicle["heading_deg"],
                GEOJSON_FOV_OFFSET: config["fov_offset"],
                GEOJSON_DESCRIPTION: f"Radar scanning pattern ({len(features)} beams) - Legacy String Data",
            },
        }

        return result

    except Exception as e:
        logger.error(f"FOV processing failed: {e}")
        return None


def create_empty_geojson() -> Dict[str, Any]:
    """Create an empty GeoJSON FeatureCollection for clearing beam data"""
    return {
        "type": "FeatureCollection",
        "features": [],
        "properties": {
            GEOJSON_DATA_TYPE: "scheduled_radar_beams",
            GEOJSON_TIMESTAMP: time.time(),
            GEOJSON_BEAM_COUNT: 0,
            GEOJSON_DESCRIPTION: "No active radar beams",
        },
    }


def set_azimuth_threshold(
    config: Dict[str, Any], min_azimuth: float, max_azimuth: float
) -> None:
    if min_azimuth > max_azimuth:
        raise ValueError("min_azimuth cannot be greater than max_azimuth")
    if not (-180 <= min_azimuth <= 180) or not (-180 <= max_azimuth <= 180):
        raise ValueError("Azimuth values must be between -180 and 180 degrees")

    config["azimuth_min"] = min_azimuth
    config["azimuth_max"] = max_azimuth


def process_structured_beams_data(
    beams_data: List[Dict[str, Any]], config: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Process structured beam data from RadarFieldOfViewConfiguration message"""
    logger = get_logger(config["agent_name"])

    try:
        if not beams_data:
            return None

        vehicle_state = get_vehicle_state(config)
        if not vehicle_state:
            return None

        features = []

        for beam in beams_data:
            try:
                actual_range_km = beam.get(
                    "range_km",
                    config.get("horizontal_range_km", DEFAULT_VISUALIZATION_RANGE_KM),
                )

                beam_feature = {
                    "type": "Feature",
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [
                            [beam["start_lon"], beam["start_lat"], beam["start_alt"]],
                            [beam["end_lon"], beam["end_lat"], beam["end_alt"]],
                        ],
                    },
                    "properties": {
                        GEOJSON_AZIMUTH: beam["azimuth_deg"],
                        GEOJSON_ELEVATION: beam["elevation_deg"],
                        GEOJSON_BEAM_ID: len(features),
                        GEOJSON_VEHICLE_HEADING: vehicle_state.get("heading_deg", 0),
                        GEOJSON_FOV_OFFSET: config.get("fov_offset", 0),
                        GEOJSON_BEAM_TYPE: "scheduled_scan",
                        GEOJSON_PLANNED_RANGE_KM: actual_range_km,
                        GEOJSON_RANGE_SOURCE: "structured_data",
                        GEOJSON_DESCRIPTION: f"Radar beam {len(features)} (range: {actual_range_km:.2f}km, az: {beam['azimuth_deg']:.1f}°, el: {beam['elevation_deg']:.1f}°)",
                        "timestamp": beam["timestamp"],
                    },
                }
                features.append(beam_feature)

            except Exception as e:
                logger.error(f"Failed to process beam: {e}")
                continue

        if not features:
            return None

        geojson_data = {
            "type": "FeatureCollection",
            "features": features,
            "properties": {
                GEOJSON_DATA_TYPE: "scheduled_radar_beams",
                GEOJSON_TIMESTAMP: time.time(),
                GEOJSON_BEAM_COUNT: len(features),
                GEOJSON_VEHICLE_HEADING: vehicle_state.get("heading_deg", 0),
                GEOJSON_FOV_OFFSET: config.get("fov_offset", 0),
                GEOJSON_DESCRIPTION: f"Radar scanning pattern ({len(features)} beams) - Structured Configuration Data",
            },
        }

        return geojson_data

    except Exception as e:
        logger.error(f"Failed to process structured beams data: {e}")
        return None


def update_fov_config(
    new_config: Dict[str, Any], processor_config: Dict[str, Any]
) -> bool:
    """Update the FOV processor configuration with new settings"""
    logger = get_logger(processor_config["agent_name"])

    try:
        config_timestamp = new_config.get("timestamp", 0)
        current_time = time.time()
        max_age_seconds = 10.0

        if current_time - config_timestamp > max_age_seconds:
            return False

        if "beams" in new_config:
            redis_key = f"{processor_config['agent_name']}_max_horizontal_range_km"
            stored_max_range = 0.0

            try:
                stored_range = processor_config["redis_client"].get(redis_key)
                if stored_range:
                    stored_max_range = float(stored_range)
            except Exception:
                pass

            new_horizontal_range = new_config.get(
                "max_range_km", new_config.get("horizontal_range_km", 0.0)
            )

            final_horizontal_range = max(new_horizontal_range, stored_max_range)

            if final_horizontal_range == 0.0:
                final_horizontal_range = DEFAULT_VISUALIZATION_RANGE_KM

            try:
                processor_config["redis_client"].set(
                    redis_key, str(final_horizontal_range)
                )
            except Exception:
                pass

            processor_config.update(
                {
                    "azimuth_min": new_config.get(
                        "min_azimuth_deg", processor_config.get("azimuth_min")
                    ),
                    "azimuth_max": new_config.get(
                        "max_azimuth_deg", processor_config.get("azimuth_max")
                    ),
                    "elevation_min": new_config.get("min_elevation_deg", -90.0),
                    "elevation_max": new_config.get("max_elevation_deg", 90.0),
                    "search_mode_active": new_config.get("search_mode_active", False),
                    "track_mode_active": new_config.get("track_mode_active", False),
                    "beams_data": new_config.get("beams", []),
                    "config_timestamp": config_timestamp,
                    "horizontal_range_km": final_horizontal_range,
                }
            )
        else:
            redis_key = f"{processor_config['agent_name']}_max_horizontal_range_km"
            stored_max_range = 0.0

            try:
                stored_range = processor_config["redis_client"].get(redis_key)
                if stored_range:
                    stored_max_range = float(stored_range)
            except Exception:
                pass

            new_horizontal_range = new_config.get(
                "horizontal_range_km", new_config.get("visualization_range", 0.0)
            )

            final_horizontal_range = max(new_horizontal_range, stored_max_range)

            if final_horizontal_range == 0.0:
                final_horizontal_range = DEFAULT_VISUALIZATION_RANGE_KM

            try:
                processor_config["redis_client"].set(
                    redis_key, str(final_horizontal_range)
                )
            except Exception:
                pass

            processor_config.update(
                {
                    "azimuth_min": new_config.get(
                        "azimuth_min", processor_config.get("azimuth_min")
                    ),
                    "azimuth_max": new_config.get(
                        "azimuth_max", processor_config.get("azimuth_max")
                    ),
                    "radar_mount_angle": new_config.get(
                        "radar_mount_angle",
                        processor_config.get("radar_mount_angle", 0.0),
                    ),
                    "horizontal_range_km": final_horizontal_range,
                    "visualization_range": final_horizontal_range,
                    "max_beams": new_config.get(
                        "max_beams",
                        processor_config.get("max_beams", MAX_BEAMS_GENERATED),
                    ),
                    "fov_offset": new_config.get(
                        "fov_offset",
                        processor_config.get("fov_offset", DEFAULT_FOV_OFFSET),
                    ),
                    "config_timestamp": config_timestamp,
                }
            )

        return True

    except Exception as e:
        logger.error(f"Failed to update FOV configuration: {e}")
        return False


def get_configuration_from_redis(config: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Retrieve configuration data from Redis and validate its age"""
    logger = get_logger(config["agent_name"])

    try:
        redis_key = f"{config['agent_name']}_fov_configuration"
        config_data = config["redis_client"].get(redis_key)

        if not config_data:

            return None

        config_dict = json.loads(config_data)
        stored_timestamp = config_dict.get("stored_timestamp", 0)
        current_time = time.time()
        max_age_seconds = 30.0

        if current_time - stored_timestamp > max_age_seconds:

            return None

        return config_dict

    except Exception as e:
        logger.error(f"Failed to retrieve configuration from Redis: {e}")
        return None


def integrate_configuration_with_fov_data(
    fov_beams: List[Dict[str, float]], config: Dict[str, Any]
) -> List[Dict[str, float]]:
    """Integrate stored configuration data with real-time FOV data for enhanced processing"""
    logger = get_logger(config["agent_name"])

    try:
        stored_config = get_configuration_from_redis(config)
        if not stored_config:

            return fov_beams

        config_azimuth_min = stored_config.get("min_azimuth_deg")
        config_azimuth_max = stored_config.get("max_azimuth_deg")
        config_beams_data = stored_config.get("beams", [])

        if not config_beams_data:

            return fov_beams

        if config_azimuth_min is not None and config_azimuth_max is not None:
            config["azimuth_min"] = config_azimuth_min
            config["azimuth_max"] = config_azimuth_max

        config["beams_data"] = config_beams_data
        config["config_timestamp"] = stored_config.get("stored_timestamp", time.time())

        return fov_beams

    except Exception as e:
        logger.error(f"Failed to integrate configuration with FOV data: {e}")
        return fov_beams


def create_fov_processor(
    agent_name: str, redis_client: redis.StrictRedis
) -> Dict[str, Any]:
    return create_fov_processor_config(agent_name, redis_client)


def compute_fov_arc_envelope(
    agent_name: str, redis_client: redis.StrictRedis, default_range_km: float = 2.0
) -> Optional[Dict[str, Any]]:
    try:
        gps_key = REDIS_GPS_KEY_PATTERN.format(agent_name=agent_name)
        gps_data = redis_client.get(gps_key)
        imu_key = REDIS_IMU_KEY_PATTERN.format(agent_name=agent_name)
        imu_data = redis_client.get(imu_key)

        if not (gps_data and imu_data):
            return None

        gps_dict = json.loads(gps_data)
        imu_dict = json.loads(imu_data)

        # Support both raw (latitude/longitude) and transformed (lat/lon) formats
        drone_lat = gps_dict.get("lat") or gps_dict.get("latitude")
        drone_lon = gps_dict.get("lon") or gps_dict.get("longitude")
        drone_yaw = imu_dict.get("yaw", 0.0)

        if drone_lat is None or drone_lon is None:
            return None

        min_azimuth_deg = DEFAULT_AZ_MIN
        max_azimuth_deg = DEFAULT_AZ_MAX
        min_elevation_deg = 0
        max_elevation_deg = 0

        config_redis_key = f"{agent_name}_fov_configuration"
        config_data = redis_client.get(config_redis_key)

        if config_data:
            try:
                config_dict = json.loads(config_data)
                min_azimuth_deg = config_dict.get("min_azimuth_deg", DEFAULT_AZ_MIN)
                max_azimuth_deg = config_dict.get("max_azimuth_deg", DEFAULT_AZ_MAX)
                max_range_km = config_dict.get("max_range_km", default_range_km)
                min_elevation_deg = config_dict.get("min_elevation_deg", 0)
                max_elevation_deg = config_dict.get("max_elevation_deg", 0)
            except:
                max_range_km = default_range_km
        else:
            max_range_km = default_range_km

        max_range_km = min(max_range_km, 2.0)

        adjusted_max_range_km = max_range_km
        if not (min_elevation_deg <= 0 and max_elevation_deg >= 0):
            elevation_closest_to_zero = min(
                abs(min_elevation_deg), abs(max_elevation_deg)
            )
            elevation_ground_factor = math.cos(math.radians(elevation_closest_to_zero))
            adjusted_max_range_km = max_range_km * elevation_ground_factor

        is_sim = os.getenv("IS_SIM", "false").lower() == "true"
        converted_yaw = drone_yaw if is_sim else (drone_yaw * -1 + 90)

        radar_yaw_offset = int(
            os.getenv("DEFAULT_RADAR_YAW_OFFSET", str(DEFAULT_RADAR_YAW_OFFSET))
        )
        radar_forward_direction = converted_yaw + radar_yaw_offset
        radar_forward_direction = ((radar_forward_direction % 360) + 360) % 360

        arc_points = []
        num_points = 30

        for i in range(num_points + 1):
            fraction = i / num_points
            fov_azimuth = (
                min_azimuth_deg + (max_azimuth_deg - min_azimuth_deg) * fraction
            )
            azimuth_world = radar_forward_direction + fov_azimuth
            azimuth_rad = math.radians(azimuth_world)

            range_m = adjusted_max_range_km * 1000
            delta_north = range_m * math.cos(azimuth_rad)
            delta_east = range_m * math.sin(azimuth_rad)

            delta_lat = delta_north / 111320.0
            delta_lon = delta_east / (111320.0 * math.cos(math.radians(drone_lat)))

            point_lon = drone_lon + delta_lon
            point_lat = drone_lat + delta_lat
            arc_points.append([point_lon, point_lat])

        arc_points.append([drone_lon, drone_lat])
        arc_points.append(arc_points[0])

        return {"type": "Polygon", "coordinates": [arc_points]}

    except Exception as e:
        logger.error(f"Failed to compute FOV arc envelope for {agent_name}: {e}")
        return None
