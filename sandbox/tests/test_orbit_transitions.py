"""Tests for orbit entry/exit transitions and waypoint generation."""

import pytest
import math
import sys
from pathlib import Path

sandbox_path = Path(__file__).parent.parent
sys.path.insert(0, str(sandbox_path))

from commands.path_generator import (
    calculate_bearing_degrees,
    calculate_distance_meters,
    calculate_orbit_entry_point,
    calculate_orbit_exit_point,
    calculate_orbit_tangent_heading,
    generate_orbit_waypoints,
    angle_on_circle_from_position,
)
from commands.orbit_command import OrbitCommandExecutor
from sandbox_manager.plan_processor import (
    insert_transition_commands,
    populate_transition_params,
    populate_orbit_exit_transition_params,
)


class TestOrbitTangentHeading:
    """
    Test tangent heading calculation at points on orbit circle.

    Math angle convention: 0°=East, 90°=North, 180°=West, 270°=South
    NED heading convention: 0°=North, 90°=East, 180°=South, 270°=West

    For CCW orbit: tangent = angle + 90° (direction of travel)
    For CW orbit: tangent = angle - 90° (direction of travel)
    """

    def test_tangent_at_east_point_ccw(self):
        """CCW orbit at East (math 0°): tangent should point North (NED 0°)."""
        tangent = calculate_orbit_tangent_heading(0.0, clockwise=False)
        assert abs(tangent - 0.0) < 1.0 or abs(tangent - 360.0) < 1.0

    def test_tangent_at_east_point_cw(self):
        """CW orbit at East (math 0°): tangent should point South (NED 180°)."""
        tangent = calculate_orbit_tangent_heading(0.0, clockwise=True)
        assert abs(tangent - 180.0) < 1.0

    def test_tangent_at_north_point_ccw(self):
        """CCW orbit at North (math 90°): tangent should point West (NED 270°)."""
        tangent = calculate_orbit_tangent_heading(90.0, clockwise=False)
        assert abs(tangent - 270.0) < 1.0

    def test_tangent_at_north_point_cw(self):
        """CW orbit at North (math 90°): tangent should point East (NED 90°)."""
        tangent = calculate_orbit_tangent_heading(90.0, clockwise=True)
        assert abs(tangent - 90.0) < 1.0

    def test_tangent_at_west_point_ccw(self):
        """CCW orbit at West (math 180°): tangent should point South (NED 180°)."""
        tangent = calculate_orbit_tangent_heading(180.0, clockwise=False)
        assert abs(tangent - 180.0) < 1.0

    def test_tangent_at_west_point_cw(self):
        """CW orbit at West (math 180°): tangent should point North (NED 0°)."""
        tangent = calculate_orbit_tangent_heading(180.0, clockwise=True)
        assert abs(tangent - 0.0) < 1.0 or abs(tangent - 360.0) < 1.0

    def test_tangent_at_south_point_ccw(self):
        """CCW orbit at South (math 270°): tangent should point East (NED 90°)."""
        tangent = calculate_orbit_tangent_heading(270.0, clockwise=False)
        assert abs(tangent - 90.0) < 1.0

    def test_tangent_at_south_point_cw(self):
        """CW orbit at South (math 270°): tangent should point West (NED 270°)."""
        tangent = calculate_orbit_tangent_heading(270.0, clockwise=True)
        assert abs(tangent - 270.0) < 1.0


