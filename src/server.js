import { createApp } from "./app.js";
import { createStore, databaseFile } from "./lib/store.js";
import { logRequest } from "./lib/log.js";
import { hasOwner } from "./services/auth.js";

const port = Number(process.env.PORT ?? 4173);
const store = createStore({ file: databaseFile() });
const app = createApp(store, { trustProxy: process.env.TRUST_PROXY === "1", log: logRequest });

app.listen(port, "127.0.0.1", () => {
  console.log(`Pawprint Supply on http://localhost:${port}`);
  console.log(`Owner's side on http://localhost:${port}/admin`);
  if (!hasOwner(store)) console.log("No owner password yet. Set one with: npm run set-password");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    app.close(() => {
      store.close();
      process.exit(0);
    });
    app.closeIdleConnections();
  });
}
