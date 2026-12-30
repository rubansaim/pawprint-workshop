// Writes a consistent copy of the database. Prints log lines, because the live shop runs it on a schedule.
import { backupTo } from "../src/lib/backup.js";
import { createStore, databaseFile } from "../src/lib/store.js";

const say = (level, text) => console.log(`${new Date().toISOString()} ${level.padEnd(5)} backup ${text}`);
const started = performance.now();
const seconds = () => `${((performance.now() - started) / 1000).toFixed(1)}s`;

const store = createStore({ file: databaseFile() });
say("info", "started");
try {
  say("info", `finished ${seconds()} ${backupTo(store, databaseFile())}`);
} catch (error) {
  say("error", `failed ${seconds()} ${JSON.stringify(error.message)}`);
  process.exitCode = 1;
} finally {
  store.close();
}
