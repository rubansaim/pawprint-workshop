// Sets the one owner password. Asks for it, or reads it from standard input: `npm run set-password < file`.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createStore, databaseFile } from "../src/lib/store.js";
import { MIN_PASSWORD, setPassword } from "../src/services/auth.js";

async function ask() {
  if (!process.stdin.isTTY) {
    let text = "";
    for await (const chunk of process.stdin.setEncoding("utf8")) text += chunk;
    return text.replace(/\r?\n$/, "");
  }
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  process.stdout.write(`New owner password (${MIN_PASSWORD}+ characters, not shown): `);
  const first = await prompt.question("");
  process.stdout.write("\nSame again: ");
  const second = await prompt.question("");
  process.stdout.write("\n");
  prompt.close();
  if (first !== second) throw new Error("Those didn't match. Nothing changed.");
  return first;
}

const store = createStore({ file: databaseFile() });
try {
  await setPassword(store, await ask());
  console.log("Owner password set. Every browser that was signed in has been signed out.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store.close();
}
