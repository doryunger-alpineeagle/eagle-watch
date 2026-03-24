#!/usr/bin/env python3
"""
CLI entrypoint for sandbox injection profile (optional).

The real API is in sandbox_manager.injection_profile_client: the GUI or any
in-process Python code in the same container should import and call
get_profile(), set_profile(), load_options() directly. This script is only
for manual/shell use.
"""

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sandbox_manager.injection_profile_client import (
    get_profile,
    set_profile,
    get_redis_client,
)


def main():
    ap = argparse.ArgumentParser(
        description="Read or update sandbox injection profile in Redis (CLI)."
    )
    ap.add_argument("--get", action="store_true", help="Print current profile (JSON)")
    ap.add_argument(
        "--options",
        action="store_true",
        help="With --get, include allowed keywords per category",
    )
    ap.add_argument(
        "--set",
        action="store_true",
        dest="set_",
        help="Merge JSON from stdin into profile and write Redis",
    )
    ap.add_argument("--gps", type=str, metavar="KEYWORD", help="Set gps keyword")
    ap.add_argument(
        "--battery", type=str, metavar="KEYWORD", help="Set battery keyword"
    )
    ap.add_argument("--silvus", type=str, metavar="KEYWORD", help="Set silvus keyword")
    ap.add_argument(
        "--connection", type=str, metavar="KEYWORD", help="Set connection keyword"
    )
    drain_grp = ap.add_mutually_exclusive_group()
    drain_grp.add_argument(
        "--battery-drain",
        action="store_true",
        help="Enable battery drain when no battery keyword is set (default: off)",
    )
    drain_grp.add_argument(
        "--no-battery-drain",
        action="store_true",
        help="Disable battery drain (default)",
    )
    args = ap.parse_args()

    try:
        r = get_redis_client()
        r.ping()
    except Exception as e:
        sys.stderr.write(f"Redis connection failed: {e}\n")
        sys.exit(1)

    if args.get:
        out = get_profile(r, with_options=args.options)
        print(json.dumps(out, indent=2))
        return

    if args.set_:
        try:
            inp = sys.stdin.read()
            update = json.loads(inp) if inp.strip() else {}
        except Exception as e:
            sys.stderr.write(f"Invalid JSON on stdin: {e}\n")
            sys.exit(1)
        out = set_profile(update, redis_client=r)
        print(json.dumps(out, indent=2))
        return

    update = {}
    if args.gps is not None:
        update["gps"] = args.gps
    if args.battery is not None:
        update["battery"] = args.battery
    if args.silvus is not None:
        update["silvus"] = args.silvus
    if args.connection is not None:
        update["connection"] = args.connection
    if args.battery_drain:
        update["battery_drain_enabled"] = True
    if args.no_battery_drain:
        update["battery_drain_enabled"] = False

    if not update:
        ap.print_help()
        sys.exit(0)

    out = set_profile(update, redis_client=r)
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
