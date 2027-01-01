#!/usr/bin/env python3
"""Release-time: rewrite manifest.json for a new version (sha256 and bytes of every listed file, page_build values).
Usage: python3 tools/make_manifest.py 1.2.0"""
import hashlib, json, os, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ver = sys.argv[1]
tag = f"xpc-v{ver}"
base = f"https://raw.githubusercontent.com/SpamFortress/xpc-bundle/{tag}/"
man = json.load(open(os.path.join(root, "manifest.json"), encoding="utf-8"))
drop = {"page/plan.json", "page/regions.json", "tools/stage_plan.js", "page/01-first.tsx"}
paths = []
for f in man["files"]:
    rel = f["path"]
    if rel in drop:
        continue
    if rel.startswith("page/") and len(rel) > 6 and rel[5:7].isdigit() and rel.endswith(".json"):
        continue
    if not os.path.isfile(os.path.join(root, rel)):
        continue
    if rel not in paths:
        paths.append(rel)
for rel in ("page.min.tsx", "page.canvas.tsx", "scripts/xpc_core.py", "scripts/xpc_kit.py", "scripts/xpc_report.py", "scripts/xpc_accounts.py", "scripts/xpc_guard.py", "scripts/xpc_v1253.py", "README.md", "tools/make_manifest.py", "tools/shrink_page.js", "tools/typecheck_page.js"):
    if rel not in paths and os.path.isfile(os.path.join(root, rel)):
        paths.append(rel)
for rel in ("data/report_links.json",):  # 1.2.51: report form links and expected form labels
    if rel not in paths and os.path.isfile(os.path.join(root, rel)):
        paths.append(rel)
for fn in sorted(os.listdir(os.path.join(root, "playbooks")) if os.path.isdir(os.path.join(root, "playbooks")) else []):
    if fn.endswith(".md"):
        rel = "playbooks/" + fn
        if rel not in paths and os.path.isfile(os.path.join(root, rel)):
            paths.append(rel)

def sha(rel):
    b = open(os.path.join(root, rel), "rb").read()
    return hashlib.sha256(b).hexdigest(), len(b)

files = []
for rel in paths:
    h, n = sha(rel)
    files.append({"path": rel, "bytes": n, "sha256": h, "url": base + rel})
man.update(version=ver, tag=tag, base_url=base, files=files)
pb = man.setdefault("page_build", {})
pb["source"] = "page.canvas.tsx"
pb["result"] = "page.min.tsx"
pb["result_sha256"] = sha("page.min.tsx")[0]
pb["write"] = "page.min.tsx"
for k in ("first_page", "first_page_bytes", "first_page_sha256", "plan", "pick_ready_after", "full_page_after"):
    pb.pop(k, None)
pb["steps"] = []
man.setdefault("payloads", {})["page_min_bytes"] = sha("page.min.tsx")[1]
json.dump(man, open(os.path.join(root, "manifest.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
open(os.path.join(root, "manifest.json"), "a").write("\n")
print(f"manifest {tag}: {len(files)} files")
