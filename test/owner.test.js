import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../src/lib/store.js";
import { getCart, setLine } from "../src/services/cart.js";
import { correctStock, getProduct, listStock, restock, stockHistory } from "../src/services/inventory.js";
import { cancelOrder, FLOW, getOrder, listOrders, moveOrder, placeOrder, setPayment, setTracking, todaysWork } from "../src/services/orders.js";

const customer = { name: "Ada Example", email: "ada@example.com", line1: "2 Test Road", city: "Testville", postcode: "12345", country: "United States" };
const parcel = { carrier: "UPS", trackingNumber: "1Z999" };
let keys = 0;
function newOrder(store, lines = { "tun-tin": 2 }, who = {}) {
  for (const [id, qty] of Object.entries(lines)) setLine(store, "c", id, qty);
  const { id } = placeOrder(store, { cartId: "c", customer: { ...customer, ...who }, expectedTotal: getCart(store, "c").total, checkoutKey: `k${++keys}` });
  return id;
}
const move = (store, id, to, extra = {}) => moveOrder(store, id, { to, version: getOrder(store, id).version, ...extra });
const status = (code) => (error) => error.status === code;
/** An order brought to `target` by the normal route. */
function orderAt(store, target) {
  const id = newOrder(store);
  if (target === "cancelled") cancelOrder(store, id, { version: 1 });
  else for (const to of FLOW.slice(1, FLOW.indexOf(target) + 1)) move(store, id, to, { ...parcel, confirmUnpaid: true });
  return id;
}

test("an order goes processing, packed, shipped, delivered, with a time and a history entry for each", () => {
  const store = createStore();
  const id = newOrder(store);
  move(store, id, "packed");
  setPayment(store, id, { version: 2, paymentStatus: "paid" });
  move(store, id, "shipped", parcel);
  const order = move(store, id, "delivered");
  assert.equal(order.status, "delivered");
  assert.ok(order.steps.every((s) => s.at));
  assert.deepEqual(order.history.map((h) => h.action), ["order.moved", "order.moved", "order.payment", "order.moved", "stock.sold", "order.placed"]);
});

test("every other jump between statuses is refused", () => {
  const steps = [...FLOW, "cancelled"];
  for (const from of steps) {
    for (const to of [...steps, "nonsense", undefined]) {
      if (from !== "cancelled" && to !== "cancelled" && Math.abs(FLOW.indexOf(from) - FLOW.indexOf(to)) === 1 && FLOW.includes(to)) continue;
      const store = createStore();
      const id = orderAt(store, from);
      assert.throws(() => move(store, id, to, { ...parcel, reason: "x", confirmUnpaid: true }), status(409), `${from} -> ${to}`);
      assert.equal(getOrder(store, id).status, from);
    }
  }
});

test("shipping needs a carrier and a sensible tracking number", () => {
  const store = createStore();
  const id = orderAt(store, "packed");
  for (const bad of [{}, { carrier: "UPS" }, { trackingNumber: "1" }, { carrier: " ", trackingNumber: "1" }, { carrier: "UPS", trackingNumber: "<b>" }]) {
    assert.throws(() => move(store, id, "shipped", { confirmUnpaid: true, ...bad }), status(400));
  }
  assert.throws(() => store.run("UPDATE orders SET status = 'shipped' WHERE number = 1003"), /CHECK/);
});

test("shipping an unpaid order has to be confirmed, and the history says so", () => {
  const store = createStore();
  const id = orderAt(store, "packed");
  assert.throws(() => move(store, id, "shipped", parcel), (e) => e.status === 409 && e.extra.unpaid);
  assert.equal(move(store, id, "shipped", { ...parcel, confirmUnpaid: true }).history[0].detail.unpaid, true);
});

test("a mistake can be moved back one step, with a reason; leaving shipped clears the tracking", () => {
  const store = createStore();
  const id = orderAt(store, "delivered");
  assert.throws(() => move(store, id, "shipped"), status(400));
  assert.equal(move(store, id, "shipped", { reason: "wrong order" }).trackingNumber, "1Z999");
  const order = move(store, id, "packed", { reason: "never left" });
  assert.equal(order.trackingNumber, null);
  assert.deepEqual(order.steps.map((s) => Boolean(s.at)), [true, true, false, false]);
  assert.equal(order.history[0].detail.reason, "never left");
});

test("cancelling before shipping puts the items back exactly once", () => {
  for (const from of ["processing", "packed"]) {
    const store = createStore();
    const id = orderAt(store, from);
    assert.equal(getProduct(store, "tun-tin").stock, 38);
    cancelOrder(store, id, { version: getOrder(store, id).version });
    assert.equal(getProduct(store, "tun-tin").stock, 40);
    assert.throws(() => cancelOrder(store, id, { version: getOrder(store, id).version }), status(409));
    assert.equal(getProduct(store, "tun-tin").stock, 40);
  }
});

test("a shipped or delivered order can't be cancelled", () => {
  for (const from of ["shipped", "delivered"]) {
    const store = createStore();
    const id = orderAt(store, from);
    assert.throws(() => cancelOrder(store, id, { version: getOrder(store, id).version }), status(409));
    assert.equal(getProduct(store, "tun-tin").stock, 38);
  }
});

