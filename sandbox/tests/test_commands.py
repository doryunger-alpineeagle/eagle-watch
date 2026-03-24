"""Tests for command executors."""

import pytest
import math

import sys
from pathlib import Path

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))

from commands import (
    TakeoffCommandExecutor,
    NavigationCommandExecutor,
    OrbitCommandExecutor,
    LandingCommandExecutor,
)


class TestTakeoffCommand:
    """Tests for takeoff command executor."""

    def test_takeoff_initialization(self):
        """Test takeoff command initialization."""
        executor = TakeoffCommandExecutor(
            "uav1",
            {
                "target_altitude": 100.0,
                "duration": 10.0,
                "update_rate": 2.0,
            },
        )
        assert executor.target_altitude == 100.0
        assert executor.duration == 10.0
        assert executor.update_rate == 2.0

    def test_takeoff_only_changes_altitude(self):
        """Test that takeoff only changes altitude, keeps position constant."""
        executor = TakeoffCommandExecutor(
            "uav1", {"target_altitude": 100.0, "duration": 10.0}
        )

        start_pos = {"latitude": 48.306, "longitude": 11.907, "altitude": 0.0}
        waypoints_start = list(executor.generate_waypoints(start_pos, 0.0))
        assert len(waypoints_start) == 1
        wp_start = waypoints_start[0]["global_position"]

        waypoints_mid = list(executor.generate_waypoints(start_pos, 5.0))
        assert len(waypoints_mid) == 1
        wp_mid = waypoints_mid[0]["global_position"]

        waypoints_end = list(executor.generate_waypoints(start_pos, 10.0))
        assert len(waypoints_end) == 1
        wp_end = waypoints_end[0]["global_position"]

        assert wp_start["latitude"] == wp_mid["latitude"] == wp_end["latitude"]
        assert wp_start["longitude"] == wp_mid["longitude"] == wp_end["longitude"]

        assert wp_start["altitude"] < wp_mid["altitude"] < wp_end["altitude"]
        assert abs(wp_end["altitude"] - 100.0) < 0.1


class TestNavigationCommand:
    """Tests for navigation command executor."""

    def test_navigation_initialization(self):
        """Test navigation command initialization."""
        executor = NavigationCommandExecutor(
            "uav1",
            {
                "waypoints": [
                    {"latitude": 48.307, "longitude": 11.908, "altitude": 120},
                    {"latitude": 48.308, "longitude": 11.909, "altitude": 120},
                ],
                "speed_mps": 12.0,
            },
        )
        assert len(executor.waypoints) == 2
        assert executor.speed_mps == 12.0

    def test_navigation_starts_from_current_position(self):
        """Test that navigation starts from current position, not first waypoint."""
        executor = NavigationCommandExecutor(
            "uav1",
            {
                "waypoints": [
                    {"latitude": 48.307, "longitude": 11.908, "altitude": 120},
                    {"latitude": 48.308, "longitude": 11.909, "altitude": 120},
                ],
                "speed_mps": 12.0,
            },
        )

        current_pos = {"latitude": 48.306, "longitude": 11.907, "altitude": 100}

        waypoints = list(executor.generate_waypoints(current_pos, 0.0))
        assert len(waypoints) == 1

        first_wp = waypoints[0]["global_position"]

        assert abs(first_wp["latitude"] - current_pos["latitude"]) < 0.0001
        assert abs(first_wp["longitude"] - current_pos["longitude"]) < 0.0001
        assert abs(first_wp["altitude"] - current_pos["altitude"]) < 0.1

    def test_navigation_path_generation(self):
        """Test that navigation generates smooth path."""
        executor = NavigationCommandExecutor(
            "uav1",
            {
                "waypoints": [
                    {"latitude": 48.307, "longitude": 11.908, "altitude": 120},
                    {"latitude": 48.308, "longitude": 11.909, "altitude": 120},
                ],
                "speed_mps": 12.0,
                "update_rate": 2.0,
            },
        )

        current_pos = {"latitude": 48.306, "longitude": 11.907, "altitude": 100}

        list(executor.generate_waypoints(current_pos, 0.0))

        assert len(executor.path_waypoints) > 0
        assert executor.duration is not None
        assert executor.duration > 0

    def test_navigation_requires_at_least_two_waypoints(self):
        """Test that navigation requires at least 2 waypoints."""
        with pytest.raises(ValueError, match="at least 2 waypoints"):
            NavigationCommandExecutor("uav1", {"waypoints": []})


