// Release check: tsc --strict with the React types, the same check the canvas tool runs.
// Usage: XPC_NODE_TOOLS=<dir with typescript and @types/react> node tools/typecheck_page.js <file.tsx>...
// Each file is checked on its own. Exit 1 if any file has a diagnostic.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const tools = process.env.XPC_NODE_TOOLS || "/workspace/xpc-node-tools";
const tsc = path.join(tools, "node_modules", "typescript", "bin", "tsc");
const typeRoots = path.join(tools, "node_modules", "@types");
if (!fs.existsSync(tsc)) {
  console.log("page-typecheck skipped: typescript is not installed in " + tools);
  process.exit(0);
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: node tools/typecheck_page.js <file.tsx>...");
  process.exit(2);
}
// Real canvas kit typings when this box has them (the same ones the canvas tool checks against).
// XPC_KIT_TYPES can point at a grok/canvas folder. Otherwise strict stubs below stand in.
const kitCandidates = [
  process.env.XPC_KIT_TYPES || "",
  "/exec-daemon/agent-sdk/grok/canvas",
  path.join(os.homedir(), ".cursor/projects/workspace/canvases/node_modules/grok/canvas"),
].filter(Boolean);
const kitDir = process.env.XPC_KIT_TYPES === "none" ? undefined : kitCandidates.find((d) => fs.existsSync(path.join(d, "index.d.ts")));
const strictStub = `declare module "grok/canvas" {
  import type { JSX, ReactNode } from "react";
  export type { CSSProperties, ReactNode } from "react";
  export { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
  export interface SegmentedOption<T extends string = string> { value: T; label: string; count?: number }
  export function Segmented<T extends string = string>(props: { options: readonly (T | SegmentedOption<T>)[]; value: T; onChange: (value: T) => void }): JSX.Element;
  export interface SelectOption<T extends string = string> { value: T; label: string }
  export function Select<T extends string = string>(props: { label?: string; options: readonly (T | SelectOption<T>)[]; value: T; onChange: (value: T) => void; placeholder?: string; disabled?: boolean }): JSX.Element;
  export function Input(props: { label?: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: "text" | "number" }): JSX.Element;
  export function Button(props: { label: string; onClick: () => void; variant?: "primary" | "quiet"; disabled?: boolean }): JSX.Element | null;
  export function Toggle(props: { label?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }): JSX.Element;
  type Loose = (props: { children?: ReactNode; [key: string]: unknown }) => JSX.Element | null;
  export const Page: Loose, Section: Loose, Text: Loose, Callout: Loose, Table: Loose, Rows: Loose, Properties: Loose, BulletList: Loose, Status: Loose, Floating: Loose, BackToTop: Loose, TextLink: Loose;
  export function useGrokTheme(): any;
}
`;
console.log(kitDir ? "kit types: " + kitDir : "kit types: strict stubs" + (process.env.XPC_KIT_TYPES === "none" ? " (XPC_KIT_TYPES=none)" : " (no canvas kit typings found on this box)"));
let failed = false;
for (const file of files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xpc-tsc-"));
  const target = path.join(dir, "page.tsx");
  fs.copyFileSync(file, target);
  const include = ["page.tsx"];
  const paths = { react: [path.join(typeRoots, "react")], "react/*": [path.join(typeRoots, "react", "*")] };
  if (kitDir) {
    paths["grok/canvas"] = [path.join(kitDir, "index.d.ts")];
  } else {
    fs.writeFileSync(path.join(dir, "grok.d.ts"), strictStub);
    include.push("grok.d.ts");
  }
  fs.writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      strict: true, noEmit: true, pretty: false, jsx: "preserve", target: "es2022", module: "esnext",
      moduleResolution: "bundler", skipLibCheck: true, types: ["react"], typeRoots: [typeRoots],
      lib: ["es2022", "dom"], baseUrl: dir, paths,
    },
    include,
  }));
  const r = spawnSync(process.execPath, [tsc, "-p", path.join(dir, "tsconfig.json")], { encoding: "utf8" });
  const out = ((r.stdout || "") + (r.stderr || "")).trim();
  const label = path.basename(file);
  if (r.status !== 0) {
    failed = true;
    console.error("FAIL " + label);
    if (out) console.error(out);
  } else {
    console.log("ok " + label);
  }
}
process.exit(failed ? 1 : 0);