class TestOrbitEntryPoint:
    """Test optimal entry point calculation for smooth orbit entry."""

    def setup_method(self):
        """Set up test fixtures."""
        self.orbit_center = {
            "latitude": 48.310,
            "longitude": 11.910,
            "altitude": 100.0,
        }
        self.radius = 200.0

    def test_entry_from_south_ccw(self):
        """Approaching from South heading North, CCW orbit: entry on East side."""
        approach_position = {
            "latitude": 48.305,
            "longitude": 11.910,
            "altitude": 100.0,
        }

        entry_pos, entry_heading = calculate_orbit_entry_point(
            approach_position, self.orbit_center, self.radius, clockwise=False
        )

        assert entry_pos["longitude"] > self.orbit_center["longitude"]

        dist_to_center = calculate_distance_meters(
            entry_pos["latitude"],
            entry_pos["longitude"],
            self.orbit_center["latitude"],
            self.orbit_center["longitude"],
        )
        assert abs(dist_to_center - self.radius) < 5.0

        assert 315 < entry_heading or entry_heading < 45

    def test_entry_from_south_cw(self):
        """Approaching from South heading North, CW orbit: entry on West side."""
        approach_position = {
            "latitude": 48.305,
            "longitude": 11.910,
            "altitude": 100.0,
        }

        entry_pos, entry_heading = calculate_orbit_entry_point(
            approach_position, self.orbit_center, self.radius, clockwise=True
        )

        assert entry_pos["longitude"] < self.orbit_center["longitude"]

        dist_to_center = calculate_distance_meters(
            entry_pos["latitude"],
            entry_pos["longitude"],
            self.orbit_center["latitude"],
            self.orbit_center["longitude"],
        )
        assert abs(dist_to_center - self.radius) < 5.0

    def test_entry_from_west_ccw(self):
        """Approaching from West heading East, CCW orbit: entry on South side."""
        approach_position = {
            "latitude": 48.310,
            "longitude": 11.905,
            "altitude": 100.0,
        }

        entry_pos, entry_heading = calculate_orbit_entry_point(
            approach_position, self.orbit_center, self.radius, clockwise=False
        )

        assert entry_pos["latitude"] < self.orbit_center["latitude"]

    def test_entry_from_west_cw(self):
        """Approaching from West heading East, CW orbit: entry on North side."""
        approach_position = {
            "latitude": 48.310,
            "longitude": 11.905,
            "altitude": 100.0,
        }

        entry_pos, entry_heading = calculate_orbit_entry_point(
            approach_position, self.orbit_center, self.radius, clockwise=True
        )

        assert entry_pos["latitude"] > self.orbit_center["latitude"]


class TestOrbitExitPoint:
    """
    Test optimal exit point calculation for smooth orbit exit.

    For CCW orbit:
    - Tangent at angle A = A + 90° (math)
    - To exit with tangent pointing in direction D, need angle = D - 90°
    - E.g., to exit North (D=90°): angle = 0° (East point)

    For CW orbit:
    - Tangent at angle A = A - 90° (math)
    - To exit with tangent pointing in direction D, need angle = D + 90°
    - E.g., to exit North (D=90°): angle = 180° (West point)
    """

    def setup_method(self):
        """Set up test fixtures."""
        self.orbit_center = {
            "latitude": 48.310,
            "longitude": 11.910,
            "altitude": 100.0,
        }
        self.radius = 200.0

    def test_exit_to_north_ccw(self):
        """Target to North, CCW orbit: exit on East side (tangent points North)."""
        target_position = {
            "latitude": 48.320,
            "longitude": 11.910,
        }

        exit_pos, exit_heading = calculate_orbit_exit_point(
            self.orbit_center,
            self.radius,
            clockwise=False,
            target_position=target_position,
        )

        assert exit_pos["longitude"] > self.orbit_center["longitude"]

        dist_to_center = calculate_distance_meters(
            exit_pos["latitude"],
            exit_pos["longitude"],
            self.orbit_center["latitude"],
            self.orbit_center["longitude"],
        )
        assert abs(dist_to_center - self.radius) < 5.0

        assert 315 < exit_heading or exit_heading < 45

    def test_exit_to_north_cw(self):
        """Target to North, CW orbit: exit on West side (tangent points North)."""
        target_position = {
            "latitude": 48.320,
            "longitude": 11.910,
        }

        exit_pos, exit_heading = calculate_orbit_exit_point(
            self.orbit_center,
            self.radius,
            clockwise=True,
            target_position=target_position,
        )

        assert exit_pos["longitude"] < self.orbit_center["longitude"]

        assert 315 < exit_heading or exit_heading < 45

    def test_exit_to_east_ccw(self):
        """Target to East, CCW orbit: exit on South side (tangent points East)."""
        target_position = {
            "latitude": 48.310,
            "longitude": 11.920,
        }

        exit_pos, exit_heading = calculate_orbit_exit_point(
            self.orbit_center,
            self.radius,
            clockwise=False,
            target_position=target_position,
        )

        assert exit_pos["latitude"] < self.orbit_center["latitude"]

        assert 45 < exit_heading < 135


