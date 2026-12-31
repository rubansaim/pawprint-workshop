// Runs before every command. Exit code 2 blocks it, and Claude sees the message.
import { readFileSync } from "node:fs";

let command = "deploy"; // can't read the request? Then block it.
try {
  command = JSON.parse(readFileSync(0, "utf8")).tool_input.command ?? command;
} catch {}

if (/deploy/i.test(command)) {
  console.error("Deploys are frozen for this session.");
  process.exit(2);
}
