import json
import logging
import os
from typing import Any, Dict, Optional

from gcs_types import MessageType
from gcs_be.utils.agent_data_processor import process_agent_status


class SwarmHandlerMixin:
    """Mixin class for swarm-related operations."""

    def process_swarm_mission_data(self, swarm_data: Dict[str, Any]) -> Dict[str, Any]:
        """Process swarm mission data with orbit persistence logic."""
        agents = swarm_data.get("agents", [])
        agents = sorted(agents)

        current_swarm_orbit = self.redis_client.get("current_swarm_orbit")

        if current_swarm_orbit:
            stored_data = json.loads(current_swarm_orbit.decode("utf-8"))
            stored_agent = stored_data.get("agent")

            agent_data = self.redis_client.get(stored_agent + "_agent_status")
            if agent_data and isinstance(agent_data, bytes):
                agent_data = json.loads(agent_data)
                additional_features = agent_data.get("additional_features", {})

                if additional_features.get("orbit"):
                    orbit_data = additional_features["orbit"]
                    if all(
                        key in orbit_data for key in ["lon", "lat", "radius", "alt"]
                    ):
                        final_orbit = {
                            "lon": orbit_data["lon"],
                            "lat": orbit_data["lat"],
                            "radius": orbit_data["radius"],
                            "alt": orbit_data["alt"],
                        }
                        swarm_data["orbit"] = final_orbit

                        updated_data = {
                            "orbit_data": final_orbit,
                            "agent": stored_agent,
                            "retries": 0,
                        }
                        self.redis_client.set(
                            "current_swarm_orbit", json.dumps(updated_data)
                        )
                        return swarm_data
                else:
                    self.redis_client.delete("current_swarm_orbit")
            else:
                self.redis_client.delete("current_swarm_orbit")

        orbit = None
        lowest_altitude = float("inf")
        chosen_agent = None

        for agent_id in agents:
            agent_data = self.redis_client.get(agent_id + "_agent_status")
            if agent_data and isinstance(agent_data, bytes):
                agent_data = json.loads(agent_data)
                additional_features = agent_data.get("additional_features", {})

                if additional_features.get("orbit"):
                    orbit_data = additional_features["orbit"]
                    if all(
                        key in orbit_data for key in ["lon", "lat", "radius", "alt"]
                    ):
                        if orbit is None:
                            orbit = {
                                "lon": orbit_data["lon"],
                                "lat": orbit_data["lat"],
                                "radius": orbit_data["radius"],
                            }
                            lowest_altitude = orbit_data["alt"]
                            chosen_agent = agent_id
                        else:
                            if orbit_data["alt"] < lowest_altitude:
                                lowest_altitude = orbit_data["alt"]

        if orbit is not None and chosen_agent is not None:
            final_orbit = {
                "lon": orbit["lon"],
                "lat": orbit["lat"],
                "radius": orbit["radius"],
                "alt": lowest_altitude,
            }

            redis_data = {
                "orbit_data": final_orbit,
                "agent": chosen_agent,
                "retries": 0,
            }
            self.redis_client.set("current_swarm_orbit", json.dumps(redis_data))

            swarm_data["orbit"] = final_orbit
        else:
            self.redis_client.delete("current_swarm_orbit")

            if "orbit" in swarm_data:
                del swarm_data["orbit"]

        return swarm_data

    def update_agent_mission_data(
        self, swarm_data: Dict[str, Any], agent_data: Any
    ) -> Dict[str, Any]:
        """Update individual agent mission data (for non-swarm mode)."""
        if "orbit" in swarm_data:
            del swarm_data["orbit"]
        if "geofence" in swarm_data:
            del swarm_data["geofence"]

        return swarm_data

    def get_latest_swarm_status(self, agent_id: Optional[str] = None) -> Dict[str, Any]:
        """Get the latest swarm status."""
        if agent_id:
            swarm_status = self.redis_client.hget("swarm_data", agent_id)
            active_nodes = self.redis_client.get("active_nodes")
            if swarm_status and isinstance(swarm_status, bytes):
                json_swarm_status = json.loads(swarm_status)
                is_swarm_mode = os.getenv("IS_SWARM_MODE", "true").lower() == "true"
                if is_swarm_mode:
                    json_swarm_status = self.process_swarm_mission_data(
                        json_swarm_status
                    )
                use_visnav = os.getenv("USE_VISNAV", "false").lower() == "true"
                for agent in json_swarm_status["agents"]:
                    agent_data = self.redis_client.get(agent + "_agent_status")
                    if agent_data and isinstance(agent_data, bytes):
                        agent_data = json.loads(agent_data)
                        agent_data = process_agent_status(agent_data)
                        if not use_visnav:
                            agent_data.pop("visnav_status", None)
                            agent_data.pop("visnav_position", None)
                        if not is_swarm_mode:
                            json_swarm_status[agent] = agent_data
                            json_swarm_status = self.update_agent_mission_data(
                                json_swarm_status, agent_data
                            )
                        else:
                            if "additional_features" in agent_data:
                                agent_data_copy = agent_data.copy()
                                if "orbit" in agent_data_copy["additional_features"]:
                                    del agent_data_copy["additional_features"]["orbit"]
                                if "geofence" in agent_data_copy["additional_features"]:
                                    del agent_data_copy["additional_features"][
                                        "geofence"
                                    ]
                                json_swarm_status[agent] = agent_data_copy
                            else:
                                json_swarm_status[agent] = agent_data

                if active_nodes and isinstance(active_nodes, bytes):
                    active_nodes = json.loads(active_nodes)
                    json_swarm_status["active_nodes"] = active_nodes
                else:
                    json_swarm_status["active_nodes"] = []

                discoverable_agents = self.redis_client.get("discoverable_agents")
                if discoverable_agents and isinstance(discoverable_agents, bytes):
                    discoverable_agents = json.loads(discoverable_agents)
                    json_swarm_status["discoverable_agents"] = discoverable_agents
                else:
                    json_swarm_status["discoverable_agents"] = []

                silvus_data = self.redis_client.get("silvus_nodes_data")
                if silvus_data:
                    try:
                        if isinstance(silvus_data, bytes):
                            silvus_data = silvus_data.decode("utf-8")
                        silvus_payload = json.loads(silvus_data)
                        json_swarm_status["silvus_nodes_data"] = silvus_payload.get(
                            "nodes", {}
                        )
                        json_swarm_status["silvus_status"] = silvus_payload.get(
                            "status", "active"
                        )
                    except (json.JSONDecodeError, KeyError, TypeError):
                        json_swarm_status["silvus_status"] = "system_down"
                else:
                    json_swarm_status["silvus_status"] = "system_down"
                return {
                    "data": json_swarm_status,
                    "type": MessageType.SWARM_STATUS,
                }

        fallback_data = {"agents": [], "active_nodes": [], "discoverable_agents": []}

        discoverable_agents = self.redis_client.get("discoverable_agents")
        if discoverable_agents and isinstance(discoverable_agents, bytes):
            discoverable_agents = json.loads(discoverable_agents)
            fallback_data["discoverable_agents"] = discoverable_agents

        silvus_data = self.redis_client.get("silvus_nodes_data")
        if silvus_data:
            try:
                if isinstance(silvus_data, bytes):
                    silvus_data = silvus_data.decode("utf-8")
                silvus_payload = json.loads(silvus_data)
                fallback_data["silvus_nodes_data"] = silvus_payload.get("nodes", {})
                fallback_data["silvus_status"] = silvus_payload.get("status", "active")
            except (json.JSONDecodeError, KeyError, TypeError):
                fallback_data["silvus_status"] = "system_down"
        else:
            fallback_data["silvus_status"] = "system_down"

        return {
            "type": MessageType.SWARM_STATUS,
            "data": fallback_data,
        }

    def update_pushed_mission(self, swarm_id: str, missions_data: dict) -> None:
        """Update pushed mission data."""
        pushed_missions_data = missions_data.get("pushed_missions")
        swarm_data = self.redis_client.hget("swarm_data", swarm_id)
        if swarm_data and isinstance(swarm_data, bytes):
            swarm_data = json.loads(swarm_data)
        if pushed_missions_data and isinstance(pushed_missions_data, list):
            pushed_missions = self.redis_client.hget("pushed_missions", swarm_id)
            if pushed_missions:
                if type(pushed_missions) == bytes:
                    pushed_missions = json.loads(pushed_missions)
                else:
                    pushed_missions = {}
            for pushed_mission_data in pushed_missions_data:
                command = pushed_mission_data.get("command")
                command_type = command.get("command_type")
                payload = command.get("payload")
                if command_type == "STOP_PUSHED_MISSION":
                    swarm_data = self.redis_client.hget("swarm_data", swarm_id)
                    if swarm_data and isinstance(swarm_data, bytes):
                        swarm_data = json.loads(swarm_data)
                        swarm_data["status"] = "mission_stopped"
                        self.redis_client.hset(
                            "swarm_data", swarm_id, json.dumps(swarm_data)
                        )

                if isinstance(pushed_missions, dict):
                    pushed_missions[command_type] = {
                        "command": {
                            "command_type": command_type,
                            "payload": payload,
                        },
                        "minimum_waypoint": pushed_mission_data.get("minimum_waypoint"),
                        "deployed_agents": pushed_mission_data.get(
                            "deployed_agents", []
                        ),
                        "exception_agents": pushed_mission_data.get(
                            "exception_agents", []
                        ),
                        "id": pushed_mission_data.get("id"),
                    }
                self.redis_client.hset(
                    "pushed_missions",
                    swarm_id,
                    json.dumps(pushed_missions),
                )