class TestOrbitWaypointGeneration:
    """Test orbit waypoint generation with proper ordering and yaw."""

    def test_ccw_waypoint_order(self):
        """CCW orbit: waypoints should progress counter-clockwise."""
        waypoints = generate_orbit_waypoints(
            center_lat=48.310,
            center_lon=11.910,
            altitude=100.0,
            radius=200.0,
            start_angle_deg=90.0,
            end_angle_deg=90.0,
            clockwise=False,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=1.0,
        )

        assert len(waypoints) >= 8

        first_angle = angle_on_circle_from_position(
            {"latitude": 48.310, "longitude": 11.910},
            waypoints[0]["global_position"],
        )
        mid_idx = len(waypoints) // 4
        mid_angle = angle_on_circle_from_position(
            {"latitude": 48.310, "longitude": 11.910},
            waypoints[mid_idx]["global_position"],
        )

        normalized_diff = (mid_angle - first_angle + 360) % 360
        assert normalized_diff > 0 and normalized_diff < 180

    def test_cw_waypoint_order(self):
        """CW orbit: waypoints should progress clockwise."""
        waypoints = generate_orbit_waypoints(
            center_lat=48.310,
            center_lon=11.910,
            altitude=100.0,
            radius=200.0,
            start_angle_deg=90.0,
            end_angle_deg=90.0,
            clockwise=True,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=1.0,
        )

        assert len(waypoints) >= 8

        first_angle = angle_on_circle_from_position(
            {"latitude": 48.310, "longitude": 11.910},
            waypoints[0]["global_position"],
        )
        mid_idx = len(waypoints) // 4
        mid_angle = angle_on_circle_from_position(
            {"latitude": 48.310, "longitude": 11.910},
            waypoints[mid_idx]["global_position"],
        )

        normalized_diff = (first_angle - mid_angle + 360) % 360
        assert normalized_diff > 0 and normalized_diff < 180

    def test_waypoints_have_yaw(self):
        """All orbit waypoints should have yaw in imu_data."""
        waypoints = generate_orbit_waypoints(
            center_lat=48.310,
            center_lon=11.910,
            altitude=100.0,
            radius=200.0,
            start_angle_deg=0.0,
            end_angle_deg=0.0,
            clockwise=False,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=1.0,
        )

        for wp in waypoints:
            assert "imu_data" in wp
            assert "yaw" in wp["imu_data"]
            assert 0 <= wp["imu_data"]["yaw"] < 360

    def test_waypoints_on_circle(self):
        """All waypoints should be on the orbit circle (within tolerance)."""
        center_lat, center_lon = 48.310, 11.910
        radius = 200.0

        waypoints = generate_orbit_waypoints(
            center_lat=center_lat,
            center_lon=center_lon,
            altitude=100.0,
            radius=radius,
            start_angle_deg=0.0,
            end_angle_deg=0.0,
            clockwise=False,
            speed_mps=12.0,
            update_rate=2.0,
            num_orbits=1.0,
        )

        for wp in waypoints:
            pos = wp["global_position"]
            dist = calculate_distance_meters(
                pos["latitude"], pos["longitude"], center_lat, center_lon
            )
            assert abs(dist - radius) < 5.0


