import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { createStore } from "../src/lib/store.js";
import { setPassword } from "../src/services/auth.js";

const PASSWORD = "correct horse battery";
const customer = { name: "Zoë Ünïcode 🐾", email: "zoe@example.com", line1: "3 Test Road", city: "Testville", postcode: "12345", country: "United States" };
const running = [];

async function start({ password = PASSWORD, now, trustProxy } = {}) {
  const store = createStore({ now });
  if (password) await setPassword(store, password);
  const app = createApp(store, { trustProxy });
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  running.push(app);
  const base = `http://127.0.0.1:${app.address().port}`;
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined && { "content-type": "application/json" }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text };
  };
  const signIn = async (attempt = PASSWORD) => {
    const res = await call("POST", "/api/admin/session", { password: attempt });
    return { res, cookie: res.headers.get("set-cookie")?.split(";")[0] };
  };
  return { store, call, signIn, base };
}

let shop;
before(async () => (shop = await start()));
after(() => running.forEach((app) => (app.close(), app.closeAllConnections())));

test("every owner route refuses a visitor who isn't signed in", async () => {
  const { ownerRoutes } = await import("../src/routes/admin.js");
  assert.ok(ownerRoutes.length >= 12);
  for (const [method, pattern] of ownerRoutes) {
    const path = pattern.source.replaceAll("\\/", "/").replace(/[\^$]/g, "").replace("([\\w-]+)", "PW-1001");
    assert.match(path, pattern);
    for (const cookie of [undefined, "pawprint_owner=guess", "pawprint_owner="]) {
      const res = await shop.call(method, path, method === "POST" ? {} : undefined, cookie ? { cookie } : {});
      assert.equal(res.status, 401, `${method} ${path}`);
    }
  }
});

test("signing in needs the right password and gives a cookie scripts can't read", async () => {
  assert.equal((await shop.signIn("wrong password")).res.status, 401);
  assert.equal((await shop.call("POST", "/api/admin/session", { password: { a: 1 } })).status, 401);
  const { res, cookie } = await shop.signIn();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  assert.equal((await shop.call("GET", "/api/admin/orders", undefined, { cookie })).body.total, 2);
  assert.ok(!JSON.stringify(shop.store.all("SELECT * FROM sessions")).includes(cookie.split("=")[1]), "only a hash is stored");
});

test("signing out, seven days, or a new password ends a session", async () => {
  let clock = new Date();
  const { call, signIn, store } = await start({ now: () => clock });
  const open = async (cookie) => (await call("GET", "/api/admin/stock", undefined, { cookie })).status;

  const first = await signIn();
  assert.equal(await open(first.cookie), 200);
  await call("DELETE", "/api/admin/session", undefined, { cookie: first.cookie });
  assert.equal(await open(first.cookie), 401);

  const second = await signIn();
  clock = new Date(clock.getTime() + 7 * 86_400_000 + 1000);
  assert.equal(await open(second.cookie), 401);

  const third = await signIn();
  await setPassword(store, "a different password");
  assert.equal(await open(third.cookie), 401);
  assert.equal((await signIn()).res.status, 401);
});

test("there is no default password, and a short one is refused", async () => {
  const { call, signIn, store } = await start({ password: null });
  assert.equal((await call("GET", "/api/admin/session")).body.needsSetup, true);
  assert.equal((await signIn("")).res.status, 409);
  await assert.rejects(setPassword(store, "short"), /10 characters/);
});

test("password guessing is slowed down, even in parallel, one address at a time", async () => {
  const { call } = await start({ trustProxy: true });
  const guess = (password, ip) => call("POST", "/api/admin/session", { password }, { "x-forwarded-for": `9.9.9.9, ${ip}` });
  const results = await Promise.all(Array.from({ length: 15 }, () => guess("wrong password", "1.1.1.1")));
  assert.equal(results.filter((r) => r.status === 401).length, 10);
  assert.equal((await guess(PASSWORD, "1.1.1.1")).status, 429);
  assert.equal((await guess(PASSWORD, "2.2.2.2")).status, 200);
});

