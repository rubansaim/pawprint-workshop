import { HttpError } from "../lib/errors.js";
import { getProduct } from "./inventory.js";
import { currentPrice } from "./promos.js";

export const SHIPPING_FLAT = 599;
export const FREE_SHIPPING_OVER = 5000;

export function getCart(store, cartId) {
  const items = store
    .all(
      `SELECT l.product_id AS productId, l.qty, p.name, p.price, p.sale_price AS salePrice, p.sale_ends AS saleEnds, p.stock AS available
       FROM cart_lines l JOIN products p ON p.id = l.product_id WHERE l.cart_id = ? ORDER BY l.rowid`,
      String(cartId),
    )
    .map(({ salePrice, saleEnds, ...i }) => {
      const price = currentPrice(store, { price: i.price, salePrice, saleEnds });
      return { ...i, price, lineTotal: price * i.qty };
    });
  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING_FLAT;
  return { items, subtotal, shipping, total: subtotal + shipping };
}

/** A cart is a wish, not a reservation: stock is only taken when the order is placed. */
export function setLine(store, cartId, productId, qty) {
  if (!Number.isInteger(qty) || qty < 0) throw new HttpError(400, "qty must be a non-negative integer");
  return store.tx(() => {
    const product = getProduct(store, productId);
    if (qty > product.stock) throw new HttpError(409, stockMessage(product.name, product.stock));
    if (qty === 0) {
      store.run("DELETE FROM cart_lines WHERE cart_id = ? AND product_id = ?", cartId, product.id);
    } else {
      store.run(
        "INSERT INTO carts (id, updated_at) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at",
        cartId, store.now(),
      );
      store.run(
        "INSERT INTO cart_lines (cart_id, product_id, qty) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET qty = excluded.qty",
        cartId, product.id, qty,
      );
    }
    return getCart(store, cartId);
  });
}

export const stockMessage = (name, stock) => (stock === 0 ? `${name} is sold out` : `Only ${stock} of ${name} left`);