class TestOrbitCommandExecutor:
    """Test OrbitCommandExecutor class."""

    def test_initialization(self):
        """Test executor initialization with valid params."""
        params = {
            "center_lat": 48.310,
            "center_lon": 11.910,
            "center_alt": 100.0,
            "radius": 200.0,
            "clockwise": False,
            "speed_mps": 12.0,
            "num_orbits": 2.0,
            "update_rate": 2.0,
        }

        executor = OrbitCommandExecutor("uav1", params)

        assert executor.center_lat == 48.310
        assert executor.center_lon == 11.910
        assert executor.radius == 200.0
        assert executor.clockwise is False
        assert executor.num_orbits == 2.0

    def test_calculate_entry(self):
        """Test entry calculation from executor."""
        params = {
            "center_lat": 48.310,
            "center_lon": 11.910,
            "center_alt": 100.0,
            "radius": 200.0,
            "clockwise": False,
            "speed_mps": 12.0,
            "update_rate": 2.0,
        }

        executor = OrbitCommandExecutor("uav1", params)
        start_pos = {"latitude": 48.305, "longitude": 11.910, "altitude": 100.0}

        entry_pos, entry_heading = executor.calculate_entry(start_pos)

        assert entry_pos is not None
        assert entry_heading is not None
        assert 0 <= entry_heading < 360

        assert executor.get_entry_info() is not None

    def test_initialize_waypoints(self):
        """Test waypoint initialization."""
        params = {
            "center_lat": 48.310,
            "center_lon": 11.910,
            "center_alt": 100.0,
            "radius": 200.0,
            "clockwise": False,
            "speed_mps": 12.0,
            "num_orbits": 1.0,
            "update_rate": 2.0,
        }

        executor = OrbitCommandExecutor("uav1", params)
        start_pos = {"latitude": 48.305, "longitude": 11.910, "altitude": 100.0}

        executor.initialize_waypoints(start_pos)

        assert len(executor.waypoints) > 0
        assert executor._current_waypoint_index == 0

    def test_on_command_start(self):
        """Test orbit status is set on command start."""
        params = {
            "center_lat": 48.310,
            "center_lon": 11.910,
            "center_alt": 100.0,
            "radius": 200.0,
            "clockwise": True,
            "speed_mps": 12.0,
            "update_rate": 2.0,
        }

        executor = OrbitCommandExecutor("uav1", params)
        updates = executor.on_command_start({})

        assert updates is not None
        assert updates["orbit_status"] == "active"
        assert updates["raw_orbit_data"]["radius"] == 200.0
        assert updates["raw_orbit_data"]["clockwise"] is True

    def test_on_command_end(self):
        """Test orbit status is cleared on command end."""
        params = {
            "center_lat": 48.310,
            "center_lon": 11.910,
            "center_alt": 100.0,
            "radius": 200.0,
            "clockwise": False,
            "speed_mps": 12.0,
            "update_rate": 2.0,
        }

        executor = OrbitCommandExecutor("uav1", params)
        updates = executor.on_command_end({})

        assert updates is not None
        assert updates["orbit_status"] is None
        assert updates["raw_orbit_data"] is None


class TestPlanProcessorOrbitTransitions:
    """Test plan processor handles orbit transitions correctly."""

    def test_transition_inserted_before_orbit(self):
        """Transition should be inserted between navigate and orbit."""
        commands = [
            {"id": 1, "type": "takeoff", "agent_id": "uav1", "params": {}},
            {
                "id": 2,
                "type": "navigate",
                "agent_id": "uav1",
                "params": {"waypoints": [{"latitude": 48.307, "longitude": 11.908}]},
            },
            {
                "id": 3,
                "type": "orbit",
                "agent_id": "uav1",
                "params": {
                    "center_lat": 48.310,
                    "center_lon": 11.910,
                    "radius": 200.0,
                    "clockwise": False,
                },
            },
        ]

        result = insert_transition_commands(commands)

        types = [cmd["type"] for cmd in result]
        assert types == ["takeoff", "navigate", "transition", "orbit"]

    def test_transition_inserted_after_orbit(self):
        """Transition should be inserted between orbit and navigate."""
        commands = [
            {
                "id": 1,
                "type": "orbit",
                "agent_id": "uav1",
                "params": {
                    "center_lat": 48.310,
                    "center_lon": 11.910,
                    "radius": 200.0,
                    "clockwise": True,
                },
            },
            {
                "id": 2,
                "type": "navigate",
                "agent_id": "uav1",
                "params": {"waypoints": [{"latitude": 48.320, "longitude": 11.915}]},
            },
        ]

        result = insert_transition_commands(commands)

        types = [cmd["type"] for cmd in result]
        assert types == ["orbit", "transition", "navigate"]

    def test_populate_transition_to_orbit(self):
        """Test populating transition params when next command is orbit."""
        commands = [
            {
                "id": 1,
                "type": "navigate",
                "agent_id": "uav1",
                "params": {"waypoints": [{"latitude": 48.307, "longitude": 11.908}]},
            },
            {
                "id": "transition_1_2",
                "type": "transition",
                "agent_id": "uav1",
                "params": {},
            },
            {
                "id": 2,
                "type": "orbit",
                "agent_id": "uav1",
                "params": {
                    "center_lat": 48.310,
                    "center_lon": 11.910,
                    "center_alt": 100.0,
                    "radius": 200.0,
                    "clockwise": False,
                },
            },
        ]

        start_position = {"latitude": 48.307, "longitude": 11.908, "altitude": 100.0}

        params = populate_transition_params(
            command_def=commands[1],
            start_position=start_position,
            start_heading=60.0,
            cmd_idx=1,
            plan_commands=commands,
        )

        assert params is not None
        assert "end_position" in params
        assert "end_heading" in params
        assert 0 <= params["end_heading"] < 360


