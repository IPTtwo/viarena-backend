import { readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
function check(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) check(path);
    else if (path.endsWith(".js"))
      execFileSync(process.execPath, ["--check", path], { stdio: "inherit" });
  }
}
execFileSync(process.execPath, ["--check", "server.js"]);
for (const dir of [
  "src",
  "routes",
  "controllers",
  "services",
  "validators",
  "models",
  "scripts",
  "tests",
])
  check(dir);
console.log("All JavaScript syntax checks passed");
