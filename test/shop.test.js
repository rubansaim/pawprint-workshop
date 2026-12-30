import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../src/lib/store.js";
import { getCart, setLine } from "../src/services/cart.js";
import { getProduct, listProducts, restock } from "../src/services/inventory.js";
import { cancelOrder, getOrder, moveOrder, placeOrder, trackByEmail, trackByToken } from "../src/services/orders.js";

const customer = { name: "Ada Example", email: "Ada@Example.com", line1: "2 Test Road", city: "Testville", postcode: "12345", country: "United States" };
let keys = 0;
const checkout = (store, cartId, extra = {}) =>
  placeOrder(store, { cartId, customer, expectedTotal: getCart(store, cartId).total, checkoutKey: `key-${++keys}`, ...extra });
const stockOf = (store, id) => getProduct(store, id).stock;
const status = (code) => (error) => error.status === code;

test("search matches name and blurb", () => {
  assert.deepEqual(listProducts(createStore(), { q: "salmon" }).map((p) => p.id), ["kib-salmon"]);
});

test("shipping is $5.99 below $50 and free from $50", () => {
  const store = createStore();
  assert.equal(setLine(store, "c1", "rope-tug", 1).total, 1299 + 599);
  assert.equal(setLine(store, "c2", "cloud-bed", 1).total, 6400);
});

test("a cart rejects more than is in stock, unknown products and odd quantities", () => {
  const store = createStore();
  assert.throws(() => setLine(store, "c1", "perch", 2), /Only 1/);
  assert.throws(() => setLine(store, "c1", "nope", 1), status(404));
  for (const qty of [-1, 1.5, "1", null, undefined]) assert.throws(() => setLine(store, "c1", "perch", qty), status(400));
});

test("placing an order takes the stock, empties the cart and starts unpaid and processing", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 2);
  const order = getOrder(store, checkout(store, "c1").id);
  assert.equal(order.status, "processing");
  assert.equal(order.paymentStatus, "unpaid");
  assert.equal(order.total, 2 * 1850 + 599);
  assert.equal(stockOf(store, "tun-tin"), 38);
  assert.equal(getCart(store, "c1").items.length, 0);
});

test("the second shopper to check out the last item is refused and nothing changes", () => {
  const store = createStore();
  setLine(store, "a", "perch", 1);
  setLine(store, "b", "perch", 1);
  setLine(store, "b", "tun-tin", 3);
  checkout(store, "a");
  assert.throws(() => checkout(store, "b"), (e) => e.status === 409 && e.extra.shortages[0].productId === "perch");
  assert.equal(stockOf(store, "perch"), 0);
  assert.equal(stockOf(store, "tun-tin"), 40, "other items in the refused order were not taken");
  assert.equal(getCart(store, "b").items.length, 2, "the cart is kept");
  assert.throws(() => getOrder(store, "PW-1004"), status(404));
});

test("the database itself refuses negative stock", () => {
  const store = createStore();
  assert.throws(() => store.run("UPDATE products SET stock = stock - 2 WHERE id = 'perch'"), /CHECK/);
});

test("the same checkout sent twice makes one order", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 1);
  const first = checkout(store, "c1", { checkoutKey: "same" });
  assert.deepEqual(checkout(store, "c1", { checkoutKey: "same" }), first);
  assert.equal(stockOf(store, "tun-tin"), 39);
});

test("a shopper never owes a total they were not shown", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 1);
  const { total } = getCart(store, "c1");
  setLine(store, "c1", "tun-tin", 2);
  assert.throws(() => checkout(store, "c1", { expectedTotal: total }), status(409));
  assert.throws(() => checkout(store, "c1", { expectedTotal: undefined }), status(409));
  assert.equal(stockOf(store, "tun-tin"), 40);
});

