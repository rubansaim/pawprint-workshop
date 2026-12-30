import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { formatRequest } from "../src/lib/log.js";
import { createStore } from "../src/lib/store.js";
import { getCart, setLine } from "../src/services/cart.js";
import { listProducts } from "../src/services/inventory.js";
import { getOrder } from "../src/services/orders.js";
import { applySale, endSale, planSale } from "../src/services/promos.js";

const shop = () => createStore({ now: () => new Date("2026-12-31T12:00:00.000Z") });
const priceOf = (store, id) => listProducts(store).find((p) => p.id === id).price;

test("a preview works out price, profit and margin, and changes nothing", () => {
  const store = shop();
  const [plan] = planSale(store, { percent: 20, only: ["rope-tug"] });
  assert.deepEqual(plan, { id: "rope-tug", name: "Harbor Rope Tug", before: 1299, after: 1039, cost: 420, profit: 619, margin: 59.6 });
  assert.equal(priceOf(store, "rope-tug"), 1299);
});

test("an exact half cent goes to the shopper", () => {
  assert.equal(planSale(shop(), { percent: 30, only: ["bird-seed"] })[0].after, 787);
});

test("a sale changes the shop and the cart, and ending it puts prices back", () => {
  const store = shop();
  setLine(store, "cart-1", "rope-tug", 2);
  applySale(store, { percent: 20, only: ["rope-tug"], ends: "2027-01-05" });
  assert.equal(priceOf(store, "rope-tug"), 1039);
  assert.equal(getCart(store, "cart-1").subtotal, 2078);
  assert.equal(priceOf(store, "cloud-bed"), 6400);
  assert.equal(endSale(store).length, 1);
  assert.equal(priceOf(store, "rope-tug"), 1299);
});

test("a sale rejects unknown products, odd percentages and odd dates", () => {
  const store = shop();
  assert.throws(() => applySale(store, { percent: 20, only: ["nope"], ends: "2027-01-05" }), /Unknown product: nope/);
  assert.throws(() => applySale(store, { percent: 90, ends: "2027-01-05" }), /percent/);
  assert.throws(() => applySale(store, { percent: 20, ends: "soon" }), /ends/);
});

test("a version 1 database gains costs without losing anything", () => {
  const dir = mkdtempSync(join(tmpdir(), "pawprint-"));
  try {
    const file = join(dir, "old.db");
    copyFileSync(new URL("./fixtures/version-1.db", import.meta.url), file);
    const store = createStore({ file });
    assert.equal(planSale(store, { percent: 10, only: ["cloud-bed"] })[0].cost, 4800);
    assert.equal(getOrder(store, "PW-1002").total, 3197);
    store.close();
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("a request log line shortens cart ids", () => {
  const line = formatRequest(
    { method: "PUT", path: "/api/cart/abcdef123456", status: 409, ms: 4, ip: "10.0.0.1", problem: "Only 1 of Window Perch left" },
    new Date("2026-12-29T10:00:00.000Z"),
  );
  assert.equal(line, '2026-12-29T10:00:00.000Z warn  PUT /api/cart/abcdef… 409 4ms ip=10.0.0.1 "Only 1 of Window Perch left"');
});
