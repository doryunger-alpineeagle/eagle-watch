"""
Configuration constants for the EagleWatch Sandbox Web GUI.
"""

SANDBOX_FRONTEND_CONNECTED_KEY = "sandbox:frontend_connected"
SANDBOX_AGENTS_OFFLINE_KEY = "sandbox:agents_offline"
SANDBOX_RADAR_BEAMS_KEY = "sandbox_radar_beams"

AGENT_COMPONENTS = [
    ("Battery", "battery"),
    ("Network", "silvus"),
    ("GPS", "gps"),
]

COMPONENT_ALIAS_TO_KEYWORD = {
    "battery": {
        "Healthy": "battery_ok",
        "Low": "battery_low",
        "Critical": "battery_critical",
    },
    "silvus": {
        "Healthy": "signal_ok",
        "Low": "signal_weak",
        "Critical": "signal_critical",
    },
    "gps": {
        "Healthy": "gps_health_ok",
        "Low": "gps_health_low",
        "Critical": "gps_health_critical",
    },
}

COMPONENT_KEYWORD_TO_ALIAS = {
    cat: {kw: alias for alias, kw in mapping.items()}
    for cat, mapping in COMPONENT_ALIAS_TO_KEYWORD.items()
}
