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

// Windows npm is npm.cmd. Node 20.12.2+ and 22 refuse to spawn a .cmd file
// unless `shell` is set (CVE-2024-27980): spawnSync then returns status null.
// `ci` is a fixed argument, not user input, so the shell is safe here.
const isWindows = process.platform === "win32";
const command = isWindows ? "npm.cmd" : "npm";
const result = spawnSync(command, ["ci"], {
  cwd: hostDir,
  stdio: "inherit",
  shell: isWindows,
});

if (result.status === null) {
  const detail = result.error
    ? result.error.message
    : result.signal
      ? `signal ${result.signal}`
      : "no exit status";
  console.error(`Failed to run npm ci in ${hostDir}: ${detail}`);
  process.exit(1);
}

process.exit(result.status);
