// The condition. No changes? End with an error, and Claude Code stops the skill before the model runs.
import { execSync } from "node:child_process";
const run = (command) => execSync(command, { encoding: "utf8" });
const changed = run("git status --porcelain");
if (!changed.trim()) {
  console.error("Nothing has changed. Skipping the review.");
  process.exit(1);
}
console.log(changed + run("git diff HEAD"));