class TestOrbitCommand:
    """Tests for orbit command executor."""

    def test_orbit_initialization(self):
        """Test orbit command initialization."""
        executor = OrbitCommandExecutor(
            "uav1",
            {
                "center_lat": 48.307,
                "center_lon": 11.908,
                "center_alt": 120.0,
                "radius": 200.0,
                "speed_mps": 12.0,
                "duration": 30.0,
                "num_orbits": 1.0,
                "update_rate": 2.0,
            },
        )
        assert executor.center_lat == 48.307
        assert executor.center_lon == 11.908
        assert executor.radius == 200.0

        start_pos = {"latitude": 48.305, "longitude": 11.908, "altitude": 120.0}
        executor.initialize_waypoints(start_pos)
        assert len(executor.waypoints) > 0

    def test_orbit_generates_circular_path(self):
        """Test that orbit generates waypoints around a circle."""
        executor = OrbitCommandExecutor(
            "uav1",
            {
                "center_lat": 48.307,
                "center_lon": 11.908,
                "center_alt": 120.0,
                "radius": 200.0,
                "speed_mps": 12.0,
                "duration": 30.0,
                "num_orbits": 1.0,
                "update_rate": 2.0,
            },
        )

        start_pos = {"latitude": 48.305, "longitude": 11.908, "altitude": 120.0}
        executor.initialize_waypoints(start_pos)

        wp_start = executor.waypoints[0]["global_position"]
        quarter_idx = len(executor.waypoints) // 4
        half_idx = len(executor.waypoints) // 2

        wp_quarter = executor.waypoints[quarter_idx]["global_position"]
        wp_half = executor.waypoints[half_idx]["global_position"]

        assert abs(wp_start["altitude"] - 120.0) < 0.1
        assert abs(wp_quarter["altitude"] - 120.0) < 0.1
        assert abs(wp_half["altitude"] - 120.0) < 0.1

        assert (
            abs(wp_start["latitude"] - wp_quarter["latitude"]) > 0.0001
            or abs(wp_start["longitude"] - wp_quarter["longitude"]) > 0.0001
        )

    def test_orbit_waypoints_have_yaw(self):
        """Test that orbit waypoints include yaw data."""
        executor = OrbitCommandExecutor(
            "uav1",
            {
                "center_lat": 48.307,
                "center_lon": 11.908,
                "center_alt": 120.0,
                "radius": 200.0,
                "speed_mps": 12.0,
                "num_orbits": 1.0,
                "update_rate": 2.0,
            },
        )

        start_pos = {"latitude": 48.305, "longitude": 11.908, "altitude": 120.0}
        executor.initialize_waypoints(start_pos)

        for wp in executor.waypoints:
            assert "imu_data" in wp
            assert "yaw" in wp["imu_data"]


class TestLandingCommand:
    """Tests for landing command executor."""

    def test_landing_initialization(self):
        """Test landing command initialization."""
        executor = LandingCommandExecutor(
            "uav1",
            {
                "home_lat": 48.306,
                "home_lon": 11.907,
                "home_alt": 0.0,
                "speed_mps": 12.0,
                "descent_speed_mps": 2.0,
            },
        )
        assert executor.home_lat == 48.306
        assert executor.home_lon == 11.907
        assert executor.home_alt == 0.0

    def test_landing_requires_home_position(self):
        """Test that landing requires home position."""
        with pytest.raises(ValueError, match="home_lat and home_lon"):
            LandingCommandExecutor("uav1", {"home_lon": 11.907})

    def test_landing_two_phases(self):
        """Test that landing has navigation and descent phases."""
        executor = LandingCommandExecutor(
            "uav1",
            {
                "home_lat": 48.306,
                "home_lon": 11.907,
                "home_alt": 0.0,
                "speed_mps": 12.0,
                "descent_speed_mps": 2.0,
            },
        )

        start_pos = {"latitude": 48.3085, "longitude": 11.9095, "altitude": 120.0}

        list(executor.generate_waypoints(start_pos, 0.0))

        assert executor.navigation_duration > 0
        assert executor.descent_duration > 0
        assert (
            executor.duration
            == executor.navigation_duration + executor.descent_duration
        )

    def test_landing_navigation_phase(self):
        """Test landing navigation phase moves to home."""
        executor = LandingCommandExecutor(
            "uav1",
            {
                "home_lat": 48.306,
                "home_lon": 11.907,
                "home_alt": 0.0,
                "speed_mps": 12.0,
                "descent_speed_mps": 2.0,
            },
        )

        start_pos = {"latitude": 48.3085, "longitude": 11.9095, "altitude": 120.0}

        wp_nav = list(executor.generate_waypoints(start_pos, 5.0))[0]["global_position"]

        dist_to_home = math.sqrt(
            (wp_nav["latitude"] - executor.home_lat) ** 2
            + (wp_nav["longitude"] - executor.home_lon) ** 2
        )
        dist_from_start = math.sqrt(
            (wp_nav["latitude"] - start_pos["latitude"]) ** 2
            + (wp_nav["longitude"] - start_pos["longitude"]) ** 2
        )

        assert dist_to_home < math.sqrt(
            (start_pos["latitude"] - executor.home_lat) ** 2
            + (start_pos["longitude"] - executor.home_lon) ** 2
        )

    def test_landing_descent_phase(self):
        """Test landing descent phase only changes altitude."""
        executor = LandingCommandExecutor(
            "uav1",
            {
                "home_lat": 48.306,
                "home_lon": 11.907,
                "home_alt": 0.0,
                "speed_mps": 12.0,
                "descent_speed_mps": 2.0,
            },
        )

        start_pos = {"latitude": 48.3085, "longitude": 11.9095, "altitude": 120.0}

        list(executor.generate_waypoints(start_pos, 0.0))

        descent_start_time = executor.navigation_duration + 1.0
        wp_desc_start = list(
            executor.generate_waypoints(start_pos, descent_start_time)
        )[0]["global_position"]
        wp_desc_end = list(
            executor.generate_waypoints(start_pos, executor.duration - 1.0)
        )[0]["global_position"]

        assert abs(wp_desc_start["latitude"] - executor.home_lat) < 0.0001
        assert abs(wp_desc_start["longitude"] - executor.home_lon) < 0.0001
        assert abs(wp_desc_end["latitude"] - executor.home_lat) < 0.0001
        assert abs(wp_desc_end["longitude"] - executor.home_lon) < 0.0001

        assert wp_desc_start["altitude"] > wp_desc_end["altitude"]
        assert wp_desc_end["altitude"] < executor.home_alt + 10.0
