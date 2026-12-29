// Lists every API route (method and full path) by reading app.js and the module route files.
// Used to prove that a restructuring moved code without changing the API:
//   node scripts/route-inventory.mjs > before.txt   (before)   ...   (after)   diff before.txt after.txt
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appSrc = fs.readFileSync(path.join(root, "src/app.js"), "utf8");

// import fooRouter from "./modules/foo/foo.routes.js"
const imports = Object.fromEntries(
  [...appSrc.matchAll(/import\s+(\w+)\s+from\s+"(\.\/modules\/[^"]+)"/g)].map(([, name, file]) => [name, path.join(root, "src", file)]),
);
// app.use("/api/foo", fooRouter)
const mounts = [...appSrc.matchAll(/app\.use\("(\/api\/[^"]*)",\s*(\w+)\)/g)].map(([, prefix, name]) => ({ prefix, file: imports[name] }));

const lines = [];
for (const { prefix, file } of mounts) {
  if (!file) continue;
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(/router\.(get|post|put|patch|delete)\(\s*(?:"([^"]*)"|`([^`]*)`)/g)) {
    const sub = m[2] ?? m[3];
    lines.push(`${m[1].toUpperCase().padEnd(6)} ${(prefix + (sub === "/" ? "" : sub)) || "/"}`);
  }
}
// routes registered directly in app.js (custom auth router and the better-auth wildcard)
lines.push("ALL    /api/auth* (better-auth handler)");
console.log([...new Set(lines)].sort().join("\n"));
