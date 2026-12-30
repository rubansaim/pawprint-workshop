import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createStore } from "../src/lib/store.js";
import { setPassword, signIn } from "../src/services/auth.js";
import { getCart, setLine } from "../src/services/cart.js";
import { getProduct } from "../src/services/inventory.js";
import { listOrders, placeOrder } from "../src/services/orders.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "pawprint-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const customer = { name: "A", email: "a@example.com", line1: "1", city: "C", postcode: "1", country: "US" };

function script(name, args, file, input = "") {
  return new Promise((resolve) => {
    const child = execFile(process.execPath, ["--disable-warning=ExperimentalWarning", join(ROOT, "scripts", name), ...args],
      { env: { ...process.env, DATABASE_FILE: file } }, (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr }));
    child.stdin.end(input);
  });
}

test("orders, stock and carts survive a restart", () => {
  const file = join(dir, "restart.db");
  let store = createStore({ file });
  setLine(store, "c", "perch", 1);
  placeOrder(store, { cartId: "c", customer, expectedTotal: 4049, checkoutKey: "k" });
  setLine(store, "d", "tun-tin", 3);
  store.close();
  store = createStore({ file });
  assert.equal(listOrders(store).total, 3);
  assert.equal(getProduct(store, "perch").stock, 0);
  assert.equal(getCart(store, "d").items[0].qty, 3);
  assert.equal(statSync(file).mode & 0o077, 0, "only this user can read the file");
  store.close();
});

test("a database from newer code is left alone", () => {
  const file = join(dir, "newer.db");
  const store = createStore({ file });
  store.run("PRAGMA user_version = 99");
  store.close();
  assert.throws(() => createStore({ file }), /version 99/);
});

test("two separate processes racing for the last item: exactly one wins, every round", async () => {
  const file = join(dir, "race.db");
  const store = createStore({ file });
  // Each buyer opens its own connection, says it is ready, and buys the moment it is told to.
  const buyer = `
    import { createStore } from ${JSON.stringify(new URL("../src/lib/store.js", import.meta.url).href)};
    import { placeOrder } from ${JSON.stringify(new URL("../src/services/orders.js", import.meta.url).href)};
    const store = createStore({ file: process.env.FILE });
    process.stdin.on("data", (round) => {
      const cartId = process.env.WHO + String(round).trim();
      let result = "won";
      try { placeOrder(store, { cartId, customer: ${JSON.stringify(customer)}, expectedTotal: 4049, checkoutKey: cartId }); }
      catch (error) { result = String(error.status ?? error.message); }
      console.log(result);
    });
    console.log("ready");`;
  const buyers = ["a", "b"].map((who) => {
    const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "--input-type=module", "-e", buyer], { env: { ...process.env, FILE: file, WHO: who } });
    child.stderr.pipe(process.stderr);
    const next = () => new Promise((resolve) => child.stdout.once("data", (d) => resolve(String(d).trim())));
    return { child, next };
  });
  await Promise.all(buyers.map((b) => b.next()));
  const winners = new Set();
  for (let round = 0; round < 25; round++) {
    store.run("UPDATE products SET stock = 1 WHERE id = 'perch'");
    for (const who of ["a", "b"]) setLine(store, who + round, "perch", 1);
    const answers = buyers.map((b) => b.next());
    const order = round % 2 ? buyers : [...buyers].reverse();
    for (const b of order) b.child.stdin.write(`${round}\n`);
    const results = await Promise.all(answers);
    assert.deepEqual([...results].sort(), ["409", "won"], `round ${round}`);
    winners.add(results.indexOf("won"));
    assert.equal(getProduct(store, "perch").stock, 0);
  }
  for (const b of buyers) b.child.kill();
  assert.equal(listOrders(store).total, 2 + 25);
  store.close();
});

test("set-password, backup and reset scripts", async () => {
  const file = join(dir, "scripts.db");
  assert.equal((await script("set-password.js", [], file, "short\n")).code, 1);
  assert.equal((await script("set-password.js", [], file, "long enough password\n")).code, 0);
  let store = createStore({ file });
  assert.ok(await signIn(store, "long enough password"));
  setLine(store, "c", "tun-tin", 1);
  placeOrder(store, { cartId: "c", customer, expectedTotal: 2449, checkoutKey: "k" });

  assert.equal((await script("reset.js", [], file)).code, 1, "does nothing without --yes");
  assert.equal(listOrders(store).total, 3);
  assert.equal((await script("backup.js", [], file)).code, 0);

  // The shop is still open here (`store`), and carries on with the fresh data.
  assert.equal((await script("reset.js", ["--yes", "--no-sample-orders"], file)).code, 0);
  assert.equal(listOrders(store).total, 0);
  assert.equal(getProduct(store, "tun-tin").stock, 40);
  assert.ok(await signIn(store, "long enough password"), "the owner password is kept");
  setLine(store, "c", "tun-tin", 1);
  assert.equal(placeOrder(store, { cartId: "c", customer, expectedTotal: 2449, checkoutKey: "k" }).id, "PW-1001");
  store.close();

  const backups = readdirSync(join(dir, "backups")).sort();
  assert.equal(backups.length, 2);
  store = createStore({ file: join(dir, "backups", backups[1]) });
  assert.equal(listOrders(store).total, 3, "the backup taken by reset still has the orders");
  store.close();
});
