import { HttpError } from "../lib/errors.js";
import { wholeNumber } from "../lib/validate.js";

const MAX_PERCENT = 70;
const COLUMNS = "id, name, price, cost, sale_price AS salePrice, sale_ends AS saleEnds";

/** What a shopper pays right now: the sale price while the sale runs, otherwise the normal price. */
export function currentPrice(store, { price, salePrice, saleEnds }) {
  return salePrice !== null && store.now() < saleEnds ? salePrice : price;
}

/** Whole cents. An exact half cent goes to the shopper. */
const takeOff = (price, percent) => Math.ceil((price * (100 - percent)) / 100 - 0.5);

/** Share of the selling price that is left after paying for the item, in percent with one decimal. */
const marginOf = (price, cost) => (price === 0 ? 0 : Math.round(((price - cost) / price) * 1000) / 10);

/** Works out a sale without changing anything. `only` is a list of product ids; empty means the whole shop. */
export function planSale(store, { percent, only = [] }) {
  const off = wholeNumber(percent, "percent", { min: 1, max: MAX_PERCENT });
  return pick(store, only).map((p) => {
    const before = currentPrice(store, p);
    const after = takeOff(before, off);
    return { id: p.id, name: p.name, before, after, cost: p.cost, profit: after - p.cost, margin: marginOf(after, p.cost) };
  });
}

/** Puts products on sale until the end of `ends` (YYYY-MM-DD). Returns the plan it applied. */
export function applySale(store, { percent, only = [], ends }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ends ?? "") || Number.isNaN(Date.parse(ends))) {
    throw new HttpError(400, "ends must be a date like 2027-01-05");
  }
  const plan = planSale(store, { percent, only });
  for (const { id, before, after } of plan) {
    store.run("UPDATE products SET sale_price = ?, sale_ends = ? WHERE id = ?", after, ends, id);
    store.record({ actor: "owner", action: "price.sale", product: id, detail: { before, after, ends } });
  }
  return plan;
}

/** Everything back to its normal price. Returns the products that were on sale. */
export function endSale(store) {
  return store.tx(() => {
    const onSale = store.all(`SELECT ${COLUMNS} FROM products WHERE sale_price IS NOT NULL ORDER BY position`);
    for (const { id, price, salePrice } of onSale) {
      store.run("UPDATE products SET sale_price = NULL, sale_ends = NULL WHERE id = ?", id);
      store.record({ actor: "owner", action: "price.sale_ended", product: id, detail: { before: salePrice, after: price } });
    }
    return onSale;
  });
}

function pick(store, only) {
  const all = store.all(`SELECT ${COLUMNS} FROM products ORDER BY position`);
  const unknown = only.filter((id) => !all.some((p) => p.id === id));
  if (unknown.length) throw new HttpError(404, `Unknown product: ${unknown.join(", ")}`);
  return only.length ? all.filter((p) => only.includes(p.id)) : all;
}
