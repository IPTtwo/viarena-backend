import { existsSync, readdirSync } from "node:fs";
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
for (const dir of ["src", "scripts"]) check(dir);
if (existsSync("tests")) check("tests");
console.log("All JavaScript syntax checks passed");
