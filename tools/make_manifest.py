#!/usr/bin/env python3
"""Release-time: rewrite manifest.json for a new version (sha256 and bytes of every listed file, page_build values).
Usage: python3 tools/make_manifest.py 1.2.0"""
import hashlib, json, os, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ver = sys.argv[1]
tag = f"xpc-v{ver}"
base = f"https://raw.githubusercontent.com/SpamFortress/xpc-bundle/{tag}/"
man = json.load(open(os.path.join(root, "manifest.json"), encoding="utf-8"))
plan = json.load(open(os.path.join(root, "page", "plan.json"), encoding="utf-8"))
steps = sorted(f"page/{n}" for n in os.listdir(os.path.join(root, "page")) if n[:2].isdigit() and n.endswith(".json"))
paths = [f["path"] for f in man["files"] if not (f["path"].startswith("page/") and f["path"][5:7].isdigit())]
for extra in steps + ["page/01-first.tsx"]:
    if extra not in paths:
        paths.append(extra)
if "tools/make_manifest.py" not in paths:
    paths.append("tools/make_manifest.py")
def sha(rel):
    b = open(os.path.join(root, rel), "rb").read()
    return hashlib.sha256(b).hexdigest(), len(b)
files = []
for rel in paths:
    h, n = sha(rel)
    files.append({"path": rel, "bytes": n, "sha256": h, "url": base + rel})
man.update(version=ver, tag=tag, base_url=base, files=files)
pb = man["page_build"]
pb["result_sha256"] = sha("page.min.tsx")[0]
pb["first_page_bytes"], pb["first_page_sha256"] = sha("page/01-first.tsx")[1], sha("page/01-first.tsx")[0]
pb["steps"] = steps
pb["pick_ready_after"] = plan.get("pick_ready_after", pb["pick_ready_after"])
pb["full_page_after"] = plan.get("full_page_after", pb["full_page_after"])
man["payloads"]["page_min_bytes"] = sha("page.min.tsx")[1]
json.dump(man, open(os.path.join(root, "manifest.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
open(os.path.join(root, "manifest.json"), "a").write("\n")
print(f"manifest {tag}: {len(files)} files")
