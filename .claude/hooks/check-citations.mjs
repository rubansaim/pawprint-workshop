// Runs when an auditing agent tries to finish. Exit 2 sends it back to work with the message below.
// It checks that each quoted line really is in the file. It can't check that the conclusion is right.
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const sendBack = (problems) => {
  console.error(`Your report was not accepted.\n${problems.map((p) => `- ${p}`).join("\n")}\nOpen the files, correct the PROOF lines or drop the finding, then send the whole report again.`);
  process.exit(2);
};

let text = "";
for await (const chunk of process.stdin) text += chunk;
let report;
try {
  report = JSON.parse(text).last_assistant_message;
} catch {
  sendBack(["The checker couldn't read the report."]);
}
if (typeof report !== "string" || !report.trim()) sendBack(["The report is empty."]);

const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const squash = (s) => s.replace(/\s+/g, " ").trim();
const findings = report.split(/^[*\s]*FINDING\b/m).slice(1);
const problems = [];

if (!findings.length && !/^[*\s]*NO FINDINGS\b/m.test(report)) problems.push("Use the FINDING, RULE, PROOF form, or write NO FINDINGS.");

findings.forEach((finding, index) => {
  const where = `Finding ${index + 1}`;
  const proofs = [...finding.matchAll(/^[*\s-]*PROOF\b[*:\s]*`?([^\s:`]+):(\d+)`?\s*[-–—:]?\s*(`+)(.+?)\3\s*$/gm)];
  if (!proofs.length) problems.push(`${where} has no PROOF line in the form: path:line \`text\``);
  for (const [, path, number, , quote] of proofs) {
    const file = resolve(root, path);
    if (relative(root, file).startsWith("..")) {
      problems.push(`${where}: ${path} is outside the project.`);
      continue;
    }
    let lines;
    try {
      lines = readFileSync(file, "utf8").replace(/\n$/, "").split("\n");
    } catch {
      problems.push(`${where}: ${path} doesn't exist.`);
      continue;
    }
    const actual = lines[number - 1];
    if (actual === undefined) problems.push(`${where}: ${path} has ${lines.length} lines, so there is no line ${number}.`);
    else if (squash(actual) !== squash(quote)) {
      const real = lines.findIndex((l) => squash(l) === squash(quote)) + 1;
      problems.push(`${where}: ${path}:${number} doesn't say that.${real ? ` That text is on line ${real}.` : " That text isn't in the file."}`);
    }
  }
});

if (problems.length) sendBack(problems);