test("checkout needs a cart, a name, a working email and an address, and reports all problems at once", () => {
  const store = createStore();
  assert.throws(() => checkout(store, "empty"), /empty/);
  setLine(store, "c1", "tun-tin", 1);
  assert.throws(() => checkout(store, "c1", { customer: undefined }), (e) =>
    e.status === 400 && ["name", "email", "line1", "city", "postcode", "country"].every((f) => e.extra.fields[f]) && !e.extra.fields.line2);
  for (const email of ["nope", "a@b", "a b@c.com", "a@b.com,c@d.com"]) {
    assert.throws(() => checkout(store, "c1", { customer: { ...customer, email } }), (e) => Boolean(e.extra.fields.email), email);
  }
  assert.throws(() => checkout(store, "c1", { customer: { ...customer, name: "x".repeat(101) } }), (e) => Boolean(e.extra.fields.name));
  assert.throws(() => checkout(store, "c1", { customer: { ...customer, city: { evil: 1 } } }), (e) => Boolean(e.extra.fields.city));
  assert.equal(stockOf(store, "tun-tin"), 40);
});

test("a shopper finds an order by number and email, in any reasonable spelling", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 1);
  const { id } = checkout(store, "c1");
  for (const orderNumber of [id, id.toLowerCase(), "1003", "#1003", " PW-1003 "]) {
    assert.equal(trackByEmail(store, { orderNumber, email: " ADA@example.com " }).id, id);
  }
});

test("a wrong number and a wrong email give the same answer", () => {
  const store = createStore();
  const message = (query) => {
    try {
      trackByEmail(store, query);
    } catch (error) {
      return `${error.status} ${error.message}`;
    }
  };
  const wrongEmail = message({ orderNumber: "PW-1001", email: "other@example.com" });
  assert.match(wrongEmail, /^404/);
  assert.equal(message({ orderNumber: "PW-9999", email: "sample@example.com" }), wrongEmail);
  assert.equal(message({}), wrongEmail);
});

test("the private link shows the address; number and email show only the city; neither shows owner details", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 1);
  const { id, token } = checkout(store, "c1");
  assert.ok(token.length >= 32);
  const byLink = trackByToken(store, token);
  const byEmail = trackByEmail(store, { orderNumber: id, email: customer.email });
  assert.equal(byLink.address.line1, "2 Test Road");
  assert.equal(byEmail.address, undefined);
  assert.equal(byEmail.city, "Testville");
  for (const view of [byLink, byEmail]) for (const key of ["history", "token", "version", "email"]) assert.equal(view[key], undefined, key);
  for (const bad of ["", "x", null, undefined, {}]) assert.throws(() => trackByToken(store, bad), status(404));
});

test("the shopper sees each move, the tracking link, and a cancellation", () => {
  const store = createStore();
  setLine(store, "c1", "tun-tin", 1);
  const { id, token } = checkout(store, "c1");
  moveOrder(store, id, { to: "packed", version: 1 });
  assert.deepEqual(trackByToken(store, token).steps.map((s) => Boolean(s.at)), [true, true, false, false]);
  moveOrder(store, id, { to: "shipped", version: 2, carrier: "fedex", trackingNumber: "12 34", confirmUnpaid: true });
  const shipped = trackByToken(store, token);
  assert.equal(shipped.carrier, "FedEx");
  assert.match(shipped.trackingUrl, /^https:\/\/www\.fedex\.com\/.*=1234$/);

  setLine(store, "c1", "tun-tin", 1);
  const other = checkout(store, "c1");
  cancelOrder(store, other.id, { version: 1, reason: "private" });
  const cancelled = trackByToken(store, other.token);
  assert.equal(cancelled.status, "cancelled");
  assert.ok(!JSON.stringify(cancelled).includes("private"));
});

test("a restocked product can be bought again", () => {
  const store = createStore();
  setLine(store, "a", "perch", 1);
  checkout(store, "a");
  assert.throws(() => setLine(store, "b", "perch", 1), /sold out/);
  restock(store, "perch", { qty: 2 });
  setLine(store, "b", "perch", 1);
  checkout(store, "b");
  assert.equal(stockOf(store, "perch"), 1);
});
