// Checks a blurb against the rules in SKILL.md that a script can judge. Usage: check.mjs <product id> "<blurb>"
import { readFileSync } from "node:fs";

const [id, blurb = ""] = process.argv.slice(2);
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const product = JSON.parse(readFileSync(`${root}/src/data/seed.json`, "utf8")).products.find((p) => p.id === id);
if (!product) {
  console.log(`Unknown product: ${id}`);
  process.exit(2);
}
const words = blurb.trim().split(/\s+/).filter(Boolean);
const sentences = blurb.trim().split(/(?<=[.?])\s+/).filter(Boolean);
const numbers = (text) => text.match(/\d+(\.\d+)?/g) ?? [];
const banned = ["perfect", "ultimate", "premium", "must-have", "furry friend", "elevate", "pamper"];
const problems = [
  (words.length < 14 || words.length > 26) && `${words.length} words; use 14 to 26`,
  sentences.length !== 2 && `${sentences.length} sentences; use 2`,
  blurb.includes("!") && "has an exclamation mark",
  ...banned.map((w) => blurb.toLowerCase().includes(w) && `uses "${w}"`),
  blurb.trim().toLowerCase().startsWith(product.name.toLowerCase()) && "starts with the product name",
  ...numbers(blurb).map((n) => !numbers(product.blurb).includes(n) && `${n} isn't in the product entry`),
].filter(Boolean);
console.log(problems.length ? problems.map((p) => `✗ ${p}`).join("\n") : "✓ passes");
process.exitCode = problems.length ? 1 : 0;
