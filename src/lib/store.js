import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { DROP_SHOP_TABLES, OWNER_TABLES, SCHEMA_VERSION, SHOP_TABLES, UPGRADES } from "./schema.js";

const SEED_URL = new URL("../data/seed.json", import.meta.url);
const CART_DAYS = 30;

export const databaseFile = () =>
  process.env.DATABASE_FILE || fileURLToPath(new URL("../../data/pawprint.db", import.meta.url));

export const newToken = () => randomBytes(24).toString("base64url");

/**
 * Opens (and on first use creates and seeds) the shop database.
 * The default is a private in-memory database, which is what the tests use.
 * `now` is injectable so tests can move time.
 */
export function createStore({
  file = ":memory:",
  seed = JSON.parse(readFileSync(SEED_URL, "utf8")),
  now = () => new Date(),
} = {}) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { timeout: 5000 });
  if (file !== ":memory:") chmodSync(file, 0o600); // customer names and addresses live here
  db.exec("PRAGMA foreign_keys = ON");

  const statements = new Map();
  const prepare = (sql) => {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
    return statements.get(sql);
  };

  const store = {
    exec: (sql) => db.exec(sql),
    now: () => now().toISOString(),
    get: (sql, ...params) => prepare(sql).get(...params),
    all: (sql, ...params) => prepare(sql).all(...params),
    run: (sql, ...params) => prepare(sql).run(...params),
    /** Takes the write lock up front, so what `fn` reads cannot change before it writes, even from another process. */
    tx(fn) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = fn();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw error;
      }
    },
    /** Must be called inside the same tx as the change it describes. */
    record({ actor, action, order = null, product = null, detail = {}, at = store.now() }) {
      store.run(
        "INSERT INTO history (at, actor, action, order_number, product_id, detail) VALUES (?, ?, ?, ?, ?, ?)",
        at, actor, action, order, product, JSON.stringify(detail),
      );
    },
    backup: (target) => void prepare("VACUUM INTO ?").run(target),
    /** Wipes products, carts, orders and history. Only reachable from scripts/reset.js, never over HTTP. */
    resetData({ sampleOrders = true } = {}) {
      store.tx(() => {
        db.exec(DROP_SHOP_TABLES);
        db.exec(SHOP_TABLES);
        insertSeed(store, seed, { sampleOrders });
      });
    },
    close: () => db.close(),
  };

  store.tx(() => {
    const { user_version: version } = db.prepare("PRAGMA user_version").get();
    if (version > SCHEMA_VERSION) throw new Error(`Database is version ${version}; this code only knows ${SCHEMA_VERSION}`);
    if (version === 0) {
      db.exec(OWNER_TABLES + SHOP_TABLES);
      insertSeed(store, seed);
    } else {
      for (let v = version; v < SCHEMA_VERSION; v++) UPGRADES[v](store, seed);
    }
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    store.run("DELETE FROM carts WHERE updated_at < ?", new Date(now() - CART_DAYS * 86_400_000).toISOString());
    store.run("DELETE FROM sessions WHERE expires_at <= ?", store.now());
  });
  return store;
}

function insertSeed(store, seed, { sampleOrders = true } = {}) {
  seed.products.forEach((p, position) => {
    store.run(
      `INSERT INTO products (id, position, name, category, species, price, cost, stock, rating, blurb, art, tint)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p.id, position, p.name, p.category, p.species, p.price, p.cost, p.stock, p.rating, p.blurb, p.art, p.tint,
    );
    store.record({ actor: "system", action: "stock.opening", product: p.id, detail: { stock: p.stock } });
  });
  if (!sampleOrders) return;
  for (const o of seed.orders) {
    const number = Number(o.id.replace("PW-", ""));
    const subtotal = o.items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const a = o.address;
    store.run(
      `INSERT INTO orders (number, token, status, payment_status, name, email, line1, line2, city, region, postcode, country,
         subtotal, shipping, total, carrier, tracking_number, placed_at, packed_at, shipped_at, delivered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      number, newToken(), o.status, o.paymentStatus, o.customer, o.email, a.line1, a.line2, a.city, a.region, a.postcode, a.country,
      subtotal, o.total - subtotal, o.total, o.carrier, o.trackingNumber, o.placedAt, o.packedAt, o.shippedAt, o.deliveredAt ?? null,
    );
    for (const i of o.items) {
      const { name } = seed.products.find((p) => p.id === i.productId);
      store.run("INSERT INTO order_items VALUES (?, ?, ?, ?, ?)", number, i.productId, name, i.qty, i.price);
    }
    store.record({ actor: "system", action: "order.sample", order: number });
  }
}
