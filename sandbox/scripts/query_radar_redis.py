#!/usr/bin/env python3
"""
Query Redis for Radar Beams–related keys. Run from repo root or sandbox dir:

  python sandbox/scripts/query_radar_redis.py
  python scripts/query_radar_redis.py   # from sandbox dir

Uses REDIS_HOST, REDIS_PORT from env or defaults localhost:6379.
"""

import json
import os
import sys


def main():
    try:
        import redis
    except ImportError:
        print("Install redis: pip install redis", file=sys.stderr)
        sys.exit(1)

    host = os.getenv("REDIS_HOST", "localhost")
    port = int(os.environ.get("REDIS_PORT", "6379"))
    print(f"Connecting to Redis at {host}:{port} ...")

    try:
        r = redis.StrictRedis(host=host, port=port, db=0, decode_responses=True)
        r.ping()
    except Exception as e:
        print(f"Redis connection failed: {e}")
        sys.exit(1)

    print()

    key = "sandbox_radar_beams"
    val = r.get(key)
    print(f"--- {key} ---")
    if val is None:
        print("(missing)")
    else:
        try:
            d = json.loads(val)
            print(json.dumps(d, indent=2))
        except json.JSONDecodeError:
            print(val)
    print()

    pattern = "*uav1*"
    keys = sorted(r.keys(pattern))
    print(f"--- Keys matching {pattern} ---")
    if not keys:
        print("(none)")
    else:
        for k in keys:
            print(f"  {k}")
    print()

    for name in ("uav1_beams_endpoints", "uav1_fov_configuration"):
        val = r.get(name)
        print(f"--- {name} ---")
        if val is None:
            print("(missing)")
        else:
            try:
                d = json.loads(val)
                if name == "uav1_fov_configuration" and isinstance(
                    d.get("beams"), list
                ):
                    print(f"  beams: {len(d['beams'])} items")
                    if d["beams"]:
                        b = d["beams"][0]
                        print(f"  first beam keys: {list(b.keys())}")
                elif name == "uav1_beams_endpoints":
                    print(f"  data: {repr(d.get('data', d))[:80]}...")
                    print(f"  timestamp: {d.get('timestamp')}")
                else:
                    print(
                        json.dumps(d, indent=2)[:600]
                        + ("..." if len(val) > 600 else "")
                    )
            except json.JSONDecodeError:
                print(val[:400], "..." if len(val) > 400 else "")
        print()

    print("Done.")


if __name__ == "__main__":
    main()
