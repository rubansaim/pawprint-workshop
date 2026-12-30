import { chmodSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

/** Copies the live database into a `backups` folder beside it and returns the new file's path. */
export function backupTo(store, file) {
  const dir = join(dirname(file), "backups");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const target = join(dir, `pawprint-${store.now().replace(/[:.]/g, "-")}.db`);
  store.backup(target);
  chmodSync(target, 0o600);
  return target;
}