test("payment is set by hand, both ways, and a paid cancelled order waits for a refund", () => {
  const store = createStore();
  const id = newOrder(store);
  setPayment(store, id, { version: 1, paymentStatus: "paid" });
  assert.throws(() => setPayment(store, id, { version: 2, paymentStatus: "paid" }), status(409));
  assert.throws(() => setPayment(store, id, { version: 2, paymentStatus: "maybe" }), status(400));
  cancelOrder(store, id, { version: 2 });
  assert.deepEqual(todaysWork(store, { since: "2020-01-01" }).toRefund.map((o) => o.id), [id]);
  const order = setPayment(store, id, { version: 3, paymentStatus: "unpaid" });
  assert.equal(order.history[0].detail.refund, true);
  assert.equal(listOrders(store, { view: "refund" }).total, 0);
});

test("an action from an out-of-date page is refused", () => {
  const store = createStore();
  const id = newOrder(store);
  move(store, id, "packed");
  assert.throws(() => cancelOrder(store, id, { version: 1 }), (e) => e.status === 409 && e.extra.stale);
  assert.throws(() => moveOrder(store, id, { to: "shipped", ...parcel }), status(400));
  assert.equal(getOrder(store, id).status, "packed");
});

test("tracking can be fixed after shipping, keeping the old number in the history", () => {
  const store = createStore();
  const id = orderAt(store, "shipped");
  const order = setTracking(store, id, { version: 3, carrier: "usps", trackingNumber: "94-00" });
  assert.equal(order.carrier, "USPS");
  assert.equal(order.history[0].detail.from.trackingNumber, "1Z999");
  assert.throws(() => setTracking(store, newOrder(store), { version: 1, ...parcel }), status(409));
});

test("orders can be filtered, searched and paged", () => {
  const store = createStore();
  for (let i = 0; i < 38; i++) newOrder(store, { "tun-tin": 1 }, { name: `Shopper ${i}`, email: `s${i}@example.com` });
  for (let i = 0; i < 20; i++) newOrder(store, { "bird-seed": 1 }, { name: "100% Birds" });
  const first = listOrders(store);
  assert.deepEqual([first.total, first.pages, first.orders.length, first.orders[0].id], [60, 2, 50, "PW-1060"]);
  assert.equal(listOrders(store, { page: "2" }).orders.length, 10);
  assert.equal(listOrders(store, { page: "99" }).page, 2);
  assert.equal(listOrders(store, { q: "pw-1005" }).total, 1);
  assert.equal(listOrders(store, { q: "s7@example.com" }).orders[0].name, "Shopper 7");
  assert.equal(listOrders(store, { q: "SAMPLE-1002" }).orders[0].id, "PW-1002");
  assert.equal(listOrders(store, { q: "100%" }).total, 20);
  assert.equal(listOrders(store, { view: "delivered" }).total, 1);
  assert.equal(listOrders(store, { view: "unpaid" }).total, 58);
  assert.throws(() => listOrders(store, { view: "constructor" }), status(400));
});

test("today lists the oldest work first and counts today's orders", () => {
  let clock = new Date("2026-12-28T20:00:00Z");
  const store = createStore({ now: () => clock });
  const yesterday = newOrder(store);
  clock = new Date("2026-12-29T09:00:00Z");
  const today = newOrder(store);
  const work = todaysWork(store, { since: "2026-12-29T00:00:00Z" });
  assert.deepEqual(work.toPack.map((o) => o.id), [yesterday, today]);
  assert.equal(work.today.orders, 1);
  assert.deepEqual(work.lowStock.map((p) => p.id), ["rope-tug", "perch"]);
  assert.throws(() => todaysWork(store, {}), status(400));
});

test("restocking adds to the count and is kept in the history", () => {
  const store = createStore();
  assert.equal(restock(store, "perch", { qty: 5, note: "Spring delivery" }).stock, 6);
  assert.deepEqual(stockHistory(store, "perch")[0].detail, { change: 5, stock: 6, note: "Spring delivery" });
  for (const qty of [0, -1, 1.5, "5", null, 10_001]) assert.throws(() => restock(store, "perch", { qty }), status(400));
  assert.throws(() => restock(store, "nope", { qty: 1 }), status(404));
});

test("a stock correction can't overwrite a sale made while counting", () => {
  const store = createStore();
  assert.equal(correctStock(store, "tun-tin", { stock: 39, expected: 40 }).stock, 39);
  newOrder(store);
  assert.throws(() => correctStock(store, "tun-tin", { stock: 38, expected: 39 }), status(409));
  assert.throws(() => correctStock(store, "tun-tin", { stock: -1, expected: 37 }), status(400));
  assert.equal(getProduct(store, "tun-tin").stock, 37);
});

test("set aside counts open orders only", () => {
  const store = createStore();
  const setAside = () => listStock(store).find((p) => p.id === "tun-tin").setAside;
  const id = newOrder(store);
  orderAt(store, "cancelled");
  assert.equal(setAside(), 2);
  move(store, id, "packed");
  assert.equal(setAside(), 2);
  move(store, id, "shipped", { ...parcel, confirmUnpaid: true });
  assert.equal(setAside(), 0);
});

test("stock always equals the opening count plus everything in the history", () => {
  const store = createStore();
  orderAt(store, "cancelled");
  orderAt(store, "delivered");
  restock(store, "tun-tin", { qty: 7 });
  correctStock(store, "tun-tin", { stock: 40, expected: 45 });
  const [opening, ...changes] = stockHistory(store, "tun-tin").reverse();
  assert.equal(changes.reduce((n, h) => n + h.detail.change, opening.detail.stock), 40);
});

test("history can't be edited or deleted", () => {
  const store = createStore();
  assert.throws(() => store.run("UPDATE history SET actor = 'x'"), /append-only/);
  assert.throws(() => store.run("DELETE FROM history"), /append-only/);
});
