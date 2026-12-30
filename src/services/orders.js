import { tidyCarrier, trackingUrl } from "../lib/carriers.js";
import { HttpError } from "../lib/errors.js";
import { newToken } from "../lib/store.js";
import { optionalText, parseCustomer, requiredText, tidy } from "../lib/validate.js";
import { getCart, stockMessage } from "./cart.js";
import { orderHistory, recentHistory } from "./history.js";
import { listStock, returnStock, takeStock } from "./inventory.js";

/** The one path an order takes. It moves a single step at a time. */
export const FLOW = ["processing", "packed", "shipped", "delivered"];
const STEP_TIME = { processing: "placed_at", packed: "packed_at", shipped: "shipped_at", delivered: "delivered_at" };
const CANCELLABLE = ["processing", "packed"];
const PAGE_SIZE = 50;

// ---------- Shopper ----------

/**
 * Turns a cart into an order and takes the stock, all or nothing.
 * `expectedTotal` is what the shopper was shown: they never owe a different amount than they agreed to.
 * `checkoutKey` makes a double click or a retry return the first order instead of placing a second.
 */
export function placeOrder(store, { cartId, customer, expectedTotal, checkoutKey }) {
  const key = requiredText(checkoutKey, "checkoutKey", 100);
  return store.tx(() => {
    const earlier = store.get("SELECT * FROM orders WHERE checkout_key = ?", key);
    if (earlier) return receipt(earlier);

    const cart = getCart(store, cartId);
    if (cart.items.length === 0) throw new HttpError(400, "Your cart is empty");
    const to = parseCustomer(customer);
    const shortages = cart.items
      .filter((i) => i.qty > i.available)
      .map(({ productId, name, available }) => ({ productId, name, available }));
    if (shortages.length) throw soldOut(shortages);
    if (expectedTotal !== cart.total) {
      throw new HttpError(409, "Your cart changed since you opened this page. Check the new total, then place your order again.");
    }

    const { number } = store.get("SELECT COALESCE(MAX(number), 1000) + 1 AS number FROM orders");
    store.run(
      `INSERT INTO orders (number, token, checkout_key, status, payment_status, name, email, line1, line2, city, region,
         postcode, country, subtotal, shipping, total, placed_at)
       VALUES (?, ?, ?, 'processing', 'unpaid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      number, newToken(), key, to.name, to.email, to.line1, to.line2, to.city, to.region,
      to.postcode, to.country, cart.subtotal, cart.shipping, cart.total, store.now(),
    );
    store.record({ actor: "shopper", action: "order.placed", order: number, detail: { total: cart.total } });
    for (const { productId, name, qty, price } of cart.items) {
      store.run("INSERT INTO order_items VALUES (?, ?, ?, ?, ?)", number, productId, name, qty, price);
      if (!takeStock(store, { productId, qty, order: number })) throw soldOut([{ productId, name, available: 0 }]);
    }
    store.run("DELETE FROM carts WHERE id = ?", String(cartId));
    return receipt(row(store, number));
  });
}

const receipt = (order) => ({ id: idOf(order), token: order.token });

const soldOut = (shortages) =>
  new HttpError(409, `${shortages.map((s) => stockMessage(s.name, s.available)).join(". ")}. Nothing was ordered.`, { shortages });

export function trackByToken(store, token) {
  const order = store.get("SELECT * FROM orders WHERE token = ?", tidy(token));
  if (!order) throw new HttpError(404, "We can't find an order for this link. Check you copied all of it.");
  return { ...shopperView(store, order), address: addressOf(order) };
}

/** One message for a wrong number and a wrong email, so neither can be guessed on its own. */
export function trackByEmail(store, { orderNumber, email }) {
  const number = parseNumber(orderNumber);
  const order = number && store.get("SELECT * FROM orders WHERE number = ? AND email = ?", number, tidy(email).toLowerCase());
  if (!order) throw new HttpError(404, "No order matches that number and email. Check both and try again.");
  return shopperView(store, order);
}

/** Leaves out the street address, the private link and the history. */
function shopperView(store, order) {
  return {
    id: idOf(order),
    status: order.status,
    paymentStatus: order.payment_status,
    steps: FLOW.map((status) => ({ status, at: order[STEP_TIME[status]] })),
    placedAt: order.placed_at,
    cancelledAt: order.cancelled_at,
    city: order.city,
    ...trackingOf(order),
    ...moneyOf(store, order),
  };
}

// ---------- Owner: reading ----------

const VIEWS = {
  all: "1 = 1",
  open: "status IN ('processing', 'packed', 'shipped')",
  processing: "status = 'processing'",
  packed: "status = 'packed'",
  shipped: "status = 'shipped'",
  delivered: "status = 'delivered'",
  cancelled: "status = 'cancelled'",
  unpaid: "payment_status = 'unpaid' AND status <> 'cancelled'",
  refund: "payment_status = 'paid' AND status = 'cancelled'",
};

export function listOrders(store, { view = "all", q = "", page = "1" } = {}) {
  if (!Object.hasOwn(VIEWS, view)) throw new HttpError(400, `Unknown view: ${view}`);
  const needle = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const where = `${VIEWS[view]} AND ('PW-' || number || char(10) || name || char(10) || email || char(10) || COALESCE(tracking_number, '')) LIKE ? ESCAPE '\\'`;
  const { total } = store.get(`SELECT COUNT(*) AS total FROM orders WHERE ${where}`, needle);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(pages, Math.max(1, Number.parseInt(page, 10) || 1));
  const orders = store
    .all(`SELECT * FROM orders WHERE ${where} ORDER BY number DESC LIMIT ? OFFSET ?`, needle, PAGE_SIZE, (current - 1) * PAGE_SIZE)
    .map((order) => summary(store, order));
  return { orders, total, page: current, pages, counts: countViews(store) };
}

const countViews = (store) => ({
  ...store.get(`SELECT ${Object.entries(VIEWS).map(([name, sql]) => `COALESCE(SUM(${sql}), 0) AS "${name}"`).join(", ")} FROM orders`),
});

/** Everything that needs the owner, oldest first. `since` is midnight where the owner is. */
export function todaysWork(store, { since } = {}) {
  const start = new Date(since ?? NaN);
  if (Number.isNaN(start.getTime())) throw new HttpError(400, "since must be a date");
  const queue = (view) =>
    store.all(`SELECT * FROM orders WHERE ${VIEWS[view]} ORDER BY number LIMIT 20`).map((order) => summary(store, order));
  const taken = store.get(
    "SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS total FROM orders WHERE placed_at >= ? AND status <> 'cancelled'",
    start.toISOString(),
  );
  return {
    today: { ...taken },
    counts: countViews(store),
    toPack: queue("processing"),
    toShip: queue("packed"),
    onTheWay: queue("shipped"),
    toRefund: queue("refund"),
    lowStock: listStock(store).filter((p) => p.low),
    recent: recentHistory(store),
  };
}

export function getOrder(store, id) {
  const order = row(store, parseNumber(id));
  return {
    ...summary(store, order),
    version: order.version,
    token: order.token,
    address: addressOf(order),
    ...trackingOf(order),
    ...moneyOf(store, order),
    steps: FLOW.map((status) => ({ status, at: order[STEP_TIME[status]] })),
    cancelledAt: order.cancelled_at,
    canCancel: CANCELLABLE.includes(order.status),
    history: orderHistory(store, order.number),
  };
}

// ---------- Owner: changing ----------

/** One step forward, or one step back to fix a mistake (with a reason, which goes in the history). */
export function moveOrder(store, id, { to, version, carrier, trackingNumber, confirmUnpaid, reason }) {
  return change(store, id, version, (order) => {
    const from = order.status;
    if (from === "cancelled") throw new HttpError(409, "This order was cancelled, so it can't move");
    const step = FLOW.includes(to) ? FLOW.indexOf(to) - FLOW.indexOf(from) : NaN;
    if (Math.abs(step) !== 1) throw new HttpError(409, `An order moves one step at a time. This one is ${from}.`);

    if (step === -1) {
      const why = requiredText(reason, "A reason", 200);
      store.run(`UPDATE orders SET status = ?, ${STEP_TIME[from]} = NULL WHERE number = ?`, to, order.number);
      if (from === "shipped") store.run("UPDATE orders SET carrier = NULL, tracking_number = NULL WHERE number = ?", order.number);
      return { action: "order.moved_back", detail: { from, to, reason: why } };
    }

    const detail = { from, to };
    if (to === "shipped") {
      const parcel = parseParcel({ carrier, trackingNumber });
      if (order.payment_status === "unpaid") {
        if (confirmUnpaid !== true) throw new HttpError(409, "This order isn't paid. Confirm that you want to ship it anyway.", { unpaid: true });
        detail.unpaid = true;
      }
      store.run("UPDATE orders SET carrier = ?, tracking_number = ? WHERE number = ?", parcel.carrier, parcel.trackingNumber, order.number);
      Object.assign(detail, parcel);
    }
    store.run(`UPDATE orders SET status = ?, ${STEP_TIME[to]} = ? WHERE number = ?`, to, store.now(), order.number);
    return { action: "order.moved", detail };
  });
}

export function cancelOrder(store, id, { version, reason }) {
  const why = optionalText(reason, "Reason", 200);
  return change(store, id, version, (order) => {
    if (order.status === "cancelled") throw new HttpError(409, "This order is already cancelled");
    if (!CANCELLABLE.includes(order.status)) throw new HttpError(409, `This order is already ${order.status}, so it can't be cancelled`);
    store.run("UPDATE orders SET status = 'cancelled', cancelled_at = ? WHERE number = ?", store.now(), order.number);
    for (const { productId, qty } of itemsOf(store, order)) returnStock(store, { productId, qty, order: order.number });
    return { action: "order.cancelled", detail: { from: order.status, ...(why && { reason: why }) } };
  });
}

/** Allowed on cancelled orders too: a late payment can still arrive, and setting one to unpaid is how a refund is recorded. */
export function setPayment(store, id, { version, paymentStatus }) {
  if (!["paid", "unpaid"].includes(paymentStatus)) throw new HttpError(400, "paymentStatus must be paid or unpaid");
  return change(store, id, version, (order) => {
    if (order.payment_status === paymentStatus) throw new HttpError(409, `This order is already ${paymentStatus}`);
    store.run("UPDATE orders SET payment_status = ? WHERE number = ?", paymentStatus, order.number);
    return { action: "order.payment", detail: { to: paymentStatus, ...(order.status === "cancelled" && paymentStatus === "unpaid" && { refund: true }) } };
  });
}

/** Fixes a mistyped carrier or tracking number after shipping. */
export function setTracking(store, id, { version, carrier, trackingNumber }) {
  const parcel = parseParcel({ carrier, trackingNumber });
  return change(store, id, version, (order) => {
    if (!["shipped", "delivered"].includes(order.status)) throw new HttpError(409, "Tracking is added when the order ships");
    const before = { carrier: order.carrier, trackingNumber: order.tracking_number };
    if (before.carrier === parcel.carrier && before.trackingNumber === parcel.trackingNumber) {
      throw new HttpError(400, "Those are already the tracking details");
    }
    store.run("UPDATE orders SET carrier = ?, tracking_number = ? WHERE number = ?", parcel.carrier, parcel.trackingNumber, order.number);
    return { action: "order.tracking", detail: { from: before, to: parcel } };
  });
}

/** Every owner change goes through here: same lock, same stale-page check, always a history entry. */
function change(store, id, version, apply) {
  if (!Number.isInteger(version)) throw new HttpError(400, "version is required");
  return store.tx(() => {
    const order = row(store, parseNumber(id));
    if (order.version !== version) {
      throw new HttpError(409, "This order changed since you opened it. Here is the latest; check it and try again.", { stale: true });
    }
    const entry = apply(order);
    store.run("UPDATE orders SET version = version + 1 WHERE number = ?", order.number);
    store.record({ actor: "owner", order: order.number, ...entry });
    return getOrder(store, id);
  });
}

// ---------- Shared ----------

const idOf = (order) => `PW-${order.number}`;

/** Accepts PW-1003, pw-1003, #1003 and 1003. */
function parseNumber(id) {
  const match = tidy(String(id ?? "")).match(/^#?(?:PW-?)?(\d{1,9})$/i);
  return match ? Number(match[1]) : null;
}

function row(store, number) {
  const order = number && store.get("SELECT * FROM orders WHERE number = ?", number);
  if (!order) throw new HttpError(404, "No such order");
  return order;
}

const itemsOf = (store, order) =>
  store.all("SELECT product_id AS productId, name, qty, price FROM order_items WHERE order_number = ? ORDER BY rowid", order.number);

const addressOf = ({ name, line1, line2, city, region, postcode, country }) => ({ name, line1, line2, city, region, postcode, country });

const trackingOf = (order) => ({
  carrier: order.carrier,
  trackingNumber: order.tracking_number,
  trackingUrl: trackingUrl(order.carrier, order.tracking_number),
});

const moneyOf = (store, order) => ({
  items: itemsOf(store, order),
  subtotal: order.subtotal,
  shipping: order.shipping,
  total: order.total,
});

const summary = (store, order) => ({
  id: idOf(order),
  version: order.version,
  placedAt: order.placed_at,
  status: order.status,
  paymentStatus: order.payment_status,
  name: order.name,
  email: order.email,
  total: order.total,
  itemCount: itemsOf(store, order).reduce((n, i) => n + i.qty, 0),
});

function parseParcel({ carrier, trackingNumber }) {
  const parcel = {
    carrier: tidyCarrier(requiredText(carrier, "Carrier", 60)),
    trackingNumber: requiredText(trackingNumber, "Tracking number", 60),
  };
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(parcel.trackingNumber)) {
    throw new HttpError(400, "A tracking number can only have letters, digits, spaces and dashes");
  }
  return parcel;
}
