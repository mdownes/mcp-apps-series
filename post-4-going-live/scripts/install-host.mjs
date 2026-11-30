// Local `npm install` also installs the shared test host, same as posts 1–3.
// Render sets RENDER=true and does not need that host (rootDir is this folder).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.RENDER === "true") {
  process.exit(0);
}

const hostDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../host");
if (!existsSync(path.join(hostDir, "package.json"))) {
  process.exit(0);
}

const command = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(command, ["ci"], { cwd: hostDir, stdio: "inherit" });
process.exit(result.status ?? 1);
