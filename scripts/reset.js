// Puts the demo data back. Runs on this machine only; the shop has no reset over the web.
import { backupTo } from "../src/lib/backup.js";
import { createStore, databaseFile } from "../src/lib/store.js";

if (!process.argv.includes("--yes")) {
  console.error("This erases every order, cart and stock count (a backup is saved first; the owner password is kept).");
  console.error("To go ahead:                      npm run reset -- --yes");
  console.error("To start with no sample orders:   npm run reset -- --yes --no-sample-orders");
  process.exit(1);
}
const store = createStore({ file: databaseFile() });
console.log(`Backed up to ${backupTo(store, databaseFile())}`);
store.resetData({ sampleOrders: !process.argv.includes("--no-sample-orders") });
store.close();
console.log("Demo data reset.");
