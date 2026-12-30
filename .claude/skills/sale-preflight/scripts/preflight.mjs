// Exits 1 when the shop isn't ready for a sale. A non-zero exit cancels the whole skill.
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const database = process.env.DATABASE_FILE ?? join(root, "data", "pawprint.db");
const HOUR = 3_600_000;

const checks = {
  "Tests pass": () => {
    const run = spawnSync("npm", ["test"], { cwd: root, encoding: "utf8" });
    if (run.status === 0) return "";
    const failed = [...new Set([...run.stdout.matchAll(/^✖ (?!failing tests)(.+?) \([\d.]+ms\)$/gm)].map((m) => m[1]))];
    return failed.length ? `failing: ${failed.join("; ")}` : "npm test did not finish";
  },
  "Backup from the last 24 hours": () => {
    let newest = 0;
    try {
      const dir = join(dirname(database), "backups");
      newest = Math.max(0, ...readdirSync(dir).filter((f) => f.endsWith(".db")).map((f) => statSync(join(dir, f)).mtimeMs));
    } catch {
      // no backups folder yet
    }
    if (!newest) return "there is no backup. Run: npm run backup";
    const hours = Math.floor((Date.now() - newest) / HOUR);
    return hours < 24 ? "" : `the newest is ${hours} hours old. Run: npm run backup`;
  },
};

let ready = true;
for (const [name, check] of Object.entries(checks)) {
  const problem = check();
  if (problem) ready = false;
  console.log(`${problem ? "✗" : "✓"} ${name}${problem ? `: ${problem}` : ""}`);
}
if (!ready) {
  console.log("\nNot ready for a sale, so the skill was cancelled.");
  process.exitCode = 1;
}