test("order lookup guessing is slowed down, but private links keep working", async () => {
  const { call, store } = await start();
  const guess = () => call("POST", "/api/track", { orderNumber: "PW-1001", email: "x@example.com" }, { "x-forwarded-for": String(Math.random()) });
  for (let i = 0; i < 20; i++) assert.equal((await guess()).status, 404);
  assert.equal((await guess()).status, 429, "a made-up forwarding header is ignored");
  const { token } = store.get("SELECT token FROM orders LIMIT 1");
  assert.equal((await call("POST", "/api/track", { token })).status, 200);
});

test("requests from other sites are refused", async () => {
  const { cookie } = await shop.signIn();
  const cross = await shop.call("POST", "/api/admin/stock/perch/restock", { qty: 1 }, { cookie, "sec-fetch-site": "cross-site" });
  assert.equal(cross.status, 403);
  const form = await fetch(`${shop.base}/api/admin/stock/perch/restock`, { method: "POST", headers: { cookie, "content-type": "text/plain" }, body: '{"qty":1}' });
  assert.equal(form.status, 415);
});

test("the cookie is marked Secure behind an https proxy", async () => {
  const { call } = await start({ trustProxy: true });
  const res = await call("POST", "/api/admin/session", { password: PASSWORD }, { "x-forwarded-proto": "https" });
  assert.match(res.headers.get("set-cookie"), /; Secure/);
});

test("the public reset and the open order lookup are gone", async () => {
  assert.equal((await shop.call("POST", "/api/reset", {})).status, 404);
  assert.equal((await shop.call("GET", "/api/orders/PW-1001")).status, 404);
});

test("a whole order over HTTP: shopper checks out, owner ships it, shopper follows it", async () => {
  await shop.call("PUT", "/api/cart/whole", { productId: "lead-trail", qty: 1 });
  const placed = await shop.call("POST", "/api/orders", { cartId: "whole", customer, expectedTotal: 2999, checkoutKey: "whole" });
  assert.equal(placed.status, 200);
  const { cookie } = await shop.signIn();
  const owner = (path, body) => shop.call("POST", `/api/admin/orders/${placed.body.id}/${path}`, body, { cookie });
  assert.equal((await owner("payment", { version: 1, paymentStatus: "paid" })).status, 200);
  assert.equal((await owner("status", { version: 2, to: "packed" })).status, 200);
  assert.equal((await owner("status", { version: 3, to: "shipped", carrier: "UPS", trackingNumber: "1Z1" })).status, 200);
  const seen = await shop.call("POST", "/api/track", { token: placed.body.token });
  assert.equal(seen.body.status, "shipped");
  assert.equal(seen.body.trackingNumber, "1Z1");
  assert.equal(seen.body.address.name, customer.name);
});

test("malformed requests get a clear refusal, not a crash", async () => {
  const raw = (body) => fetch(`${shop.base}/api/orders`, { method: "POST", headers: { "content-type": "application/json" }, body });
  for (const body of ["{", "null", "[]", "3"]) assert.equal((await raw(body)).status, 400);
  assert.equal((await raw(`"${"x".repeat(100_001)}"`)).status, 413);
  assert.equal((await shop.call("PUT", "/api/cart/x", { productId: ["perch"], qty: 1 })).status, 200);
  assert.equal((await shop.call("GET", "/..%2fpackage.json")).status, 404);
});

test("/admin serves the owner's page and pages can't be framed", async () => {
  const res = await shop.call("GET", "/admin");
  assert.equal(res.status, 200);
  assert.match(res.body, /js\/admin\/main\.js/);
  assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
});

test("twenty shoppers racing over HTTP for the last item: one wins", async () => {
  const { call, store } = await start();
  const ids = Array.from({ length: 20 }, (_, i) => `racer-${i}`);
  await Promise.all(ids.map((id) => call("PUT", `/api/cart/${id}`, { productId: "perch", qty: 1 })));
  const results = await Promise.all(ids.map((id) => call("POST", "/api/orders", { cartId: id, customer, expectedTotal: 4049, checkoutKey: id })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, ...Array(19).fill(409)]);
  assert.equal(store.get("SELECT stock FROM products WHERE id = 'perch'").stock, 0);
});