class TestFullOrbitFlow:
    """Integration tests for complete orbit entry/exit flow."""

    def test_navigate_orbit_navigate_flow(self):
        """Test complete flow: Navigate → Orbit → Navigate."""
        commands = [
            {"id": 1, "type": "takeoff", "agent_id": "uav1", "params": {}},
            {
                "id": 2,
                "type": "navigate",
                "agent_id": "uav1",
                "params": {
                    "waypoints": [
                        {"latitude": 48.307, "longitude": 11.908, "altitude": 100.0}
                    ]
                },
            },
            {
                "id": 3,
                "type": "orbit",
                "agent_id": "uav1",
                "params": {
                    "center_lat": 48.310,
                    "center_lon": 11.910,
                    "center_alt": 100.0,
                    "radius": 200.0,
                    "clockwise": False,
                    "speed_mps": 12.0,
                    "num_orbits": 1.0,
                    "update_rate": 2.0,
                },
            },
            {
                "id": 4,
                "type": "navigate",
                "agent_id": "uav1",
                "params": {
                    "waypoints": [
                        {"latitude": 48.320, "longitude": 11.915, "altitude": 100.0}
                    ]
                },
            },
        ]

        result = insert_transition_commands(commands)

        types = [cmd["type"] for cmd in result]
        assert "transition" in types
        assert types.count("transition") >= 1

        orbit_executor = OrbitCommandExecutor("uav1", commands[2]["params"])

        approach_position = {"latitude": 48.307, "longitude": 11.908, "altitude": 100.0}
        entry_pos, entry_heading = orbit_executor.calculate_entry(approach_position)

        assert entry_pos is not None

        target_position = {"latitude": 48.320, "longitude": 11.915}
        exit_pos, exit_heading = orbit_executor.calculate_exit(target_position)

        assert exit_pos is not None

        orbit_executor.initialize_waypoints(entry_pos)

        assert len(orbit_executor.waypoints) > 0

        for wp in orbit_executor.waypoints:
            assert "global_position" in wp
            assert "imu_data" in wp
            assert "yaw" in wp["imu_data"]

    def test_heading_continuity_at_entry(self):
        """Entry heading should align with approach direction."""
        orbit_center = {"latitude": 48.310, "longitude": 11.910, "altitude": 100.0}
        radius = 200.0
        approach_pos = {"latitude": 48.305, "longitude": 11.910, "altitude": 100.0}

        entry_pos, entry_tangent = calculate_orbit_entry_point(
            approach_pos, orbit_center, radius, clockwise=False
        )

        approach_bearing = calculate_bearing_degrees(
            approach_pos["latitude"],
            approach_pos["longitude"],
            entry_pos["latitude"],
            entry_pos["longitude"],
        )

        heading_diff = abs(entry_tangent - approach_bearing)
        heading_diff = min(heading_diff, 360 - heading_diff)

        assert heading_diff < 90

    def test_heading_continuity_at_exit(self):
        """Exit heading should align with departure direction."""
        orbit_center = {"latitude": 48.310, "longitude": 11.910, "altitude": 100.0}
        radius = 200.0
        target_pos = {"latitude": 48.320, "longitude": 11.915}

        exit_pos, exit_tangent = calculate_orbit_exit_point(
            orbit_center, radius, clockwise=False, target_position=target_pos
        )

        departure_bearing = calculate_bearing_degrees(
            exit_pos["latitude"],
            exit_pos["longitude"],
            target_pos["latitude"],
            target_pos["longitude"],
        )

        heading_diff = abs(exit_tangent - departure_bearing)
        heading_diff = min(heading_diff, 360 - heading_diff)

        assert heading_diff < 90


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
