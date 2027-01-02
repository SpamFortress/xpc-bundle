#!/usr/bin/env python3
"""Run all X Post Cleaner selftests in parallel across 19 time zones.

Usage:
  python3 tools/run_tz_matrix.py [--workers N] [--json /tmp/tz-matrix.json]

Each worker runs with TZ=<zone>, XPC_TZ=<zone>, and XPC_SKIP_TZ_REENTRY=1
so xpc_core.py does not redundantly nest its own 4-zone loop inside each of
the 19 parallel zones.
"""
import argparse
import concurrent.futures
import json
import os
import subprocess
import sys
import time

ZONES = [
    "America/Los_Angeles",
    "America/Denver",
    "America/Phoenix",
    "America/Chicago",
    "America/New_York",
    "America/St_Johns",
    "America/Anchorage",
    "Pacific/Honolulu",
    "Pacific/Pago_Pago",
    "Etc/GMT+12",
    "UTC",
    "Europe/London",
    "America/Sao_Paulo",
    "Asia/Kolkata",
    "Asia/Kathmandu",
    "Asia/Tokyo",
    "Australia/Sydney",
    "Pacific/Chatham",
    "Pacific/Kiritimati",
]

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS = os.path.join(ROOT, "scripts")

TESTS = [
    ("xpc_core", [sys.executable, os.path.join(SCRIPTS, "xpc_core.py"), "selftest", "--no-typecheck"]),
    ("xpc_v1253", [sys.executable, os.path.join(SCRIPTS, "xpc_v1253.py")]),
    ("xpc_accounts", [sys.executable, os.path.join(SCRIPTS, "xpc_accounts.py"), "selftest"]),
    ("xpc_guard", [sys.executable, os.path.join(SCRIPTS, "xpc_guard.py"), "selftest"]),
    ("xpc_kit", [sys.executable, os.path.join(SCRIPTS, "xpc_kit.py"), "selftest"]),
    ("xpc_report", [sys.executable, os.path.join(SCRIPTS, "xpc_report.py"), "selftest"]),
]


def run_zone(zone: str) -> dict:
    t0 = time.monotonic()
    env = dict(os.environ)
    env["TZ"] = zone
    env["XPC_TZ"] = zone
    env["XPC_SELFTEST_TZ_CHILD"] = "1"
    env.setdefault("XPC_NODE_TOOLS", "/workspace/xpc-node-tools")
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    results = {}
    ok = True
    failed = []
    for name, cmd in TESTS:
        st = time.monotonic()
        p = subprocess.run(cmd, env=env, cwd=ROOT, capture_output=True, text=True)
        dt = round(time.monotonic() - st, 2)
        rec = {"ok": p.returncode == 0, "rc": p.returncode, "sec": dt}
        if p.returncode != 0:
            ok = False
            failed.append(name)
            rec["stderr"] = (p.stderr or p.stdout or "")[-600:]
        results[name] = rec
    return {
        "zone": zone,
        "ok": ok,
        "failed": failed,
        "sec": round(time.monotonic() - t0, 2),
        "tests": results,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    t0 = time.monotonic()
    out = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        futs = {ex.submit(run_zone, z): z for z in ZONES}
        for fut in concurrent.futures.as_completed(futs):
            r = fut.result()
            out.append(r)
            status = "PASS" if r["ok"] else f"FAIL ({','.join(r['failed'])})"
            print(f"[{len(out):2d}/{len(ZONES)}] {r['zone']:22s} {status} ({r['sec']}s)", flush=True)

    order = {z: i for i, z in enumerate(ZONES)}
    out.sort(key=lambda r: order[r["zone"]])
    passed = sum(1 for r in out if r["ok"])
    summary = {
        "total_zones": len(ZONES),
        "passed_zones": passed,
        "failed_zones": len(ZONES) - passed,
        "wall_sec": round(time.monotonic() - t0, 2),
        "zones": out,
    }
    if args.json:
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump(summary, f, indent=2)
    print(f"SUMMARY: {passed}/{len(ZONES)} zones passed in {summary['wall_sec']}s", flush=True)
    raise SystemExit(0 if passed == len(ZONES) else 1)


if __name__ == "__main__":
    main()
