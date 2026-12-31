// The condition. No changes? End with an error, and Claude Code stops the skill before the model runs.
import { execSync } from "node:child_process";
const diff = execSync("git diff HEAD", { encoding: "utf8" });
if (!diff.trim()) {
  console.error("Nothing has changed. Skipping the review.");
  process.exit(1);
}
console.log(diff);
