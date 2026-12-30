import { HttpError } from "../lib/errors.js";
import { optionalText, wholeNumber } from "../lib/validate.js";
import { productHistory } from "./history.js";
import { currentPrice } from "./promos.js";

export const LOW_STOCK = 3;
const MAX_STOCK = 100_000;

const COLUMNS = "id, name, category, species, price, cost, sale_price AS salePrice, sale_ends AS saleEnds, stock, rating, blurb, art, tint";

export function listProducts(store, { q = "", category = "", species = "" } = {}) {
  const needle = q.trim().toLowerCase();
  return store
    .all(`SELECT ${COLUMNS} FROM products ORDER BY position`)
    .filter(
      (p) =>
        (!category || p.category === category) &&
        (!species || p.species === species) &&
        (!needle || `${p.name} ${p.blurb}`.toLowerCase().includes(needle)),
    )
    .map((p) => ({ ...p, price: currentPrice(store, p), wasPrice: p.price }));
}

export function getProduct(store, id) {
  const product = store.get(`SELECT ${COLUMNS} FROM products WHERE id = ?`, String(id));
  if (!product) throw new HttpError(404, `Unknown product: ${id}`);
  return product;
}

/** `setAside` is what open orders have already taken out of `stock` but has not left the building. */
export function listStock(store) {
  return store
    .all(
      `SELECT p.id, p.name, p.category, p.species, p.price, p.stock, p.art, p.tint,
         (SELECT COALESCE(SUM(i.qty), 0) FROM order_items i JOIN orders o ON o.number = i.order_number
          WHERE i.product_id = p.id AND o.status IN ('processing', 'packed')) AS setAside
       FROM products p ORDER BY p.position`,
    )
    .map((p) => ({ ...p, low: p.stock <= LOW_STOCK }));
}

export function stockHistory(store, id) {
  return productHistory(store, getProduct(store, id).id);
}

/**
 * Takes items off the shelf for an order. Call inside a tx. Returns false, changing nothing,
 * when there are not enough: the check and the change are one statement.
 */
export function takeStock(store, { productId, qty, order }) {
  const { changes } = store.run("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?", qty, productId, qty);
  if (!changes) return false;
  recordStock(store, { productId, change: -qty, action: "stock.sold", actor: "shopper", order });
  return true;
}

/** Puts a cancelled order's items back. Call inside a tx. */
export function returnStock(store, { productId, qty, order }) {
  store.run("UPDATE products SET stock = stock + ? WHERE id = ?", qty, productId);
  recordStock(store, { productId, change: qty, action: "stock.returned", actor: "owner", order });
}

/** Adds a delivery. Relative on purpose, so a sale at the same moment is not lost. */
export function restock(store, id, { qty, note }) {
  const change = wholeNumber(qty, "How many arrived", { min: 1, max: 10_000 });
  const text = optionalText(note, "Note", 200);
  return store.tx(() => {
    const product = getProduct(store, id);
    if (product.stock + change > MAX_STOCK) throw new HttpError(400, `Stock can't go above ${MAX_STOCK}`);
    store.run("UPDATE products SET stock = stock + ? WHERE id = ?", change, id);
    recordStock(store, { productId: id, change, action: "stock.restocked", actor: "owner", note: text });
    return getProduct(store, id);
  });
}

/** Overwrites the count after a stock-take. `expected` is what the owner saw, so a sale meanwhile is not wiped out. */
export function correctStock(store, id, { stock, expected, note }) {
  const next = wholeNumber(stock, "The count", { min: 0, max: MAX_STOCK });
  const saw = wholeNumber(expected, "expected", { min: 0, max: MAX_STOCK });
  const text = optionalText(note, "Note", 200);
  return store.tx(() => {
    const product = getProduct(store, id);
    if (product.stock !== saw) {
      throw new HttpError(409, `${product.name} changed from ${saw} to ${product.stock} while you were counting. Check and try again.`);
    }
    if (next === saw) throw new HttpError(400, `${product.name} is already at ${saw}`);
    store.run("UPDATE products SET stock = ? WHERE id = ?", next, id);
    recordStock(store, { productId: id, change: next - saw, action: "stock.corrected", actor: "owner", note: text });
    return getProduct(store, id);
  });
}

function recordStock(store, { productId, change, action, actor, order, note }) {
  const { stock } = getProduct(store, productId);
  store.record({ actor, action, order, product: productId, detail: { change, stock, ...(note && { note }) } });
}
