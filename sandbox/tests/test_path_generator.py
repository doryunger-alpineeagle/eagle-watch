"""Tests for path generator utilities."""

import pytest
import math

import sys
from pathlib import Path

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))

from commands.path_generator import (
    calculate_distance_meters,
    generate_waypoints_between,
    generate_orbit_waypoints,
)


class TestPathGenerator:
    """Tests for path generator utilities."""

    def test_calculate_distance_meters(self):
        """Test distance calculation between two points."""
        lat1, lon1 = 48.306, 11.907
        lat2, lon2 = 48.307, 11.908

        distance = calculate_distance_meters(lat1, lon1, lat2, lon2)

        assert 100 < distance < 200

        assert calculate_distance_meters(lat1, lon1, lat1, lon1) < 0.1

    def test_generate_waypoints_between(self):
        """Test waypoint generation between two points."""
        start = {"latitude": 48.306, "longitude": 11.907, "altitude": 100.0}
        end = {"latitude": 48.307, "longitude": 11.908, "altitude": 120.0}

        waypoints = generate_waypoints_between(
            start, end, speed_mps=12.0, update_rate=2.0
        )

        assert len(waypoints) >= 2

        assert abs(waypoints[0]["latitude"] - start["latitude"]) < 0.0001
        assert abs(waypoints[0]["longitude"] - start["longitude"]) < 0.0001

        assert abs(waypoints[-1]["latitude"] - end["latitude"]) < 0.0001
        assert abs(waypoints[-1]["longitude"] - end["longitude"]) < 0.0001

        mid_index = len(waypoints) // 2
        mid_wp = waypoints[mid_index]

        assert start["latitude"] < mid_wp["latitude"] < end["latitude"]
        assert start["altitude"] < mid_wp["altitude"] < end["altitude"]

    def test_generate_waypoints_speed_based(self):
        """Test that waypoint count is based on speed and distance."""
        start = {"latitude": 48.306, "longitude": 11.907, "altitude": 100.0}
        end = {"latitude": 48.307, "longitude": 11.908, "altitude": 120.0}

        distance = calculate_distance_meters(
            start["latitude"], start["longitude"], end["latitude"], end["longitude"]
        )
        alt_diff = abs(end["altitude"] - start["altitude"])
        total_distance = math.sqrt(distance**2 + alt_diff**2)

        waypoints_slow = generate_waypoints_between(
            start, end, speed_mps=6.0, update_rate=2.0
        )
        waypoints_fast = generate_waypoints_between(
            start, end, speed_mps=12.0, update_rate=2.0
        )

        travel_time_slow = total_distance / 6.0
        travel_time_fast = total_distance / 12.0

        expected_waypoints_slow = int(travel_time_slow * 2.0) + 1
        expected_waypoints_fast = int(travel_time_fast * 2.0) + 1

        assert abs(len(waypoints_slow) - expected_waypoints_slow) <= 2
        assert abs(len(waypoints_fast) - expected_waypoints_fast) <= 2

    def test_generate_orbit_waypoints(self):
        """Test orbit waypoint generation."""
        center_lat, center_lon = 48.307, 11.908
        center_alt = 120.0
        radius = 200.0

        waypoints = generate_orbit_waypoints(
            center_lat, center_lon, center_alt, radius, speed_mps=12.0, update_rate=2.0
        )

        assert len(waypoints) >= 10

        for wp in waypoints:
            assert abs(wp["altitude"] - center_alt) < 0.1

        for wp in waypoints:
            distance = calculate_distance_meters(
                center_lat, center_lon, wp["latitude"], wp["longitude"]
            )
            assert abs(distance - radius) < 50

    def test_generate_orbit_multiple_orbits(self):
        """Test orbit generation for multiple orbits."""
        center_lat, center_lon = 48.307, 11.908
        center_alt = 120.0
        radius = 200.0

        waypoints_1 = generate_orbit_waypoints(
            center_lat,
            center_lon,
            center_alt,
            radius,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=1.0,
        )

        waypoints_2 = generate_orbit_waypoints(
            center_lat,
            center_lon,
            center_alt,
            radius,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=2.0,
        )

        assert len(waypoints_2) > len(waypoints_1)
        assert abs(len(waypoints_2) - 2 * len(waypoints_1)) < 10

    def test_generate_waypoints_very_close_points(self):
        """Test waypoint generation for very close points."""
        start = {"latitude": 48.306, "longitude": 11.907, "altitude": 100.0}
        end = {"latitude": 48.306001, "longitude": 11.907001, "altitude": 100.1}

        waypoints = generate_waypoints_between(
            start, end, speed_mps=12.0, update_rate=2.0
        )

        assert len(waypoints) >= 1
        assert abs(waypoints[-1]["latitude"] - end["latitude"]) < 0.0001
